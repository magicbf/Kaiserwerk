// A small zip writer (deflate when the runtime has CompressionStream, otherwise stored). Enough to share a mod.
const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function deflate(data: Uint8Array): Promise<Uint8Array | null> {
  const CS = (globalThis as { CompressionStream?: new (f: string) => { writable: WritableStream; readable: ReadableStream } }).CompressionStream;
  if (!CS || !data.length) return null;
  try {
    const cs = new CS("deflate-raw");
    const w = cs.writable.getWriter();
    void w.write(data as never);
    void w.close();
    return new Uint8Array(await new Response(cs.readable).arrayBuffer());
  } catch {
    return null;
  }
}

const u16 = (n: number) => [n & 255, (n >>> 8) & 255];
const u32 = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];

export async function makeZip(files: Map<string, Uint8Array>, now = new Date()): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const chunks: Uint8Array[] = [];
  const central: number[][] = [];
  let offset = 0;
  for (const [name, data] of files) {
    const nm = enc.encode(name.split("\\").join("/"));
    const packed = await deflate(data);
    const useDeflate = !!packed && packed.length < data.length;
    const body = useDeflate ? packed! : data;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(data);
    const head = [...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(method), ...u16(time), ...u16(date), ...u32(crc), ...u32(body.length), ...u32(data.length), ...u16(nm.length), ...u16(0)];
    chunks.push(new Uint8Array(head), nm, body);
    central.push([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(method), ...u16(time), ...u16(date), ...u32(crc), ...u32(body.length), ...u32(data.length), ...u16(nm.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...Array.from(nm)]);
    offset += head.length + nm.length + body.length;
  }
  const cd = new Uint8Array(central.flat());
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.size), ...u16(files.size), ...u32(cd.length), ...u32(offset), ...u16(0)]);
  const out = new Uint8Array(offset + cd.length + end.length);
  let p = 0;
  for (const c of [...chunks, cd, end]) { out.set(c, p); p += c.length; }
  return out;
}
