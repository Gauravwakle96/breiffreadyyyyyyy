import path from 'node:path';
import { createRequire } from 'node:module';
import type { DocumentChunk, DocumentKind, ProjectDocument } from '../src/types/buildsignal.ts';

function chunkDocumentText(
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

const require = createRequire(import.meta.url);

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_EXTENSIONS = new Set(['.txt', '.md', '.csv', '.pdf', '.docx']);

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

  let extractedText = '';
  let pageCount: number | undefined;

  try {
    if (kind === 'txt' || kind === 'md' || kind === 'csv') {
      // Reject likely binary blobs disguised as text
      const sample = input.buffer.subarray(0, Math.min(2048, input.buffer.length));
      if (sample.includes(0)) {
        return {
          status: 400,
          code: 'BINARY_CONTENT',
          error: 'File appears to contain binary data rather than plain text.',
        };
      }
      extractedText = input.buffer.toString('utf8');
      if (kind === 'csv') {
        const lines = extractedText.split(/\r?\n/).filter((l) => l.trim().length > 0);
        extractedText = lines.slice(0, 400).join('\n');
      }
    } else if (kind === 'pdf') {
      const { PDFParse } = require('pdf-parse') as {
        PDFParse: new (opts: { data: Buffer | Uint8Array }) => {
          getText: () => Promise<{ text?: string; total?: number; pages?: unknown[] }>;
          destroy?: () => Promise<void>;
        };
      };
      const parser = new PDFParse({ data: new Uint8Array(input.buffer) });
      try {
        const result = await parser.getText();
        extractedText = typeof result?.text === 'string' ? result.text : '';
        pageCount =
          typeof result?.total === 'number'
            ? result.total
            : Array.isArray(result?.pages)
              ? result.pages.length
              : undefined;
      } finally {
        if (typeof parser.destroy === 'function') {
          await parser.destroy().catch(() => {});
        }
      }
    } else if (kind === 'docx') {
      const mammoth = require('mammoth') as {
        extractRawText: (opts: { buffer: Buffer }) => Promise<{ value?: string }>;
      };
      const result = await mammoth.extractRawText({ buffer: input.buffer });
      extractedText = typeof result?.value === 'string' ? result.value : '';
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Parser error';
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
  }

  const normalizedText = extractedText.replace(/\r\n/g, '\n').replace(/\u0000/g, '').trim();
  if (normalizedText.length < 5) {
    return {
      status: 422,
      code: 'NO_READABLE_TEXT',
      error: `No readable text was found inside "${safeName}". Scanned image-only PDFs require OCR before upload.`,
    };
  }

  // Cap stored extracted text per document at 40,000 chars to keep memory & local persistence predictable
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
    },
  };
}
