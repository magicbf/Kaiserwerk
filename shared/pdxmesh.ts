// Paradox .mesh files in their binary form ("@@b@"): a tree of named nodes with typed arrays.
//   "@@b@"  then a property  !<len><name><type><count><values>  and nodes  [[<name>\0  (the number of [ is the depth)
// Types: i = int32, f = float32, s = strings (each: uint32 length including the NUL, bytes, NUL).
// Reading and writing round-trips the game's own files byte for byte, so what we write is what the game expects.
export type PropType = "i" | "f" | "s";
export interface Prop { name: string; type: PropType; values: number[] | string[] }
export interface MeshNode { name: string; props: Prop[]; children: MeshNode[] }
export interface MeshFile { header: Prop[]; nodes: MeshNode[] }

const dec = new TextDecoder("latin1");
const enc = new TextEncoder();

export function readMesh(buf: Uint8Array): MeshFile {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (dec.decode(buf.subarray(0, 4)) !== "@@b@") throw new Error("Not a binary .mesh file");
  let p = 4;
  const header: Prop[] = [];
  const roots: MeshNode[] = [];
  const stack: MeshNode[] = [];
  const prop = (): Prop => {
    const len = buf[p++];
    const name = dec.decode(buf.subarray(p, p + len));
    p += len;
    const type = String.fromCharCode(buf[p++]) as PropType;
    const count = dv.getUint32(p, true);
    p += 4;
    if (type === "i") {
      const v: number[] = [];
      for (let i = 0; i < count; i++, p += 4) v.push(dv.getInt32(p, true));
      return { name, type, values: v };
    }
    if (type === "f") {
      const v: number[] = [];
      for (let i = 0; i < count; i++, p += 4) v.push(dv.getFloat32(p, true));
      return { name, type, values: v };
    }
    if (type === "s") {
      const v: string[] = [];
      for (let i = 0; i < count; i++) {
        const n = dv.getUint32(p, true);
        p += 4;
        v.push(dec.decode(buf.subarray(p, p + n - 1)));
        p += n;
      }
      return { name, type, values: v };
    }
    throw new Error(`Unknown property type "${type}" at ${p}`);
  };
  while (p < buf.length) {
    const c = buf[p];
    if (c === 0x21) {
      p++;
      const pr = prop();
      const owner = stack[stack.length - 1];
      if (owner) owner.props.push(pr);
      else header.push(pr);
    } else if (c === 0x5b) {
      let depth = 0;
      while (buf[p] === 0x5b) { depth++; p++; }
      let e = p;
      while (buf[e] !== 0) e++;
      const node: MeshNode = { name: dec.decode(buf.subarray(p, e)), props: [], children: [] };
      p = e + 1;
      stack.length = depth - 1;
      if (depth === 1) roots.push(node);
      else stack[depth - 2].children.push(node);
      stack[depth - 1] = node;
    } else {
      throw new Error(`Unexpected byte ${c} at ${p}`);
    }
  }
  return { header, nodes: roots };
}

export function writeMesh(f: MeshFile): Uint8Array {
  const out: number[] = [...enc.encode("@@b@")];
  const u32 = (n: number) => out.push(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255);
  const prop = (pr: Prop) => {
    out.push(0x21, pr.name.length, ...enc.encode(pr.name), pr.type.charCodeAt(0));
    u32(pr.values.length);
    const b = new DataView(new ArrayBuffer(4));
    if (pr.type === "i") for (const v of pr.values as number[]) { b.setInt32(0, v, true); out.push(b.getUint8(0), b.getUint8(1), b.getUint8(2), b.getUint8(3)); }
    else if (pr.type === "f") for (const v of pr.values as number[]) { b.setFloat32(0, v, true); out.push(b.getUint8(0), b.getUint8(1), b.getUint8(2), b.getUint8(3)); }
    else for (const s of pr.values as string[]) { const e = enc.encode(s); u32(e.length + 1); out.push(...e, 0); }
  };
  const node = (n: MeshNode, depth: number) => {
    for (let i = 0; i < depth; i++) out.push(0x5b);
    out.push(...enc.encode(n.name), 0);
    n.props.forEach(prop);
    n.children.forEach((c) => node(c, depth + 1));
  };
  f.header.forEach(prop);
  f.nodes.forEach((n) => node(n, 1));
  return Uint8Array.from(out);
}

export const child = (n: MeshNode, name: string) => n.children.find((c) => c.name === name);
export const prop = (n: MeshNode | undefined, name: string) => n?.props.find((p) => p.name === name);
