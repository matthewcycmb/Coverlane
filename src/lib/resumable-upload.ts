type Transport = {
  endpoint: string; path: string; type: string; size: number; url?: string;
  headers: () => Promise<Record<string, string>>;
  read: (offset: number, length: number) => Promise<Uint8Array<ArrayBuffer>>;
  remember: (url: string) => Promise<void>;
  progress: (offset: number) => void;
  signal: AbortSignal;
  request?: typeof fetch;
};
const CHUNK = 6 * 1024 * 1024;
// A bounded TUS transfer. HEAD reconciles a lost PATCH response so a retry never
// appends the same bytes twice. No whole-video Blob/base64 crosses the JS bridge.
export async function resumableUpload(options: Transport) {
  const { endpoint, path, type, size, headers, read, remember, progress, signal } = options;
  const request = options.request || fetch;
  let url = options.url;
  const safe = (value: string) => {
    const parsed = new URL(value, endpoint), expected = new URL(endpoint);
    if (parsed.origin !== expected.origin || !parsed.pathname.startsWith(`${expected.pathname}/`)) throw new Error('Invalid upload destination.');
    return parsed.href;
  };
  if (url) url = safe(url);
  const send = async (destination: string, method: string, extra: Record<string, string> = {}, body?: ArrayBuffer) => {
    signal.throwIfAborted();
    const r = await request(destination, { method, headers: { ...await headers(), 'Tus-Resumable': '1.0.0', 'x-upsert': 'false', ...extra }, body, signal: AbortSignal.any([signal, AbortSignal.timeout(90000)]) });
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error('Your session or creator access changed. Sign in and try again.'), { permanent: true });
    return r;
  };
  let offset = 0, failures = 0;
  while (offset < size) {
    signal.throwIfAborted();
    try {
      if (url) {
        const head = await send(url, 'HEAD');
        if (head.status === 404 || head.status === 410) url = undefined;
        else {
          if (!head.ok) throw new Error('Could not resume the upload.');
          const raw = head.headers.get('Upload-Offset'); offset = raw === null ? NaN : Number(raw);
          if (!Number.isSafeInteger(offset) || offset < 0 || offset > size) throw Object.assign(new Error('Invalid upload progress.'), { permanent: true });
        }
      }
      if (!url) {
        const metadata = Object.entries({ bucketName: 'coverlane-uploads', objectName: path, contentType: type, cacheControl: '3600' }).map(([k,v]) => `${k} ${btoa(v)}`).join(',');
        const created = await send(endpoint, 'POST', { 'Upload-Length': String(size), 'Upload-Metadata': metadata });
        if (!created.ok || !created.headers.get('Location')) throw new Error('Could not start the upload.');
        url = safe(created.headers.get('Location')!); offset = 0; await remember(url);
      }
      progress(offset);
      while (offset < size) {
        signal.throwIfAborted();
        const bytes = await read(offset, Math.min(CHUNK, size-offset));
        if (bytes.length !== Math.min(CHUNK, size-offset)) throw Object.assign(new Error('The selected file is no longer available. Please select it again.'), { permanent: true });
        const r = await send(url, 'PATCH', { 'Upload-Offset': String(offset), 'Content-Type': 'application/offset+octet-stream' }, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset+bytes.byteLength));
        if (!r.ok) throw new Error('The upload connection was interrupted.');
        const next = Number(r.headers.get('Upload-Offset'));
        if (next !== offset+bytes.length) throw new Error('Could not confirm upload progress.');
        offset = next; failures = 0; progress(offset);
      }
    } catch (error) {
      signal.throwIfAborted();
      if ((error as { permanent?: boolean }).permanent || ++failures > 3) throw error;
      await new Promise<void>((resolve, reject) => {
        const aborted = () => { clearTimeout(timer); reject(signal.reason); };
        const timer = setTimeout(() => { signal.removeEventListener('abort', aborted); resolve(); }, failures*1000);
        signal.addEventListener('abort', aborted, { once: true });
      });
    }
  }
}
