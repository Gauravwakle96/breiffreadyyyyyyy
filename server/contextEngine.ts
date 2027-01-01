import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import type { DocumentChunk, DocumentKind, ProjectDocument } from '../src/types/buildsignal.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKER_URL = new URL('./parseWorker.mjs', import.meta.url);

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_UNCOMPRESSED_ZIP_BYTES = 25 * 1024 * 1024; // 25 MB decompression cap
export const MAX_ZIP_ENTRIES = 400;
export const PARSE_TIMEOUT_MS = 12_000;
export const MAX_CONCURRENT_PARSES = 4;
export const ALLOWED_EXTENSIONS = new Set(['.txt', '.md', '.csv', '.pdf', '.docx']);
export const ALLOWED_IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

let activeParseCount = 0;

export interface ParsedDocumentError {
  status: number;
  code: string;
  error: string;
}

function sanitizeFileName(raw: string): string {
  const base = path.basename(raw || 'document.txt').replace(/[^\w.\- ()]/g, '_').trim();
  return base.slice(0, 120) || 'document.txt';
}

function detectKind(ext: string): DocumentKind | null {
  switch (ext) {
    case '.txt':
      return 'txt';
    case '.md':
      return 'md';
    case '.csv':
      return 'csv';
    case '.pdf':
      return 'pdf';
    case '.docx':
      return 'docx';
    default:
      return null;
  }
}

export function chunkDocumentText(
  docId: string,
  docName: string,
  rawText: string,
  maxChunkChars = 900,
  overlap = 120
): DocumentChunk[] {
  const cleaned = rawText.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const chunks: DocumentChunk[] = [];
  let cursor = 0;
  let index = 0;

  while (cursor < cleaned.length && index < 80) {
    let end = Math.min(cleaned.length, cursor + maxChunkChars);
    if (end < cleaned.length) {
      const lastParagraph = cleaned.lastIndexOf('\n\n', end);
      const lastNewline = cleaned.lastIndexOf('\n', end);
      const lastSentence = cleaned.lastIndexOf('. ', end);
      const breakPoint = Math.max(lastParagraph, lastNewline, lastSentence);
      if (breakPoint > cursor + Math.floor(maxChunkChars * 0.45)) {
        end = breakPoint + 1;
      }
    }
    const text = cleaned.slice(cursor, end).trim();
    if (text.length > 0) {
      chunks.push({
        id: `${docId}-C${index + 1}`,
        docId,
        docName,
        index,
        text,
        locationLabel: `${docName} · Section ${index + 1}`,
      });
      index += 1;
    }
    if (end >= cleaned.length) break;
    cursor = Math.max(cursor + 1, end - overlap);
  }

  return chunks;
}

/**
 * Inspect ZIP magic bytes and Central Directory metadata before passing DOCX buffers to mammoth.
 * Blocks disguised non-ZIP payloads, excessive entry counts, and decompression bombs.
 */
export function verifyDocxArchiveSafety(buffer: Buffer): { ok: true } | { ok: false; error: string } {
  if (buffer.length < 22 || buffer.readUInt32LE(0) !== 0x04034b50) {
    return { ok: false, error: 'File extension is .docx, but content does not match a valid DOCX archive signature.' };
  }

  // Locate End of Central Directory (PK\x05\x06 = 0x06054b50) within final 65KB
  const minOffset = Math.max(0, buffer.length - 65_557);
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= minOffset; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    return { ok: false, error: 'DOCX archive directory metadata is missing or corrupted.' };
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
  if (totalEntries === 0 || totalEntries > MAX_ZIP_ENTRIES) {
    return { ok: false, error: `DOCX archive entry count (${totalEntries}) is invalid or exceeds safety limits.` };
  }
  if (cdOffset >= eocdOffset) {
    return { ok: false, error: 'DOCX central directory offset is invalid.' };
  }

  let cursor = cdOffset;
  let totalUncompressed = 0;
  let hasDocumentXml = false;

  for (let entry = 0; entry < totalEntries; entry++) {
    if (cursor + 46 > eocdOffset || buffer.readUInt32LE(cursor) !== 0x02014b50) {
      return { ok: false, error: 'DOCX central directory structure failed verification.' };
    }
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLen = buffer.readUInt16LE(cursor + 28);
    const extraLen = buffer.readUInt16LE(cursor + 30);
    const commentLen = buffer.readUInt16LE(cursor + 32);

    if (cursor + 46 + nameLen > eocdOffset) {
      return { ok: false, error: 'DOCX entry header extends past directory boundary.' };
    }
    const entryName = buffer.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8');
    if (entryName.includes('..')) {
      return { ok: false, error: 'DOCX archive contains unsafe relative path entries.' };
    }
    if (entryName === 'word/document.xml') {
      hasDocumentXml = true;
    }
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > MAX_UNCOMPRESSED_ZIP_BYTES) {
      return { ok: false, error: 'DOCX uncompressed size exceeds the 25 MB safety limit.' };
    }
    cursor += 46 + nameLen + extraLen + commentLen;
  }

  if (!hasDocumentXml) {
    return { ok: false, error: 'Archive does not appear to be a valid Word (.docx) document.' };
  }
  return { ok: true };
}

