// Turn any sound file the browser can play (mp3, wav, m4a, ogg, flac) into an Ogg Vorbis file, which is what the
// game plays. Runs here on the computer; nothing is uploaded.
import { createOggEncoder } from "wasm-media-encoders";

export interface Converted {
  bytes: Uint8Array;
  seconds: number;
}

export async function toOgg(file: Blob, onProgress?: (done: number) => void, quality = 4): Promise<Converted> {
  const ctx = new AudioContext();
  let buf: AudioBuffer;
  try {
    buf = await ctx.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error("This file could not be read as audio. Try an MP3, WAV or OGG file.");
  } finally {
    void ctx.close();
  }
  const channels = Math.min(2, buf.numberOfChannels) as 1 | 2;
  const enc = await createOggEncoder();
  enc.configure({ channels, sampleRate: buf.sampleRate, vbrQuality: quality });
  const data = Array.from({ length: channels }, (_, i) => buf.getChannelData(i));
  const parts: Uint8Array[] = [];
  const STEP = 1 << 16;
  for (let off = 0; off < buf.length; off += STEP) {
    const out = enc.encode(data.map((d) => d.subarray(off, Math.min(buf.length, off + STEP))));
    if (out.length) parts.push(out.slice());
    onProgress?.(Math.min(1, (off + STEP) / buf.length));
    if ((off / STEP) % 8 === 7) await new Promise((r) => setTimeout(r, 0));
  }
  const last = enc.finalize();
  if (last.length) parts.push(last.slice());
  const bytes = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    bytes.set(p, at);
    at += p.length;
  }
  return { bytes, seconds: buf.duration };
}

export const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
