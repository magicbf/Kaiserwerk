// DDS images, as the game uses them for icons and portraits: read DXT1/3/5 and uncompressed,
// write uncompressed 32-bit (BGRA), which every HOI4 UI sprite accepts.

export interface Image {
  width: number;
  height: number;
  /** RGBA, row by row, top to bottom */
  rgba: Uint8ClampedArray;
}

const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const fourcc = (s: string) => s.charCodeAt(0) | (s.charCodeAt(1) << 8) | (s.charCodeAt(2) << 16) | (s.charCodeAt(3) << 24);

function rgb565(c: number): [number, number, number] {
  const r = (c >> 11) & 31, g = (c >> 5) & 63, b = c & 31;
  return [(r << 3) | (r >> 2), (g << 2) | (g >> 4), (b << 3) | (b >> 2)];
}

/** One 4x4 colour block of DXT1/3/5 into `out` (RGBA, image width w). `hasAlpha1` = DXT1 punch-through. */
function colourBlock(b: Uint8Array, o: number, out: Uint8ClampedArray, bx: number, by: number, w: number, h: number, dxt1: boolean) {
  const c0 = b[o] | (b[o + 1] << 8), c1 = b[o + 2] | (b[o + 3] << 8);
  const p0 = rgb565(c0), p1 = rgb565(c1);
  const pal: [number, number, number, number][] = [[...p0, 255], [...p1, 255], [0, 0, 0, 255], [0, 0, 0, 255]];
  if (c0 > c1 || !dxt1) {
    pal[2] = [Math.round((2 * p0[0] + p1[0]) / 3), Math.round((2 * p0[1] + p1[1]) / 3), Math.round((2 * p0[2] + p1[2]) / 3), 255];
    pal[3] = [Math.round((p0[0] + 2 * p1[0]) / 3), Math.round((p0[1] + 2 * p1[1]) / 3), Math.round((p0[2] + 2 * p1[2]) / 3), 255];
  } else {
    pal[2] = [(p0[0] + p1[0]) >> 1, (p0[1] + p1[1]) >> 1, (p0[2] + p1[2]) >> 1, 255];
    pal[3] = [0, 0, 0, 0];
  }
  const bits = u32(b, o + 4);
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) {
      const px = bx * 4 + x, py = by * 4 + y;
      if (px >= w || py >= h) continue;
      const c = pal[(bits >>> (2 * (y * 4 + x))) & 3];
      const i = (py * w + px) * 4;
      out[i] = c[0];
      out[i + 1] = c[1];
      out[i + 2] = c[2];
      out[i + 3] = c[3];
    }
}

export function decodeDds(b: Uint8Array): Image {
  if (b.length < 128 || u32(b, 0) !== 0x20534444) throw new Error("Not a DDS image");
  const height = u32(b, 12), width = u32(b, 16);
  const pfFlags = u32(b, 80), cc = u32(b, 84), bpp = u32(b, 88);
  const masks = [u32(b, 92), u32(b, 96), u32(b, 100), u32(b, 104)]; // R G B A
  if (!width || !height || width > 8192 || height > 8192) throw new Error("Unsupported DDS size");
  const rgba = new Uint8ClampedArray(width * height * 4);
  let o = 128;
  if (cc === fourcc("DX10")) o += 20;
  if (pfFlags & 4) {
    const dxt1 = cc === fourcc("DXT1"), dxt3 = cc === fourcc("DXT3"), dxt5 = cc === fourcc("DXT5");
    if (!dxt1 && !dxt3 && !dxt5) throw new Error(`Unsupported DDS format ${String.fromCharCode(cc & 255, (cc >> 8) & 255, (cc >> 16) & 255, (cc >>> 24) & 255)}`);
    const size = dxt1 ? 8 : 16;
    const bw = Math.ceil(width / 4), bh = Math.ceil(height / 4);
    for (let by = 0; by < bh; by++)
      for (let bx = 0; bx < bw; bx++) {
        const at = o + (by * bw + bx) * size;
        if (at + size > b.length) throw new Error("Truncated DDS");
        colourBlock(b, dxt1 ? at : at + 8, rgba, bx, by, width, height, dxt1);
        if (dxt3)
          for (let y = 0; y < 4; y++)
            for (let x = 0; x < 4; x++) {
              const px = bx * 4 + x, py = by * 4 + y;
              if (px >= width || py >= height) continue;
              const nib = (b[at + y * 2 + (x >> 1)] >> ((x & 1) * 4)) & 15;
              rgba[(py * width + px) * 4 + 3] = nib * 17;
            }
        if (dxt5) {
          const a0 = b[at], a1 = b[at + 1];
          const al = [a0, a1, 0, 0, 0, 0, 0, 0];
          if (a0 > a1) for (let i = 1; i <= 6; i++) al[i + 1] = Math.round(((7 - i) * a0 + i * a1) / 7);
          else {
            for (let i = 1; i <= 4; i++) al[i + 1] = Math.round(((5 - i) * a0 + i * a1) / 5);
            al[6] = 0;
            al[7] = 255;
          }
          let lo = 0, hi = 0;
          for (let i = 0; i < 3; i++) lo |= b[at + 2 + i] << (8 * i);
          for (let i = 0; i < 3; i++) hi |= b[at + 5 + i] << (8 * i);
          for (let i = 0; i < 16; i++) {
            const bit = i * 3;
            const code = bit < 24 ? (lo >>> bit) & 7 : (hi >>> (bit - 24)) & 7;
            const px = bx * 4 + (i & 3), py = by * 4 + (i >> 2);
            if (px < width && py < height) rgba[(py * width + px) * 4 + 3] = al[code];
          }
        }
      }
    return { width, height, rgba };
  }
  // uncompressed, any channel masks
  const bytes = bpp >> 3;
  if (!(pfFlags & 0x40) && !(pfFlags & 0x2) && !(pfFlags & 0x20000)) throw new Error("Unsupported DDS pixel format");
  if (bytes < 1 || bytes > 4) throw new Error("Unsupported DDS bit depth");
  const shift = (m: number) => (m ? 31 - Math.clz32(m & -m) : 0);
  const maxOf = (m: number) => (m ? m >>> shift(m) : 0);
  const hasA = !!(pfFlags & 1) && masks[3] !== 0;
  for (let i = 0; i < width * height; i++) {
    const at = o + i * bytes;
    if (at + bytes > b.length) throw new Error("Truncated DDS");
    let v = 0;
    for (let k = 0; k < bytes; k++) v |= b[at + k] << (8 * k);
    v >>>= 0;
    const ch = (m: number) => (m ? Math.round((((v & m) >>> shift(m)) * 255) / maxOf(m)) : 0);
    const lum = pfFlags & 0x20000;
    rgba[i * 4] = lum ? ch(masks[0]) : ch(masks[0]);
    rgba[i * 4 + 1] = lum ? ch(masks[0]) : ch(masks[1]);
    rgba[i * 4 + 2] = lum ? ch(masks[0]) : ch(masks[2]);
    rgba[i * 4 + 3] = hasA ? ch(masks[3]) : 255;
  }
  return { width, height, rgba };
}