export function verifyMagicSignature(kind: DocumentKind, buffer: Buffer): { ok: true } | { ok: false; code: string; error: string } {
  if (kind === 'txt' || kind === 'md' || kind === 'csv') {
    // Reject binary payloads anywhere in text buffers
    if (buffer.includes(0)) {
      return {
        ok: false,
        code: 'BINARY_CONTENT',
        error: 'File appears to contain binary data rather than plain text.',
      };
    }
    return { ok: true };
  }

  if (kind === 'pdf') {
    const headerSample = buffer.subarray(0, Math.min(1024, buffer.length)).toString('ascii');
    if (!headerSample.includes('%PDF-')) {
      return {
        ok: false,
        code: 'INVALID_MAGIC_BYTES',
        error: 'File extension is .pdf, but content does not start with a valid %PDF- signature.',
      };
    }
    return { ok: true };
  }

  if (kind === 'docx') {
    const check = verifyDocxArchiveSafety(buffer);
    if (!check.ok) {
      return {
        ok: false,
        code: 'UNSAFE_ARCHIVE',
        error: check.error,
      };
    }
    return { ok: true };
  }

  return { ok: true };
}

export function verifyImageMagicSignature(
  originalname: string,
  buffer: Buffer
): { ok: true; mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'application/pdf'; safeName: string } | ParsedDocumentError {
  const safeName = sanitizeFileName(originalname || 'screenshot.png');
  const ext = path.extname(safeName).toLowerCase();

  if (!ALLOWED_IMAGE_EXTENSIONS.has(ext) && ext !== '.pdf') {
    return {
      status: 400,
      code: 'UNSUPPORTED_IMAGE_TYPE',
      error: `Unsupported OCR format "${ext || 'unknown'}". Allowed formats: PNG, JPG, WEBP, or scanned PDF.`,
    };
  }
  if (!buffer || buffer.length === 0) {
    return { status: 400, code: 'EMPTY_FILE', error: 'The uploaded screenshot or scan is empty.' };
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    return {
      status: 413,
      code: 'FILE_TOO_LARGE',
      error: 'Image or scanned PDF exceeds the 5 MB upload limit.',
    };
  }

  if (ext === '.png') {
    const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    const match = buffer.length >= 8 && pngSig.every((b, idx) => buffer[idx] === b);
    if (!match) {
      return {
        status: 422,
        code: 'INVALID_MAGIC_BYTES',
        error: 'File extension is .png, but content does not start with a valid PNG signature.',
      };
    }
    return { ok: true, mimeType: 'image/png', safeName };
  }

  if (ext === '.jpg' || ext === '.jpeg') {
    const match = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    if (!match) {
      return {
        status: 422,
        code: 'INVALID_MAGIC_BYTES',
        error: 'File extension is JPG/JPEG, but content does not match a valid JPEG signature.',
      };
    }
    return { ok: true, mimeType: 'image/jpeg', safeName };
  }

  if (ext === '.webp') {
    const riff = buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF';
    const webp = buffer.length >= 12 && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    if (!riff || !webp) {
      return {
        status: 422,
        code: 'INVALID_MAGIC_BYTES',
        error: 'File extension is .webp, but content does not match a valid RIFF/WEBP signature.',
      };
    }
    return { ok: true, mimeType: 'image/webp', safeName };
  }

  // Scanned PDF fallback check
  const headerSample = buffer.subarray(0, Math.min(1024, buffer.length)).toString('ascii');
  if (!headerSample.includes('%PDF-')) {
    return {
      status: 422,
      code: 'INVALID_MAGIC_BYTES',
      error: 'File extension is .pdf, but content does not start with a valid %PDF- signature.',
    };
  }
  return { ok: true, mimeType: 'application/pdf', safeName };
}

