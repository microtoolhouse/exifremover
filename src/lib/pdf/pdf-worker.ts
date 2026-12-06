import { inspectPdfBuffer } from './pdf-inspector';
import { cleanPdfBuffer, type CleanPdfOptions } from './pdf-cleaner';

export interface PdfWorkerRequest {
  id: string;
  action: 'inspect' | 'clean';
  buffer: ArrayBuffer;
  options?: CleanPdfOptions;
}

export interface PdfWorkerResponse {
  id: string;
  action: 'inspect' | 'clean';
  ok: boolean;
  error?: string;
  inspectResult?: Awaited<ReturnType<typeof inspectPdfBuffer>>;
  cleanResult?: {
    cleanedBytes: Uint8Array;
    before: Awaited<ReturnType<typeof inspectPdfBuffer>>;
    after: Awaited<ReturnType<typeof inspectPdfBuffer>>;
    verification: Awaited<ReturnType<typeof cleanPdfBuffer>>['verification'];
  };
}

self.onmessage = async (event: MessageEvent<PdfWorkerRequest>) => {
  const { id, action, buffer, options } = event.data;

  try {
    if (action === 'inspect') {
      const inspectResult = await inspectPdfBuffer(buffer);
      const response: PdfWorkerResponse = {
        id,
        action,
        ok: true,
        inspectResult
      };
      self.postMessage(response);
    } else if (action === 'clean') {
      const result = await cleanPdfBuffer(buffer, options);
      const response: PdfWorkerResponse = {
        id,
        action,
        ok: true,
        cleanResult: result
      };
      // Zero-copy transfer of cleanedBytes ArrayBuffer back to main thread
      (self as any).postMessage(response, [result.cleanedBytes.buffer]);
    }
  } catch (err: any) {
    const response: PdfWorkerResponse = {
      id,
      action,
      ok: false,
      error: err?.message || 'Unexpected PDF processing error.'
    };
    self.postMessage(response);
  }
};
