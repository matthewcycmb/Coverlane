import { publicTrack, withCreatorPolicy } from "../_shared/catalog.mjs";
import { validVisitor } from "./listeners.mjs";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, DELETE, OPTIONS",
  "Cache-Control": "no-store",
};
export function webPlayerHandler({
  userForToken,
  getCreator,
  signMedia,
  previewMedia,
  deleteAccount,
  receipts,
  recordListener,
  listenerCount,
}) {
  const reply = (data, status = 200) =>
    Response.json(data, { status, headers: cors });
  return async (request) => {
    try {
      if (request.method === "OPTIONS")
        return new Response(null, { status: 204, headers: cors });
      const route = new URL(request.url).pathname
        .split("/")
        .filter(Boolean)
        .at(-1);
      if (!["stream", "preview", "account", "listen", "listeners"].includes(route))
        return reply({ error: "Not found." }, 404);
      if (
        (route !== "account" && request.method !== "POST") ||
        (route === "account" && request.method !== "DELETE")
      )
        return reply({ error: "Method not allowed." }, 405);
      const token = request.headers
        .get("Authorization")
        ?.match(/^Bearer (.+)$/)?.[1];
      const user = !["preview", "listeners"].includes(route) && token ? await userForToken(token) : null;
      if ((["stream", "account"].includes(route) || (route === "listen" && token)) && !user?.id) return reply({ error: "Sign in to listen." }, 401);
      if (route === "account") {
        await deleteAccount(user.id);
        return reply({ ok: true });
      }
      const raw = await request.text();
      if (raw.length > 1000) return reply({ error: "Request too large." }, 413);
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return reply({ error: "Invalid request." }, 400);
      }
      if (
        !/^[a-zA-Z0-9._]{1,30}$/.test(body?.username || "") ||
        (route !== "listeners" && (typeof body?.id !== "string" || !body.id.length || body.id.length > 100)) ||
        (body?.visitorId !== undefined && !validVisitor(body.visitorId))
      )
        return reply({ error: "Choose a song." }, 400);
      if (route === "listeners") {
        const count = await listenerCount(body.username);
        return count ? reply(count) : reply({ error: "Creator unavailable." }, 404);
      }
      if (route === "listen") {
        if (!await receipts.verify(body)) return reply({ error: "Start this song again to record a listen." }, 400);
        const result = await recordListener({ ...body, userId: user?.id || null }, request);
        return result ? reply(result) : reply({ error: "This song is no longer available." }, 404);
      }
      const profile = await getCreator(body.username);
      const track =
        !profile?.deleting && !profile?.reviewOnly
          ? profile?.tracks?.find((t) => t.id === body.id && publicTrack(withCreatorPolicy(t, profile.username)))
          : null;
      if (!track?.audio)
        return reply({ error: "This song is no longer available." }, 404);
      if (route === "preview") {
        const audio = await previewMedia(track.audio);
        const receipt = body.visitorId ? await receipts.issue(body) : undefined;
        return reply({ audio, video: null, preview: true, receipt, expiresAt: Date.now() + 600000 });
      }
      const [audio, video] = await Promise.all([
        signMedia(track.audio, 1800),
        track.video ? signMedia(track.video, 1800).catch(() => null) : null,
      ]);
      const receipt = body.visitorId ? await receipts.issue(body) : undefined;
      return reply({ audio, video, receipt, expiresAt: Date.now() + 1800000 });
    } catch {
      return reply(
        { error: "Playback is temporarily unavailable. Please try again." },
        503,
      );
    }
  };
}
