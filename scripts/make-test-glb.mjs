// Writes a small textured model (a tower: box with a pyramid roof) as .glb for testing: node scripts/make-test-glb.mjs out.glb
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

function crc(buf) { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const b of buf) x = t[(x ^ b) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; }
function png(w, h, px) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; for (let x = 0; x < w; x++) { const o = y * (w * 4 + 1) + 1 + x * 4; const c = px(x, y); raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2]; raw[o + 3] = 255; } }
  const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
const img = png(64, 64, (x, y) => ((x >> 3) + (y >> 3)) % 2 ? [190, 70, 50] : [230, 200, 150]);

// box 1 x 2 x 1 with a roof
const P = [], N = [], U = [], I = [];
const quad = (a, b, c, d, n) => { const i = P.length / 3; for (const v of [a, b, c, d]) { P.push(...v); N.push(...n); } U.push(0, 1, 1, 1, 1, 0, 0, 0); I.push(i, i + 1, i + 2, i, i + 2, i + 3); };
const x0 = -0.5, x1 = 0.5, z0 = -0.5, z1 = 0.5, y0 = 0, y1 = 2;
quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);
quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
const tri = (a, b, c, n) => { const i = P.length / 3; for (const v of [a, b, c]) { P.push(...v); N.push(...n); } U.push(0, 1, 1, 1, 0.5, 0); I.push(i, i + 1, i + 2); };
const top = [0, 3, 0];
tri([x0, y1, z1], [x1, y1, z1], top, [0, 0.5, 1]);
tri([x1, y1, z0], [x0, y1, z0], top, [0, 0.5, -1]);
tri([x1, y1, z1], [x1, y1, z0], top, [1, 0.5, 0]);
tri([x0, y1, z0], [x0, y1, z1], top, [-1, 0.5, 0]);

const f32 = (a) => Buffer.from(new Float32Array(a).buffer);
const u16 = Buffer.from(new Uint16Array(I).buffer);
const pad = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);
const parts = [pad(f32(P)), pad(f32(N)), pad(f32(U)), pad(u16), pad(img)];
const offs = []; let o = 0; for (const p of parts) { offs.push(o); o += p.length; }
const json = {
  asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 }] }],
  materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.9 } }],
  textures: [{ source: 0 }], images: [{ bufferView: 4, mimeType: "image/png" }],
  buffers: [{ byteLength: o }],
  bufferViews: [
    { buffer: 0, byteOffset: offs[0], byteLength: P.length * 4 }, { buffer: 0, byteOffset: offs[1], byteLength: N.length * 4 },
    { buffer: 0, byteOffset: offs[2], byteLength: U.length * 4 }, { buffer: 0, byteOffset: offs[3], byteLength: I.length * 2 }, { buffer: 0, byteOffset: offs[4], byteLength: img.length },
  ],
  accessors: [
    { bufferView: 0, componentType: 5126, count: P.length / 3, type: "VEC3", min: [-0.5, 0, -0.5], max: [0.5, 3, 0.5] },
    { bufferView: 1, componentType: 5126, count: N.length / 3, type: "VEC3" }, { bufferView: 2, componentType: 5126, count: U.length / 2, type: "VEC2" },
    { bufferView: 3, componentType: 5123, count: I.length, type: "SCALAR" },
  ],
};
let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
const bin = Buffer.concat(parts);
const head = Buffer.alloc(12); head.write("glTF", 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
const ch = (t, d) => { const b = Buffer.alloc(8); b.writeUInt32LE(d.length, 0); b.write(t, 4, "latin1"); return Buffer.concat([b, d]); };
const jb = ch("JSON", js); jb.writeUInt32LE(js.length, 0);
const bb = ch("BIN\0", bin);
writeFileSync(process.argv[2] ?? "tower.glb", Buffer.concat([head, jb, bb]));
