// Inspect fast-start MP4 metadata without downloading or decoding its frames.
// Return null for incomplete/unknown headers so callers can fetch more metadata.
export function videoContainerInfo(bytes) {
  const containers = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl']);
  function walk(start, end, depth = 0) {
    if (depth > 8) return null;
    for (let offset = start; offset + 8 <= Math.min(end, bytes.length);) {
      let size = bytes.readUInt32BE(offset), header = 8;
      const type = bytes.toString('ascii', offset + 4, offset + 8);
      if (size === 1) {
        if (offset + 16 > bytes.length) return null;
        size = Number(bytes.readBigUInt64BE(offset + 8)); header = 16;
      } else if (size === 0) size = end - offset;
      if (!Number.isSafeInteger(size) || size < header || offset + size > end) return null;
      if (containers.has(type)) {
        const result = walk(offset + header, offset + size, depth + 1);
        if (result) return result;
      } else if (type === 'stsd') {
        const entry = offset + header + 8;
        if (entry + 86 > Math.min(offset + size, bytes.length)) return null;
        const entrySize = bytes.readUInt32BE(entry), codec = bytes.toString('ascii', entry + 4, entry + 8);
        if (entrySize < 86 || entry + entrySize > offset + size) return null;
        const width = bytes.readUInt16BE(entry + 32), height = bytes.readUInt16BE(entry + 34);
        if (!width || !height) return null;
        if (['vp09', 'av01', 'hvc1', 'hev1'].includes(codec)) return { codec_name: { vp09: 'vp9', av01: 'av1', hvc1: 'hevc', hev1: 'hevc' }[codec], width, height, compatible: false };
        if (['avc1', 'avc3'].includes(codec)) {
          for (let child = entry + 86; child + 10 <= Math.min(entry + entrySize, bytes.length);) {
            const length = bytes.readUInt32BE(child);
            if (length < 8 || child + length > entry + entrySize) return null;
            if (bytes.toString('ascii', child + 4, child + 8) === 'avcC' && bytes[child + 8] === 1) {
              const avcProfile = bytes[child + 9];
              return { codec_name: 'h264', avcProfile, width, height, compatible: [66, 77, 100].includes(avcProfile) };
            }
            child += length;
          }
        }
      }
      offset += size;
    }
    return null;
  }
  return walk(0, Number.MAX_SAFE_INTEGER);
}
