// Remux existing AAC samples; no re-encoding and no full-recording URL leaves
// the server. readBytes is bounded and normally reads only the first 2 MiB.
export const PREVIEW_SECONDS = 30;
export async function createAudioPreview(readBytes, createFile) {
  const parse = (buffer) => {
    const file = createFile(true);
    buffer.fileStart = 0;
    file.appendBuffer(buffer);
    file.flush();
    return file;
  };
  let buffer = await readBytes(2 * 1024 * 1024);
  let file = parse(buffer);
  // Legacy media may put its metadata at the end instead of using faststart.
  if (!file.moov) {
    buffer = await readBytes(24 * 1024 * 1024);
    file = parse(buffer);
  }
  const info = file.getInfo().audioTracks[0];
  if (!info || !info.codec.startsWith("mp4a.")) throw new Error("Unsupported preview audio");
  let track = file.getTrackById(info.id);
  const samples = track.samples.filter(s => (s.dts + s.duration) / s.timescale <= PREVIEW_SECONDS);
  if (!samples.length || samples.length > 10000) throw new Error("Invalid preview duration");
  const end = Math.max(...samples.map(s => s.offset + s.size));
  if (end > buffer.byteLength) {
    buffer = await readBytes(end);
    file = parse(buffer);
    track = file.getTrackById(info.id);
  }
  const entry = track.mdia.minf.stbl.stsd.entries[0];
  const out = createFile();
  // addSample writes fragmented MP4. The empty initial movie/track headers
  // must have zero duration; WebKit otherwise adds that duration to the
  // fragments and reports a 30-second clip as 60 seconds.
  out.init({ timescale: info.timescale });
  const id = out.addTrack({
    type: "mp4a", hdlr: "soun", timescale: info.timescale,
    samplerate: entry.samplerate,
    channel_count: entry.channel_count, samplesize: entry.samplesize,
    description: entry.esds,
  });
  for (const sample of samples) {
    const actual = file.getTrackSample(info.id, sample.number);
    if (!actual?.data) throw new Error("Incomplete preview audio");
    out.addSample(id, actual.data, {
      duration: sample.duration, dts: sample.dts, cts: sample.cts, is_sync: true,
    });
  }
  return out.getBuffer().buffer;
}