export function buildOcrDocumentRecord(input: {
  originalname: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'image' | 'pdf';
  extractedText: string;
}): ProjectDocument {
  const safeName = sanitizeFileName(input.originalname || 'ocr-upload');
  const capped = input.extractedText.replace(/\r\n/g, '\n').replace(/\u0000/g, '').trim().slice(0, 40_000);
  const docId = `DOC-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id: docId,
    name: safeName,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    kind: input.kind,
    textContent: capped,
    chunks: chunkDocumentText(docId, safeName, capped, 900, 120),
    uploadedAt: new Date().toISOString(),
    charCount: capped.length,
    needsVisionOcr: false,
  };
}

function runWorkerParse(kind: 'pdf' | 'docx', buffer: Buffer): Promise<{ text: string; pageCount?: number }> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(WORKER_URL, {
      workerData: { kind, buffer },
      resourceLimits: {
        maxOldGenerationSizeMb: 256,
        maxYoungGenerationSizeMb: 64,
      },
    });

    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      worker.terminate().catch(() => {});
      reject(new Error('PARSE_TIMEOUT'));
    }, PARSE_TIMEOUT_MS);

    worker.once('message', (msg: { ok?: boolean; text?: string; pageCount?: number; error?: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (msg?.ok) {
        resolve({ text: msg.text || '', pageCount: msg.pageCount });
      } else {
        reject(new Error(msg?.error || 'Parser error'));
      }
    });

    worker.once('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });

    worker.once('exit', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(`Parser worker exited with status ${code}`));
      }
    });
  });
}

export async function parseUploadedDocumentBuffer(input: {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
}): Promise<{ document: ProjectDocument } | ParsedDocumentError> {
  const safeName = sanitizeFileName(input.originalname);
  const ext = path.extname(safeName).toLowerCase();
  const kind = detectKind(ext);

  if (!kind || !ALLOWED_EXTENSIONS.has(ext)) {
    return {
      status: 400,
      code: 'UNSUPPORTED_FILE_TYPE',
      error: `Unsupported file type "${ext || 'unknown'}". Allowed formats: TXT, MD, CSV, PDF, and DOCX.`,
    };
  }

  if (!input.buffer || input.buffer.length === 0) {
    return {
      status: 400,
      code: 'EMPTY_FILE',
      error: 'The uploaded file is empty.',
    };
  }

  if (input.buffer.length > MAX_UPLOAD_BYTES) {
    return {
      status: 413,
      code: 'FILE_TOO_LARGE',
      error: 'File exceeds the 5 MB limit. Split large documents or paste the relevant sections.',
    };
  }

  const sigCheck = verifyMagicSignature(kind, input.buffer);
  if (!sigCheck.ok) {
    return {
      status: sigCheck.code === 'BINARY_CONTENT' ? 400 : 422,
      code: sigCheck.code,
      error: sigCheck.error,
    };
  }

  let extractedText = '';
  let pageCount: number | undefined;

  if (kind === 'txt' || kind === 'md' || kind === 'csv') {
    extractedText = input.buffer.toString('utf8');
    if (kind === 'csv') {
      const lines = extractedText.split(/\r?\n/).filter((l) => l.trim().length > 0);
      extractedText = lines.slice(0, 400).join('\n');
    }
  } else if (kind === 'pdf' || kind === 'docx') {
    if (activeParseCount >= MAX_CONCURRENT_PARSES) {
      return {
        status: 503,
        code: 'PARSER_BUSY',
        error: 'Document parser is handling peak load. Please retry in a few seconds.',
      };
    }
    activeParseCount += 1;
    try {
      const res = await runWorkerParse(kind, input.buffer);
      extractedText = res.text;
      pageCount = res.pageCount;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Parser error';
      if (message === 'PARSE_TIMEOUT') {
        return {
          status: 408,
          code: 'PARSE_TIMEOUT',
          error: `Parsing "${safeName}" exceeded the ${PARSE_TIMEOUT_MS / 1000}s time limit.`,
        };
      }
      if (/password|encrypted/i.test(message)) {
        return {
          status: 400,
          code: 'ENCRYPTED_FILE',
          error: 'This file is password-protected or encrypted and cannot be read.',
        };
      }
      return {
        status: 422,
        code: 'PARSE_FAILED',
        error: `Could not extract readable text from "${safeName}". Verify the file is not corrupted.`,
      };
    } finally {
      activeParseCount = Math.max(0, activeParseCount - 1);
    }
  }

  const normalizedText = extractedText.replace(/\r\n/g, '\n').replace(/\u0000/g, '').trim();
  if (normalizedText.length < 5) {
    return {
      status: 422,
      code: 'NO_READABLE_TEXT',
      error: `No readable text was found inside "${safeName}". Scanned image-only PDFs require OCR before upload.`,
    };
  }

  // Cap stored extracted text per document at 40,000 chars to keep memory & DB persistence bounded
  const cappedText = normalizedText.slice(0, 40_000);
  const docId = `DOC-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const chunks: DocumentChunk[] = chunkDocumentText(docId, safeName, cappedText, 900, 120);

  return {
    document: {
      id: docId,
      name: safeName,
      mimeType: input.mimetype || 'application/octet-stream',
      sizeBytes: input.buffer.length,
      kind,
      textContent: cappedText,
      chunks,
      uploadedAt: new Date().toISOString(),
      charCount: cappedText.length,
      pageCount,
      needsVisionOcr: kind === 'pdf' && cappedText.length < 40,
    },
  };
}