/** Uncompressed 32-bit BGRA DDS, the same layout the game's own focus icons use. */
export function encodeDds(img: Image): Uint8Array {
  const { width, height, rgba } = img;
  const out = new Uint8Array(128 + width * height * 4);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x20534444, true);
  dv.setUint32(4, 124, true);
  dv.setUint32(8, 0x0000100f | 0x8, true); // caps, height, width, pitch, pixelformat
  dv.setUint32(12, height, true);
  dv.setUint32(16, width, true);
  dv.setUint32(20, width * 4, true);
  dv.setUint32(76, 32, true);
  dv.setUint32(80, 0x41, true); // RGB + alpha
  dv.setUint32(88, 32, true);
  dv.setUint32(92, 0x00ff0000, true);
  dv.setUint32(96, 0x0000ff00, true);
  dv.setUint32(100, 0x000000ff, true);
  dv.setUint32(104, 0xff000000, true);
  dv.setUint32(108, 0x1000, true); // texture
  for (let i = 0; i < width * height; i++) {
    out[128 + i * 4] = rgba[i * 4 + 2];
    out[128 + i * 4 + 1] = rgba[i * 4 + 1];
    out[128 + i * 4 + 2] = rgba[i * 4];
    out[128 + i * 4 + 3] = rgba[i * 4 + 3];
  }
  return out;
}

/** Sprite definitions from an interface .gfx file: name -> texture path. */
export function parseSprites(src: string): Map<string, { texture: string; frames: number }> {
  const out = new Map<string, { texture: string; frames: number }>();
  const re = /spriteType\s*=\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/gi;
  for (const m of src.matchAll(re)) {
    const body = m[1];
    const name = /\bname\s*=\s*"([^"]+)"/i.exec(body)?.[1];
    const tex = /\btexturefile\s*=\s*"([^"]+)"/i.exec(body)?.[1];
    if (name && tex) out.set(name, { texture: tex.replace(/[\\/]+/g, "/"), frames: Number(/noOfFrames\s*=\s*(\d+)/i.exec(body)?.[1] ?? 1) });
  }
  return out;
}

/** Add (or replace) a sprite definition in an interface .gfx file's text. */
export function addSpriteDef(src: string, name: string, texture: string): string {
  const def = `\tSpriteType = {\n\t\tname = "${name}"\n\t\ttexturefile = "${texture}"\n\t}\n`;
  if (!src.trim()) return `spriteTypes = {\n${def}}\n`;
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const existing = new RegExp(String.raw`[ \t]*spriteType\s*=\s*\{[^{}]*name\s*=\s*"${esc}"[^{}]*\}\r?\n?`, "i");
  if (existing.test(src)) return src.replace(existing, def);
  const end = src.lastIndexOf("}");
  return end < 0 ? `${src}\n${def}` : `${src.slice(0, end)}${def}${src.slice(end)}`;
}
