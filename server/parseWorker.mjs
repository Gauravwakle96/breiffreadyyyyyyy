import { createRequire } from 'node:module';
import { parentPort, workerData } from 'node:worker_threads';

const require = createRequire(import.meta.url);

async function run() {
  const { kind, buffer } = workerData;
  const rawBuf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);

  if (kind === 'pdf') {
    const { PDFParse } = require('pdf-parse');
    const parser = new PDFParse({ data: new Uint8Array(rawBuf) });
    try {
      const result = await parser.getText();
      const text = typeof result?.text === 'string' ? result.text : '';
      const pageCount =
        typeof result?.total === 'number'
          ? result.total
          : Array.isArray(result?.pages)
            ? result.pages.length
            : undefined;
      parentPort.postMessage({ ok: true, text, pageCount });
    } finally {
      if (typeof parser.destroy === 'function') {
        await parser.destroy().catch(() => {});
      }
    }
    return;
  }

  if (kind === 'docx') {
    const mammoth = require('mammoth');
    const result = await mammoth.extractRawText({ buffer: rawBuf });
    const text = typeof result?.value === 'string' ? result.value : '';
    parentPort.postMessage({ ok: true, text });
    return;
  }

  parentPort.postMessage({ ok: false, error: 'Unsupported worker format' });
}

run().catch((err) => {
  parentPort.postMessage({
    ok: false,
    error: err instanceof Error ? err.message : 'Parser worker failed',
  });
});
