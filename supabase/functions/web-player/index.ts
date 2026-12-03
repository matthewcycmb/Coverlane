import { webPlayerHandler } from "./handler.mjs";
import { createFile } from "npm:mp4box@2.6.0";
import { createAudioPreview } from "./preview.mjs";
import { listenReceipts, listenerHash } from "./listeners.mjs";
const base = Deno.env.get("SUPABASE_URL")!;
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const listenerSecret = Deno.env.get("SONGIFY_ADMIN_TOKEN")!;
const previewWork = new Map<string, Promise<string>>();
async function signedMedia(file: string, expiresIn: number) {
  if (!/^[\w.-]+\.(m4a|mp4)$/.test(file)) throw new Error("Invalid media");
  const r = await call("/storage/v1/object/sign/songify-media/" + encodeURIComponent(file), {
    method: "POST", body: JSON.stringify({ expiresIn }),
  });
  return base + "/storage/v1" + r.signedURL;
}
async function previewMedia(file: string) {
  if (!/^[\w.-]+\.m4a$/.test(file)) throw new Error("Invalid media");
  if (previewWork.has(file)) return previewWork.get(file)!;
  if (previewWork.size >= 4) throw new Error("Preview capacity reached");
  const work = (async () => {
    const preview = "preview-30-v2-" + file;
    try { return await signedMedia(preview, 600); } catch { /* Generate on first listen. */ }
    const media = await createAudioPreview(async (length: number) => {
      if (length > 24 * 1024 * 1024) throw new Error("Preview source too large");
      const response = await fetch(base + "/storage/v1/object/authenticated/songify-media/" + encodeURIComponent(file), {
        headers: { apikey: service, Authorization: `Bearer ${service}`, Range: `bytes=0-${length - 1}` },
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok || !response.body) throw new Error("Preview source unavailable");
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      try {
        while (size < length) {
          const { value, done } = await reader.read();
          if (done) break;
          const part = value.subarray(0, length - size);
          chunks.push(part); size += part.length;
        }
      } finally { await reader.cancel(); }
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      return bytes.buffer;
    }, createFile);
    const response = await fetch(base + "/storage/v1/object/songify-media/" + encodeURIComponent(preview), {
      method: "POST", headers: { apikey: service, Authorization: `Bearer ${service}`,
        "Content-Type": "audio/mp4", "x-upsert": "true", "Cache-Control": "max-age=31536000" },
      body: media, signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error("Preview could not be saved");
    return signedMedia(preview, 600);
  })().finally(() => previewWork.delete(file));
  previewWork.set(file, work);
  return work;
}
async function call(path: string, options: RequestInit = {}) {
  const r = await fetch(base + path, {
    ...options,
    headers: {
      apikey: service,
      Authorization: `Bearer ${service}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw new Error(`Service request failed (${r.status})`);
  return r.status === 204 ? null : r.json();
}
Deno.serve(
  webPlayerHandler({
    receipts: listenReceipts(listenerSecret),
    async listenerCount(username: string) {
      return call("/rest/v1/rpc/cl_web_listener_count", { method: "POST", body: JSON.stringify({ creator: username }) });
    },
    async recordListener(body: { username: string; id: string; visitorId: string; userId: string | null }, request: Request) {
      const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
      const allowed = await call("/rest/v1/rpc/sf_api", { method: "POST", body: JSON.stringify({
        action: "limit", actor: null, payload: { key: await listenerHash(listenerSecret, `web-listens:${ip}`), seconds: 60, max: 120 },
      }) });
      if (!allowed) throw new Error("Listen limit reached");
      return call("/rest/v1/rpc/cl_record_web_listener", { method: "POST", body: JSON.stringify({
        creator: body.username, song: body.id,
        visitor_hash: await listenerHash(listenerSecret, `guest:${body.visitorId}`),
        account_hash: body.userId ? await listenerHash(listenerSecret, body.userId) : null,
      }) });
    },
    async userForToken(token: string) {
      const r = await fetch(base + "/auth/v1/user", {
        headers: { apikey: service, Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      });
      return r.ok ? r.json() : null;
    },
    async getCreator(username: string) {
      const rows = await call(
        "/rest/v1/sf_creators?select=data,deleting&username=eq." +
          encodeURIComponent(username),
      );
      return rows[0] ? { ...rows[0].data, deleting: rows[0].deleting } : null;
    },
    signMedia: signedMedia,
    previewMedia,
    async deleteAccount(id: string) {
      for (;;) {
        const files = await call(
          "/storage/v1/object/list/coverlane-listeners",
          { method: "POST", body: JSON.stringify({ prefix: id, limit: 100 }) },
        );
        if (!files.length) break;
        await call("/storage/v1/object/coverlane-listeners", {
          method: "DELETE",
          body: JSON.stringify({
            prefixes: files.map((f: { name: string }) => id + "/" + f.name),
          }),
        });
      }
      await call("/auth/v1/admin/users/" + encodeURIComponent(id), {
        method: "DELETE",
      });
    },
  }),
);
