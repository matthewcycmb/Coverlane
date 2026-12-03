// A media lookup is not a listen. The client reports this receipt only after
// play() succeeds; it cannot substitute a different song or browser identity.
const encoder = new TextEncoder();
export const validVisitor = (value) => typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
export async function listenerHash(secret, identity) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(`${secret}:${identity}`));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}
export function listenReceipts(secret, now = Date.now) {
  let key;
  const getKey = () => {
    if (!secret) throw new Error("Listener signing is unavailable");
    return key ||= crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  };
  const message = (body, expires) => encoder.encode(JSON.stringify(["listen-v1", body.username, body.id, body.visitorId, expires]));
  return {
    async issue(body) {
      const expires = now() + 3600000;
      const signature = await crypto.subtle.sign("HMAC", await getKey(), message(body, expires));
      return `${expires}.${btoa(String.fromCharCode(...new Uint8Array(signature))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")}`;
    },
    async verify(body) {
      if (!validVisitor(body.visitorId) || typeof body.receipt !== "string") return false;
      const match = body.receipt.match(/^(\d{13})\.([\w-]{43})$/);
      if (!match || +match[1] <= now() || +match[1] > now() + 3600000) return false;
      const signature = Uint8Array.from(atob(match[2].replaceAll("-", "+").replaceAll("_", "/") + "="), c => c.charCodeAt(0));
      return crypto.subtle.verify("HMAC", await getKey(), signature, message(body, +match[1]));
    },
  };
}
