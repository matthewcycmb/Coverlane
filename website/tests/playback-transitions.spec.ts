import { test, expect } from "@playwright/test";
import { build } from "esbuild";
import { createServer, type Server } from "node:http";
import { fileURLToPath } from "node:url";

let server: Server, origin: string;
const wave = Buffer.alloc(44 + 16000 * 2 * 2);
wave.write("RIFF"); wave.writeUInt32LE(wave.length - 8, 4); wave.write("WAVEfmt ", 8);
wave.writeUInt32LE(16, 16); wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22);
wave.writeUInt32LE(16000, 24); wave.writeUInt32LE(32000, 28); wave.writeUInt16LE(2, 32);
wave.writeUInt16LE(16, 34); wave.write("data", 36); wave.writeUInt32LE(wave.length - 44, 40);

test.beforeAll(async () => {
  const result = await build({
    stdin: { contents: `import { playback } from './src/player'; window.p = playback; window.song = id => ({id, username:'alice', artist:'Alice', title:id, artwork:'', duration:2, likeCount:2000});`, resolveDir: fileURLToPath(new URL("../", import.meta.url)), loader: "ts" },
    bundle: true, write: false, format: "iife", define: { "process.env.NODE_ENV": '"production"' },
    plugins: [{ name: "authorized-local-stream", setup(b) {
      b.onResolve({ filter: /^\.\/client$/ }, () => ({ path: "client", namespace: "test" }));
      b.onLoad({ filter: /.*/, namespace: "test" }, () => ({ contents: `export async function webRequest(route, body) { if(window.sourceDelay) await new Promise(r=>setTimeout(r,window.sourceDelay)); return { audio:location.origin+'/media/'+body.id+'.wav', video:null, expiresAt:Date.now()+1800000 }; }` }));
    } }],
  });
  server = createServer((req, res) => {
    if (req.url === "/player.js") { res.setHeader("Content-Type", "text/javascript"); return res.end(result.outputFiles[0].contents); }
    if (req.url?.startsWith("/media/")) { res.setHeader("Content-Type", "audio/wav"); res.setHeader("Content-Length", wave.length); return res.end(wave); }
    res.setHeader("Content-Type", "text/html");
    res.end(`<button id="start" onclick="window.work=p.start(song('one'),[song('one'),song('two'),song('three')])">Start</button><button id="pause" onclick="p.pause()">Pause</button><button id="resume" onclick="window.work=p.resume()">Resume</button><button id="next" onclick="window.work=p.next()">Next</button><button id="restart" onclick="p.pause();window.work=p.resume()">Pause and resume</button><script src="/player.js"></script>`);
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
test.afterAll(async () => { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); });

test("pausing a buffering song is cancellation, not a playback failure", async ({ page }) => {
  let release!: () => void, requested!: () => void;
  const waiting = new Promise<void>(resolve => { requested = resolve; });
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/media/one.wav", async route => { requested(); await held; await route.fulfill({ contentType: "audio/wav", body: wave }).catch(() => {}); });
  try {
    await page.goto(origin);
    await page.locator("#start").click();
    await waiting;
    await page.locator("#pause").click();
    await page.evaluate(() => (window as any).work);
    const state = await page.evaluate(() => (window as any).p.state);
    expect(state.error).toBe("");
    expect(state.playing).toBe(false);
    expect(state.loading).toBe(false);
    release();
    await page.locator("#resume").click();
    await expect.poll(() => page.evaluate(() => (window as any).p.audio.currentTime)).toBeGreaterThan(0);
  } finally { release(); }
});

test("a newer resume wins over an interrupted play promise", async ({ page }) => {
  let release!: () => void, requested!: () => void;
  const waiting = new Promise<void>(resolve => { requested = resolve; });
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/media/one.wav", async route => { requested(); await held; await route.fulfill({ contentType: "audio/wav", body: wave }).catch(() => {}); });
  try {
    await page.goto(origin);
    await page.locator("#start").click();
    await waiting;
    await page.locator("#restart").click();
    release();
    await page.evaluate(() => (window as any).work);
    await expect.poll(() => page.evaluate(() => (window as any).p.audio.currentTime)).toBeGreaterThan(0);
    expect(await page.evaluate(() => (window as any).p.state.error)).toBe("");
  } finally { release(); }
});

test("rapid next and natural ending advance the actual audio without stale errors", async ({ page }) => {
  await page.goto(origin);
  await page.locator("#start").click();
  await page.locator("#next").click();
  await page.evaluate(() => (window as any).work);
  await expect.poll(() => page.evaluate(() => (window as any).p.audio.currentTime)).toBeGreaterThan(0);
  await page.evaluate(() => { const p = (window as any).p; p.seek(p.audio.duration - 0.2); });
  await expect.poll(() => page.evaluate(() => (window as any).p.state.track?.id)).toBe("three");
  await expect.poll(() => page.evaluate(() => (window as any).p.audio.currentTime)).toBeGreaterThan(0);
  expect(await page.evaluate(() => (window as any).p.state.error)).toBe("");
});

test("a play gesture survives a delayed stream authorization", async ({ page }) => {
  await page.goto(origin);
  await page.evaluate(() => { (window as any).sourceDelay = 1000; });
  await page.locator("#start").click();
  await page.evaluate(() => (window as any).work);
  expect(await page.evaluate(() => (window as any).p.state.error)).toBe("");
  await expect.poll(() => page.evaluate(() => (window as any).p.audio.currentTime)).toBeGreaterThan(0);
});
