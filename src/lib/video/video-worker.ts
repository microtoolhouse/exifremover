import { inspectVideoBlob, cleanVideoBlob } from './video-processor';

export interface VideoWorkerRequest {
  id: string;
  action: 'inspect' | 'clean';
  file: Blob;
}

export interface VideoWorkerResponse {
  id: string;
  action: 'inspect' | 'clean';
  ok: boolean;
  error?: string;
  inspectResult?: Awaited<ReturnType<typeof inspectVideoBlob>>;
  cleanResult?: Awaited<ReturnType<typeof cleanVideoBlob>>;
}

self.onmessage = async (event: MessageEvent<VideoWorkerRequest>) => {
  const { id, action, file } = event.data;

  try {
    if (action === 'inspect') {
      const inspectResult = await inspectVideoBlob(file);
      const res: VideoWorkerResponse = {
        id,
        action,
        ok: true,
        inspectResult
      };
      self.postMessage(res);
    } else if (action === 'clean') {
      const cleanResult = await cleanVideoBlob(file);
      const res: VideoWorkerResponse = {
        id,
        action,
        ok: true,
        cleanResult
      };
      self.postMessage(res);
    }
  } catch (err: any) {
    const res: VideoWorkerResponse = {
      id,
      action,
      ok: false,
      error: err?.message || 'Unexpected video processing error.'
    };
    self.postMessage(res);
  }
};
