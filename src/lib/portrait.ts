// Portrait studio core: a portrait is a small spec (one choice per category plus colours); the renderer draws
// layered vector parts at 4x, runs a painterly filter, and the result is cut to 156x210 and 34x51.
// Every part is drawn by this code, so the pictures are ours and the same spec always gives the same face.

export interface Category {
  id: string;
  label: string;
  group: "Face" | "Hair" | "Clothes" | "Picture";
  /** option names; the count is what the editor shows in its header */
  names: string[];
}

const mul = (bases: string[], variants: string[]) => bases.flatMap((b) => variants.map((v) => `${b}, ${v}`));

const FACE_BASES = ["Oval", "Square", "Long", "Round", "Heavy jaw", "Narrow chin", "Heart", "Diamond"];
const EYE_BASES = ["Almond", "Round", "Hooded", "Deep-set", "Narrow", "Wide", "Tired", "Upturned"];
const BROW_BASES = ["Straight", "Arched", "Bushy", "Thin", "Heavy", "Angled", "Soft", "Flat"];
const NOSE_BASES = ["Straight", "Aquiline", "Flat", "Broad", "Upturned", "Long", "Button", "Broken"];
const MOUTH_BASES = ["Thin", "Full", "Wide", "Small", "Straight", "Bow", "Heavy lower", "Narrow"];
const EAR_BASES = ["Small", "Average", "Large", "Folded", "Pointed", "Flat"];
const NECK_BASES = ["Thin", "Average", "Stocky", "Thick neck", "Broad shoulders", "Sloped"];
const HAIR_BASES = ["Slicked back", "Side parting", "Cropped", "Bald with fringe", "Long", "Wavy", "Pompadour", "Curly", "Tied back", "Receding"];
const MUSTACHE = ["None", "Toothbrush", "Handlebar", "Walrus", "Pencil", "Chevron", "Kaiser", "Imperial"];
const BEARD = ["Clean", "Stubble", "Goatee", "Full beard", "Mutton chops"];
const HEAD = ["None", "Peaked cap", "Side cap", "Steel helmet", "Fur hat", "Beret", "Crown", "Fez"];
const ACC = ["None", "Round glasses", "Pince-nez", "Monocle", "Aviators", "Eye patch", "Pipe", "Cigar"];
const UNI = ["Field tunic", "Greatcoat", "Dress uniform", "Suit", "Robe", "Civilian jacket", "Naval jacket", "Air force tunic", "High collar", "Turtleneck"];
const COLLAR = ["Open collar", "Stiff collar", "Tie", "Bow tie", "Scarf", "Rank tabs"];
const MEDALS = ["None", "Single cross", "Two rows", "Full chest", "Sash", "Ribbon bars", "Stars and orders", "Neck order"];
const BACK = ["Plain studio", "Gradient", "Coloured fields", "Map table", "Office shelves", "Banners", "Sky", "Curtains", "Brick wall", "Columns"];
const MARKS = ["Crow's feet", "Forehead lines", "Jowls", "Duelling scar", "Birthmark", "Freckles", "Mole", "Tired eyes", "Laugh lines", "Brow scar"];
const EXPR = ["Stern", "Proud", "Tired", "Angry", "Kindly", "Shrewd", "Calm", "Worried", "Amused", "Determined"];

export const SKIN = [
  ...Array.from({ length: 30 }, (_, i) => {
    const t = i / 29;
    const r = Math.round(250 - 150 * t), g = Math.round(222 - 150 * t), b = Math.round(200 - 140 * t);
    return { name: `Natural ${i + 1}`, c: `rgb(${r},${g - (i % 3) * 3},${b - (i % 2) * 4})` };
  }),
  ...["#7fb27a", "#5f9f6a", "#6fa6c8", "#4f7fb5", "#9a7cc2", "#7b5fa8", "#9aa3a8", "#6d767c", "#d9b45a", "#c79a35", "#c75a4a", "#a8382f", "#d68ab0", "#e6a2a2", "#5bb0a8", "#3d8f89", "#b8c46a", "#e8e0d0"].map((c, i) => ({ name: `Fantasy ${i + 1}`, c })),
];
export const HAIRC = [
  ...["#0b0908", "#17110d", "#241810", "#33200f", "#4a2e16", "#5e3b1d", "#74492a", "#8a5a32", "#a06a3a", "#b8814a", "#c99a5c", "#d9b374", "#e3c78f", "#ead9a8", "#9c4a22", "#b25a2a", "#c46a35", "#7b7b7b", "#9a9a9a", "#b8b8b8", "#d4d4d4", "#ececec", "#3b3b40", "#524a44", "#6b5a4a", "#8b7255", "#a58a66", "#c2a47a"].map((c, i) => ({ name: `Natural ${i + 1}`, c })),
  ...["#3c9a55", "#2f6fb8", "#d45a9a", "#8a4fc0", "#cf3a3a", "#e0a020", "#20a8a0", "#f0f0ff", "#ff7a3a", "#7ad0e8", "#a0e060", "#403060"].map((c, i) => ({ name: `Fantasy ${i + 1}`, c })),
];
export const EYEC = [
  ...["#3b2412", "#5a3a1c", "#7a5028", "#8a6a3a", "#a47a3a", "#6b7a3a", "#4a7a4a", "#3a6a52", "#4a8aa0", "#5a8ac0", "#3a6aa8", "#2a4a88", "#7a8aa0", "#8a9aa8", "#aab4be", "#5a5a60", "#6a6252", "#8a7a4a", "#2a1a10", "#1a1410"].map((c, i) => ({ name: `Natural ${i + 1}`, c })),
  ...["#d8a020", "#d03030", "#f2f2f2", "#40e0c0", "#a040e0", "#40a0ff", "#ff60a0", "#80ff40", "#202020", "#f0d060", "#ff8040", "#60f0ff", "#a8c8ff", "#c8ffa8", "#ffc8a8", "#8040a0"].map((c, i) => ({ name: `Fantasy ${i + 1}`, c })),
];

export const CATEGORIES: Category[] = [
  { id: "face", label: "Face shape and jaw", group: "Face", names: mul(FACE_BASES, ["soft", "defined", "pointed", "wide"]) },
  { id: "eyes", label: "Eyes", group: "Face", names: mul(EYE_BASES, ["plain", "heavy lids", "high lids", "tilted"]) },
  { id: "brows", label: "Eyebrows", group: "Face", names: mul(BROW_BASES, ["medium", "thick", "thin", "high"]) },
  { id: "nose", label: "Nose", group: "Face", names: mul(NOSE_BASES, ["medium", "narrow", "wide", "long"]) },
  { id: "mouth", label: "Lips and mouth", group: "Face", names: mul(MOUTH_BASES, ["neutral", "slight smile", "frown", "smirk"]) },
  { id: "ears", label: "Ears", group: "Face", names: mul(EAR_BASES, ["tiny", "small", "medium", "big", "huge"]) },
  { id: "marks", label: "Wrinkles, scars and marks", group: "Face", names: mul(MARKS, ["left", "right", "both", "faint"]) },
  { id: "expression", label: "Expression", group: "Face", names: mul(EXPR, ["mild", "strong", "subtle"]) },
  { id: "build", label: "Build and neck", group: "Face", names: mul(NECK_BASES, ["narrow", "slim", "average", "wide", "very wide"]) },
  { id: "hair", label: "Hair style", group: "Hair", names: mul(HAIR_BASES, ["short", "medium", "long", "high volume", "low volume", "high hairline"]) },
  { id: "facialhair", label: "Facial hair", group: "Hair", names: mul(MUSTACHE, BEARD) },
  { id: "headwear", label: "Headwear", group: "Clothes", names: mul(HEAD, ["grey", "olive", "navy", "black", "red"]) },
  { id: "acc", label: "Glasses and accessories", group: "Clothes", names: mul(ACC, ["thin", "thick", "dark", "gold"]) },
  { id: "uniform", label: "Uniforms and clothing", group: "Clothes", names: mul(UNI, ["field grey", "olive", "navy", "black", "tan", "white"]) },
  { id: "collar", label: "Collar and tie", group: "Clothes", names: mul(COLLAR, ["plain", "red", "gold", "blue", "dark", "light"]) },
  { id: "medals", label: "Medals and decorations", group: "Clothes", names: mul(MEDALS, ["gold", "silver", "bronze", "red ribbon", "mixed"]) },
  { id: "background", label: "Background", group: "Picture", names: mul(BACK, ["warm", "cool", "dark", "light"]) },
  { id: "grade", label: "Lighting and colour grade", group: "Picture", names: mul(["Warm sepia", "Cold grey", "High contrast", "Soft", "Poster", "Golden"], ["faint", "light", "medium", "strong", "heavy"]) },
];

export interface PortraitSpec {
  /** option index per category id */
  pick: Record<string, number>;
  skin: string;
  hair: string;
  eyes: string;
  /** age in years, 20 to 85 */
  age: number;
  filter: "realistic" | "painted" | "poster";
  /** the person's own photo as a data URL, used instead of drawn face parts when set */
  photo?: string | null;
}

export const defaultSpec = (): PortraitSpec => ({
  pick: Object.fromEntries(CATEGORIES.map((c) => [c.id, 0])),
  skin: SKIN[10].c,
  hair: HAIRC[4].c,
  eyes: EYEC[2].c,
  age: 45,
  filter: "painted",
});

// ---------- seeded randomness
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export function randomise(spec: PortraitSpec, locked: Set<string>, mode: "realistic" | "anything", seed = Math.floor(Math.random() * 1e9)): PortraitSpec {
  const r = rng(seed);
  const out: PortraitSpec = { ...spec, pick: { ...spec.pick } };
  for (const c of CATEGORIES) if (!locked.has(c.id)) out.pick[c.id] = Math.floor(r() * c.names.length);
  const nat = (list: { c: string }[], n: number) => list[Math.floor(r() * (mode === "realistic" ? n : list.length))].c;
  if (!locked.has("skin")) out.skin = nat(SKIN, 30);
  if (!locked.has("haircolor")) out.hair = nat(HAIRC, 28);
  if (!locked.has("eyecolor")) out.eyes = nat(EYEC, 20);
  if (!locked.has("age")) out.age = 25 + Math.floor(r() * 55);
  return out;
}

// ---------- colour helpers
function parse(c: string): [number, number, number] {
  const m = /^#([0-9a-f]{6})$/i.exec(c);
  if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)];
  const n = c.match(/\d+/g)!.map(Number);
  return [n[0], n[1], n[2]];
}
const rgb = (c: [number, number, number]) => `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.round(v)))).join(",")})`;
const shade = (c: string, k: number) => {
  const p = parse(c);
  return rgb(k < 0 ? (p.map((v) => v * (1 + k)) as [number, number, number]) : (p.map((v) => v + (255 - v) * k) as [number, number, number]));
};
const mix = (a: string, b: string, t: number) => {
  const x = parse(a), y = parse(b);
  return rgb([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as [number, number, number]);
};

const UNI_COLORS = ["#5b6068", "#5a6240", "#243452", "#1e1e22", "#9a8a68", "#e4e2da"];
const ACCENT = ["#cfcfcf", "#a52a2a", "#c9a24a", "#2f5fa8", "#2a2a2a", "#f0ead8"];
const HEAD_COLORS = ["#5b6068", "#5a6240", "#243452", "#1e1e22", "#a52a2a"];
const MEDAL_COLORS = ["#c9a24a", "#c8ccd2", "#a8703a", "#b03030", "#c9a24a"];
const BACK_TONES = [["#5a4a36", "#2a2118"], ["#3a4a5c", "#171e28"], ["#26231f", "#0c0b0a"], ["#a39a86", "#6c6554"]];

const W = 156, H = 210;

type Ctx = CanvasRenderingContext2D;

function blob(ctx: Ctx, pts: [number, number][], close = true) {
  // smooth closed curve through points (Catmull-Rom to Bezier)
  const n = pts.length;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  const at = (i: number) => pts[(i + n) % n];
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const p0 = close ? at(i - 1) : pts[Math.max(0, i - 1)], p1 = at(i), p2 = close ? at(i + 1) : pts[i + 1], p3 = close ? at(i + 2) : pts[Math.min(n - 1, i + 2)];
    ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
  if (close) ctx.closePath();
}
const mirror = (half: [number, number][]): [number, number][] => [...half, ...[...half].reverse().slice(1, -1).map(([x, y]) => [156 - x, y] as [number, number])];

function faceParams(i: number) {
  const base = Math.floor(i / 4), v = i % 4;
  const B = [
    { wt: 36, wc: 41, wj: 33, len: 130, cw: 14 },
    { wt: 38, wc: 42, wj: 40, len: 126, cw: 22 },
    { wt: 33, wc: 36, wj: 31, len: 140, cw: 14 },
    { wt: 40, wc: 44, wj: 38, len: 120, cw: 20 },
    { wt: 37, wc: 42, wj: 42, len: 128, cw: 24 },
    { wt: 38, wc: 41, wj: 30, len: 134, cw: 9 },
    { wt: 41, wc: 40, wj: 28, len: 132, cw: 8 },
    { wt: 34, wc: 44, wj: 30, len: 132, cw: 10 },
  ][base];
  const jv = [[0, 0], [4, 3], [-5, -5], [5, 4]][v];
  return { ...B, wj: B.wj + jv[0], cw: B.cw + jv[1] };
}

export async function renderPortrait(canvas: HTMLCanvasElement, spec: PortraitSpec, scale = 4): Promise<void> {
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const P = spec.pick;
  if (spec.photo) {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("The photo could not be read"));
      i.src = spec.photo!;
    });
    drawBackground(ctx, P.background);
    const k = Math.max(W / img.width, H / img.height);
    ctx.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k);
    filterStack(ctx, canvas, scale, spec.filter, P.grade);
    return;
  }
  const age = Math.max(20, Math.min(90, spec.age));
  const ageT = (age - 20) / 65;
  const skin = spec.skin;
  const skinD = shade(skin, -0.28), skinL = shade(skin, 0.18);
  const hairC = mix(spec.hair, "#bdbdbd", Math.max(0, (age - 45) / 40));
  const hairD = shade(hairC, -0.35);
  const cx = 78;
  const face = faceParams(P.face);
  const faceTop = 40, faceBot = faceTop + face.len * 0.78;

  // background
  drawBackground(ctx, P.background);

  // grade overlays are applied at the end; body first
  const uniCol = UNI_COLORS[P.uniform % 6];
  const uniKind = Math.floor(P.uniform / 6);
  const accent = ACCENT[P.collar % 6];
  const collarKind = Math.floor(P.collar / 6);
  const [neckW, shoulderW] = (() => {
    const b = Math.floor(P.build / 5), v = P.build % 5;
    return [[10, 13, 16, 19, 15, 12][b] + v * 1.5, [62, 70, 74, 80, 88, 64][b] + v * 3];
  })();

  // back hair (long styles) behind head
  const hairKind = Math.floor(P.hair / 6), hairVar = P.hair % 6;
  drawHairBack(ctx, hairKind, hairVar, hairC, hairD, face, faceTop);

  // shoulders and clothing
  drawBody(ctx, uniKind, uniCol, accent, collarKind, skin, skinD, neckW, shoulderW, faceBot, P.medals, ageT);

  // ears
  const eb = Math.floor(P.ears / 5), ev = P.ears % 5;
  const earS = 0.75 + ev * 0.12, earY = faceTop + face.len * 0.34;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(cx + side * (face.wc + 1), earY);
    ctx.scale(side, 1);
    ctx.fillStyle = skin;
    ctx.strokeStyle = skinD;
    ctx.lineWidth = 0.8;
    const pointed = eb === 4, big = eb === 2 ? 1.2 : eb === 0 ? 0.85 : 1;
    ctx.beginPath();
    ctx.moveTo(0, -6 * earS * big);
    ctx.bezierCurveTo(8 * earS * big, pointed ? -14 * earS : -7 * earS, 9 * earS * big, 8 * earS, 1, 10 * earS * big);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = skinD;
    ctx.beginPath();
    ctx.moveTo(2, -2 * earS);
    ctx.quadraticCurveTo(5.5 * earS, 1, 2.5, 6 * earS);
    ctx.stroke();
    ctx.restore();
  }

  // head
  const half: [number, number][] = [
    [cx, faceTop],
    [cx + face.wt * 0.7, faceTop + 4],
    [cx + face.wt, faceTop + face.len * 0.28],
    [cx + face.wc, faceTop + face.len * 0.45],
    [cx + face.wj, faceTop + face.len * 0.62],
    [cx + face.cw + 6, faceTop + face.len * 0.76],
    [cx + face.cw * 0.5, faceBot],
    [cx, faceBot + 1.5],
  ];
  const pts = mirror(half.map(([x, y]) => [x, y] as [number, number]));
  blob(ctx, pts);
  const g = ctx.createLinearGradient(cx - face.wc, 0, cx + face.wc, 0);
  g.addColorStop(0, skinD);
  g.addColorStop(0.28, skin);
  g.addColorStop(0.62, skinL);
  g.addColorStop(1, shade(skin, -0.2));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  blob(ctx, pts);
  ctx.clip();
  // brow ridge, cheek and jaw shading
  const sg = ctx.createRadialGradient(cx - 8, faceTop + face.len * 0.3, 4, cx, faceTop + face.len * 0.5, face.wc * 1.4);
  sg.addColorStop(0, "rgba(255,255,255,0.12)");
  sg.addColorStop(1, "rgba(0,0,0,0.22)");
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(0,0,0,0.12)";
  ctx.beginPath();
  ctx.ellipse(cx, faceBot - 2, face.cw + 16, 9, 0, 0, Math.PI);
  ctx.fill();
  ctx.restore();

  const eyeY = faceTop + face.len * 0.36, eyeDx = 17 + (P.face % 3) * 0.6;
  const ex = expression(Math.floor(P.expression / 3), P.expression % 3);

  // marks and age lines
  drawMarks(ctx, P.marks, ageT, skinD, eyeY, eyeDx, cx, faceTop, face);

  // eyes
  const ebase = Math.floor(P.eyes / 4), evar = P.eyes % 4;
  const E = [
    { w: 12, h: 5.2, tilt: 0.0, lid: 0.35 }, { w: 10, h: 6.6, tilt: 0, lid: 0.25 }, { w: 12, h: 4.8, tilt: 0, lid: 0.6 }, { w: 11, h: 5, tilt: 0, lid: 0.5 },
    { w: 12, h: 3.6, tilt: 0, lid: 0.4 }, { w: 14, h: 6.4, tilt: 0, lid: 0.25 }, { w: 12, h: 4.4, tilt: -0.12, lid: 0.55 }, { w: 12, h: 5, tilt: 0.22, lid: 0.3 },
  ][ebase];
  const lidv = [0, 0.25, -0.15, 0][evar], tiltv = evar === 3 ? 0.18 : 0;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(cx + side * eyeDx, eyeY);
    ctx.scale(side, 1);
    ctx.rotate(E.tilt + tiltv + ex.tilt * 0.05);
    const h = Math.max(1.6, E.h * (1 - ex.squint * 0.45));
    const lid = Math.min(0.9, E.lid + lidv + ageT * 0.15);
    ctx.beginPath();
    ctx.moveTo(-E.w / 2, 0);
    ctx.bezierCurveTo(-E.w / 4, -h * (1.1 - lid * 0.5), E.w / 4, -h * (1.1 - lid * 0.5), E.w / 2, 0.4);
    ctx.bezierCurveTo(E.w / 4, h * 0.8, -E.w / 4, h * 0.8, -E.w / 2, 0);
    ctx.closePath();
    ctx.fillStyle = "#ece6dc";
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = spec.eyes;
    ctx.beginPath();
    ctx.arc(1.2, 0, Math.min(h * 0.95, 3.6), 0, 7);
    ctx.fill();
    ctx.fillStyle = "#0c0a08";
    ctx.beginPath();
    ctx.arc(1.2, 0, Math.min(h * 0.45, 1.7), 0, 7);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fillRect(2.2, -1.6, 0.9, 0.9);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(-E.w, -h * 1.3, E.w * 2, h * (0.5 + lid * 0.5));
    ctx.restore();
    ctx.strokeStyle = shade(skinD, -0.45);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-E.w / 2, 0);
    ctx.bezierCurveTo(-E.w / 4, -h * (1.1 - lid * 0.5), E.w / 4, -h * (1.1 - lid * 0.5), E.w / 2, 0.4);
    ctx.stroke();
    ctx.strokeStyle = skinD;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(-E.w / 2 + 1, -h * 1.15 - 1);
    ctx.quadraticCurveTo(0, -h * 1.7 - 1, E.w / 2 - 1, -h * 1.1 - 1);
    ctx.stroke();
    ctx.restore();
  }

  // brows
  const bb = Math.floor(P.brows / 4), bv = P.brows % 4;
  const BR = [
    { t: 1.6, a: 0.5, l: 15, an: 0 }, { t: 1.6, a: 2.2, l: 15, an: 0.05 }, { t: 3.0, a: 1, l: 16, an: 0 }, { t: 0.9, a: 1.3, l: 14, an: 0 },
    { t: 3.2, a: 0.8, l: 15, an: 0.08 }, { t: 2.0, a: 1, l: 15, an: -0.2 }, { t: 1.8, a: 1.6, l: 13, an: 0.1 }, { t: 1.8, a: 0, l: 15, an: 0 },
  ][bb];
  const bt = BR.t * [1, 1.4, 0.65, 1][bv], by = eyeY - 10 - (bv === 3 ? 2 : 0) - ex.raise * 2;
  ctx.strokeStyle = shade(hairC, -0.1);
  ctx.lineWidth = bt;
  for (const side of [-1, 1]) {
    const x0 = cx + side * (eyeDx - BR.l / 2), x1 = cx + side * (eyeDx + BR.l / 2);
    const inner = by + 1.5 + ex.tilt * 2.5, outer = by + 1.5 - ex.tilt * 2.5 + BR.an * 10;
    ctx.beginPath();
    ctx.moveTo(x0, inner);
    ctx.quadraticCurveTo((x0 + x1) / 2, Math.min(inner, outer) - BR.a, x1, outer);
    ctx.stroke();
  }

  // nose
  const nb = Math.floor(P.nose / 4), nv = P.nose % 4;
  const N = [
    { w: 7, l: 24, tip: 0 }, { w: 6.5, l: 27, tip: 1 }, { w: 9, l: 20, tip: 0 }, { w: 11, l: 22, tip: 0 },
    { w: 7, l: 20, tip: -2 }, { w: 7, l: 30, tip: 1 }, { w: 6, l: 17, tip: -1 }, { w: 7.5, l: 24, tip: 0 },
  ][nb];
  const nw = N.w * [1, 0.82, 1.22, 1][nv], nl = N.l + (nv === 3 ? 4 : 0);
  const ny = eyeY + 4 + nl * 0.7;
  ctx.strokeStyle = shade(skinD, -0.1);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - 2.2, eyeY + 1);
  ctx.quadraticCurveTo(cx - 3.2 - (nb === 7 ? 1.5 : 0), eyeY + nl * 0.5, cx - nw / 2 - 1, ny - 3);
  ctx.stroke();
  ctx.fillStyle = "rgba(0,0,0,0.15)";
  ctx.beginPath();
  ctx.moveTo(cx + 1, eyeY + 2);
  ctx.quadraticCurveTo(cx + 5, eyeY + nl * 0.5, cx + nw / 2 + 1, ny - 2);
  ctx.lineTo(cx, ny + 1);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = shade(skinD, -0.35);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - nw / 2 - 0.5, ny + N.tip * 0.3);
  ctx.quadraticCurveTo(cx - nw / 4, ny + 2.2 - N.tip, cx, ny + 1.2);
  ctx.quadraticCurveTo(cx + nw / 4, ny + 2.2 - N.tip, cx + nw / 2 + 0.5, ny + N.tip * 0.3);
  ctx.stroke();

  // mouth
  const mb = Math.floor(P.mouth / 4), mv = P.mouth % 4;
  const M = [
    { w: 20, up: 1.0, lo: 1.4 }, { w: 20, up: 2.2, lo: 3.4 }, { w: 25, up: 1.4, lo: 2 }, { w: 15, up: 1.4, lo: 2 },
    { w: 20, up: 1.5, lo: 1.5 }, { w: 20, up: 2.8, lo: 2 }, { w: 20, up: 1.4, lo: 3.6 }, { w: 14, up: 1.1, lo: 1.5 },
  ][mb];
  const mcurve = [0, 2.2, -2.4, 0][mv] + ex.mouth;
  const my = ny + 12;
  const mx = M.w / 2;
  ctx.fillStyle = mix("#a0504a", skin, 0.45);
  ctx.beginPath();
  ctx.moveTo(cx - mx, my - (mv === 3 ? 0 : mcurve * 0.4));
  ctx.quadraticCurveTo(cx - mx / 2, my - M.up - 1, cx, my - M.up * 0.6);
  ctx.quadraticCurveTo(cx + mx / 2, my - M.up - 1, cx + mx, my - mcurve * 0.4 - (mv === 3 ? 2 : 0));
  ctx.quadraticCurveTo(cx + mx / 2, my + M.lo + 1, cx, my + M.lo + mcurve * 0.3);
  ctx.quadraticCurveTo(cx - mx / 2, my + M.lo + 1, cx - mx, my - mcurve * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = shade(skinD, -0.55);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - mx, my - mcurve * 0.4);
  ctx.quadraticCurveTo(cx, my + 0.8 + mcurve * 0.2, cx + mx, my - mcurve * 0.4 - (mv === 3 ? 2 : 0));
  ctx.stroke();

  // facial hair
  drawFacialHair(ctx, Math.floor(P.facialhair / 5), P.facialhair % 5, hairC, hairD, cx, ny, my, face, faceBot);

  // front hair
  drawHairFront(ctx, hairKind, hairVar, hairC, hairD, face, faceTop, cx, ageT);

  // headwear
  drawHeadwear(ctx, Math.floor(P.headwear / 5), HEAD_COLORS[P.headwear % 5], faceTop, face, cx, MEDAL_COLORS[0]);

  // accessories
  drawAccessory(ctx, Math.floor(P.acc / 4), P.acc % 4, cx, eyeY, eyeDx, my);

  // style filter and grade
  filterStack(ctx, canvas, scale, spec.filter, P.grade);
}

function expression(base: number, v: number) {
  const k = [0.5, 1, 0.3][v] ?? 0.5;
  const E = [
    { tilt: 0.6, raise: 0, squint: 0.3, mouth: -0.8 }, // stern
    { tilt: 0, raise: 0.8, squint: 0, mouth: 0.6 }, // proud
    { tilt: -0.5, raise: -0.5, squint: 0.4, mouth: -0.6 }, // tired
    { tilt: 1, raise: -0.5, squint: 0.5, mouth: -1.4 }, // angry
    { tilt: -0.3, raise: 0.4, squint: 0, mouth: 1.8 }, // kindly
    { tilt: 0.4, raise: 0.2, squint: 0.5, mouth: 0.4 }, // shrewd
    { tilt: 0, raise: 0, squint: 0, mouth: 0 }, // calm
    { tilt: -0.9, raise: 0.8, squint: 0, mouth: -0.8 }, // worried
    { tilt: -0.2, raise: 0.5, squint: 0.4, mouth: 2.2 }, // amused
    { tilt: 0.7, raise: 0, squint: 0.2, mouth: -0.4 }, // determined
  ][base % 10];
  return { tilt: E.tilt * k, raise: E.raise * k, squint: E.squint * k, mouth: E.mouth * k * 1.4 };
}

function drawBackground(ctx: Ctx, idx: number) {
  const kind = Math.floor(idx / 4), tone = BACK_TONES[idx % 4];
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, tone[0]);
  g.addColorStop(1, tone[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = shade(tone[0], 0.4);
  ctx.fillStyle = shade(tone[0], 0.3);
  switch (kind) {
    case 2:
      for (let i = 0; i < 4; i++) { ctx.fillStyle = i % 2 ? shade(tone[0], -0.3) : shade(tone[0], 0.3); ctx.fillRect(i * 39, 0, 39, H); }
      break;
    case 3:
      for (let y = 120; y < H; y += 12) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y + 8); ctx.stroke(); }
      break;
    case 4:
      for (let x = 0; x < W; x += 26) for (let y = 10; y < H; y += 36) { ctx.fillStyle = shade(tone[1], 0.15 + ((x + y) % 5) * 0.05); ctx.fillRect(x + 3, y, 20, 30); }
      break;
    case 5:
      for (const x of [8, 112]) { ctx.fillStyle = shade(tone[0], -0.2); ctx.fillRect(x, 0, 36, 150); ctx.fillStyle = shade(tone[0], 0.4); ctx.fillRect(x + 14, 10, 8, 120); }
      break;
    case 6:
      for (let i = 0; i < 6; i++) { ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.beginPath(); ctx.ellipse(20 + i * 26, 40 + (i % 3) * 22, 26, 9, 0, 0, 7); ctx.fill(); }
      break;
    case 7:
      for (let x = 0; x < W; x += 10) { ctx.fillStyle = x % 20 ? shade(tone[0], -0.25) : shade(tone[0], 0.1); ctx.fillRect(x, 0, 10, H); }
      break;
    case 8:
      for (let y = 0; y < H; y += 10) for (let x = (y / 10) % 2 ? 0 : -10; x < W; x += 20) ctx.strokeRect(x, y, 20, 10);
      break;
    case 9:
      for (const x of [14, 128]) { ctx.fillStyle = shade(tone[0], 0.25); ctx.fillRect(x, 0, 14, H); ctx.fillStyle = shade(tone[0], -0.2); ctx.fillRect(x + 10, 0, 4, H); }
      break;
  }
  ctx.restore();
}

function drawBody(ctx: Ctx, kind: number, col: string, accent: string, collar: number, skin: string, skinD: string, neckW: number, shW: number, chinY: number, medals: number, ageT: number) {
  const cx = 78;
  const top = chinY - 8;
  // neck
  ctx.fillStyle = skin;
  ctx.fillRect(cx - neckW, top, neckW * 2, 40);
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.fillRect(cx - neckW, top, neckW * 2, 12 + ageT * 3);
  // torso
  const dark = shade(col, -0.35), light = shade(col, 0.15);
  const sy = chinY + 22;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(cx - neckW - 2, sy - 6);
  ctx.bezierCurveTo(cx - shW * 0.55, sy - 4, cx - shW, sy + 4, cx - shW - 6, H);
  ctx.lineTo(cx + shW + 6, H);
  ctx.bezierCurveTo(cx + shW, sy + 4, cx + shW * 0.55, sy - 4, cx + neckW + 2, sy - 6);
  ctx.closePath();
  ctx.fill();
  const tg = ctx.createLinearGradient(cx - shW, 0, cx + shW, 0);
  tg.addColorStop(0, "rgba(0,0,0,0.35)");
  tg.addColorStop(0.5, "rgba(255,255,255,0.05)");
  tg.addColorStop(1, "rgba(0,0,0,0.4)");
  ctx.fillStyle = tg;
  ctx.fill();
  // clothing details by kind
  ctx.strokeStyle = dark;
  ctx.lineWidth = 1.1;
  const buttons = (y0: number, n: number, gap: number, c = "#c9a24a") => {
    ctx.fillStyle = c;
    for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(cx, y0 + i * gap, 1.3, 0, 7); ctx.fill(); }
  };
  switch (kind) {
    case 0: ctx.beginPath(); ctx.moveTo(cx, sy - 4); ctx.lineTo(cx, H); ctx.stroke(); buttons(sy + 12, 4, 14); pocket(ctx, cx - 34, sy + 22, dark); pocket(ctx, cx + 20, sy + 22, dark); break;
    case 1: ctx.beginPath(); ctx.moveTo(cx - 6, sy - 4); ctx.lineTo(cx + 6, H); ctx.moveTo(cx + 6, sy - 4); ctx.lineTo(cx - 6, H); ctx.stroke(); buttons(sy + 10, 3, 14); buttons(sy + 12, 3, 14); break;
    case 2: ctx.fillStyle = light; ctx.fillRect(cx - shW - 6, sy + 2, 16, 8); ctx.fillRect(cx + shW - 10, sy + 2, 16, 8); ctx.beginPath(); ctx.moveTo(cx, sy - 4); ctx.lineTo(cx, H); ctx.stroke(); buttons(sy + 10, 5, 12); break;
    case 3: ctx.fillStyle = "#ece8e0"; ctx.beginPath(); ctx.moveTo(cx - neckW, sy - 6); ctx.lineTo(cx, sy + 26); ctx.lineTo(cx + neckW, sy - 6); ctx.closePath(); ctx.fill(); ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(cx - neckW - 4, sy - 6); ctx.lineTo(cx - 2, sy + 30); ctx.lineTo(cx - neckW + 6, sy + 2); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(cx + neckW + 4, sy - 6); ctx.lineTo(cx + 2, sy + 30); ctx.lineTo(cx + neckW - 6, sy + 2); ctx.closePath(); ctx.fill(); break;
    case 4: ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx - neckW - 6, sy - 6); ctx.quadraticCurveTo(cx, sy + 40, cx + neckW + 6, sy - 6); ctx.stroke(); break;
    case 5: ctx.beginPath(); ctx.moveTo(cx - 3, sy); ctx.lineTo(cx - 3, H); ctx.stroke(); buttons(sy + 14, 3, 16, "#8a7a5a"); break;
    case 6: ctx.fillStyle = "#e8e6e0"; ctx.beginPath(); ctx.moveTo(cx - neckW, sy - 6); ctx.lineTo(cx, sy + 18); ctx.lineTo(cx + neckW, sy - 6); ctx.closePath(); ctx.fill(); buttons(sy + 12, 4, 13); ctx.strokeStyle = "#c9a24a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - shW + 4, sy + 6); ctx.lineTo(cx - shW + 16, sy + 22); ctx.stroke(); break;
    case 7: ctx.beginPath(); ctx.moveTo(cx, sy - 4); ctx.lineTo(cx, H); ctx.stroke(); pocket(ctx, cx - 36, sy + 24, dark); pocket(ctx, cx + 22, sy + 24, dark); buttons(sy + 12, 4, 14, "#a8a8a8"); break;
    case 8: ctx.fillStyle = dark; ctx.fillRect(cx - neckW - 3, sy - 14, neckW * 2 + 6, 12); ctx.strokeStyle = "#c9a24a"; ctx.beginPath(); ctx.moveTo(cx - neckW - 3, sy - 2); ctx.lineTo(cx + neckW + 3, sy - 2); ctx.stroke(); buttons(sy + 6, 4, 14); break;
    case 9: ctx.fillStyle = shade(col, 0.1); ctx.fillRect(cx - neckW - 3, sy - 16, neckW * 2 + 6, 14); break;
  }
  // collar and tie
  const ac = accent;
  switch (collar) {
    case 1: ctx.fillStyle = dark; ctx.fillRect(cx - neckW - 4, sy - 12, neckW * 2 + 8, 9); ctx.fillStyle = ac; ctx.fillRect(cx - neckW - 4, sy - 5, neckW * 2 + 8, 1.5); break;
    case 2: ctx.fillStyle = "#e8e4da"; ctx.beginPath(); ctx.moveTo(cx - neckW - 2, sy - 8); ctx.lineTo(cx, sy + 4); ctx.lineTo(cx + neckW + 2, sy - 8); ctx.closePath(); ctx.fill(); ctx.fillStyle = ac; ctx.beginPath(); ctx.moveTo(cx - 3, sy); ctx.lineTo(cx + 3, sy); ctx.lineTo(cx + 5, sy + 34); ctx.lineTo(cx, sy + 40); ctx.lineTo(cx - 5, sy + 34); ctx.closePath(); ctx.fill(); break;
    case 3: ctx.fillStyle = ac; ctx.beginPath(); ctx.moveTo(cx, sy + 1); ctx.lineTo(cx - 10, sy - 4); ctx.lineTo(cx - 10, sy + 7); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(cx, sy + 1); ctx.lineTo(cx + 10, sy - 4); ctx.lineTo(cx + 10, sy + 7); ctx.closePath(); ctx.fill(); break;
    case 4: ctx.fillStyle = ac; ctx.beginPath(); ctx.ellipse(cx, sy - 4, neckW + 6, 6, 0, 0, 7); ctx.fill(); ctx.fillRect(cx - 4, sy, 8, 26); break;
    case 5: ctx.fillStyle = ac; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + s * (neckW + 4), sy - 6); ctx.lineTo(cx + s * (neckW + 18), sy - 2); ctx.lineTo(cx + s * (neckW + 6), sy + 8); ctx.closePath(); ctx.fill(); } break;
  }
  // medals
  const mk = Math.floor(medals / 5), mc = MEDAL_COLORS[medals % 5];
  const rib = ["#b03030", "#2f5fa8", "#2a2a2a", "#e0e0e0"];
  ctx.save();
  switch (mk) {
    case 1: medal(ctx, cx - 30, sy + 28, 6, mc, "#222"); break;
    case 2: for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) medal(ctx, cx - 40 + i * 12, sy + 26 + r * 12, 4.2, mc, rib[(i + r) % 4]); break;
    case 3: for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) medal(ctx, cx - 50 + i * 11 - r * 2, sy + 22 + r * 11, 3.6, medals % 5 === 4 ? MEDAL_COLORS[(i + r) % 4] : mc, rib[(i + r) % 4]); break;
    case 4: ctx.strokeStyle = medals % 5 === 3 ? "#b03030" : "#2f5fa8"; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(cx - shW + 6, sy + 2); ctx.lineTo(cx + 30, H - 2); ctx.stroke(); medal(ctx, cx + 24, sy + 70, 5, mc, "#222"); break;
    case 5: for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) { ctx.fillStyle = rib[(i + r) % 4]; ctx.fillRect(cx - 50 + i * 7, sy + 24 + r * 4, 6.4, 3.2); } break;
    case 6: star(ctx, cx - 34, sy + 30, 8, mc); star(ctx, cx + 28, sy + 36, 6, mc); medal(ctx, cx - 18, sy + 44, 4, mc, "#a02020"); break;
    case 7: ctx.strokeStyle = "#a02020"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - neckW - 2, sy - 6); ctx.lineTo(cx - 3, sy + 20); ctx.moveTo(cx + neckW + 2, sy - 6); ctx.lineTo(cx + 3, sy + 20); ctx.stroke(); medal(ctx, cx, sy + 24, 5.5, mc, "#222"); break;
  }
  ctx.restore();
  void ageT;
  void skinD;
}
function pocket(ctx: Ctx, x: number, y: number, c: string) {
  ctx.strokeStyle = c;
  ctx.strokeRect(x, y, 16, 14);
}
function medal(ctx: Ctx, x: number, y: number, r: number, c: string, ribbon: string) {
  ctx.fillStyle = ribbon;
  ctx.fillRect(x - r * 0.45, y - r * 1.8, r * 0.9, r * 1.2);
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill();
  ctx.strokeStyle = shade(c, -0.4);
  ctx.lineWidth = 0.6;
  ctx.stroke();
  ctx.fillStyle = shade(c, 0.35);
  ctx.beginPath();
  ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.35, 0, 7);
  ctx.fill();
}
function star(ctx: Ctx, x: number, y: number, r: number, c: string) {
  ctx.fillStyle = c;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = shade(c, -0.4);
  ctx.lineWidth = 0.5;
  ctx.stroke();
}

function drawMarks(ctx: Ctx, idx: number, ageT: number, dark: string, eyeY: number, eyeDx: number, cx: number, faceTop: number, face: { wc: number; len: number }) {
  const kind = Math.floor(idx / 4), side = idx % 4; // 0 left,1 right,2 both,3 faint
  const sides = side === 0 ? [-1] : side === 1 ? [1] : [-1, 1];
  const faint = side === 3 ? 0.5 : 1;
  ctx.save();
  ctx.strokeStyle = dark;
  ctx.fillStyle = dark;
  ctx.lineWidth = 0.6;
  // age lines always follow age
  ctx.globalAlpha = Math.max(0, ageT - 0.15) * 0.9;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(cx - 20, faceTop + 14 + i * 4); ctx.quadraticCurveTo(cx, faceTop + 12 + i * 4, cx + 20, faceTop + 14 + i * 4); ctx.stroke(); }
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + s * 12, eyeY + 16); ctx.quadraticCurveTo(cx + s * 20, eyeY + 28, cx + s * 14, eyeY + 40); ctx.stroke(); }
  ctx.globalAlpha = faint;
  for (const s of sides) {
    const x = cx + s * eyeDx;
    switch (kind) {
      case 0: for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(x + s * 8, eyeY + i * 3); ctx.lineTo(x + s * 15, eyeY + i * 5); ctx.stroke(); } break;
      case 1: for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x - 10, faceTop + 16 + i * 3.5); ctx.quadraticCurveTo(x, faceTop + 14 + i * 3.5, x + 10, faceTop + 16 + i * 3.5); ctx.stroke(); } break;
      case 2: ctx.beginPath(); ctx.moveTo(cx + s * face.wc * 0.7, eyeY + 44); ctx.quadraticCurveTo(cx + s * 22, eyeY + 56, cx + s * 12, eyeY + 62); ctx.stroke(); break;
      case 3: ctx.lineWidth = 1.2; ctx.strokeStyle = "#c97a7a"; ctx.beginPath(); ctx.moveTo(x - 6, eyeY - 12); ctx.lineTo(x + 8, eyeY + 20); ctx.stroke(); ctx.strokeStyle = "#e8c0c0"; ctx.lineWidth = 0.4; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x - 3 + i * 3, eyeY - 4 + i * 8 - 2); ctx.lineTo(x - 1 + i * 3, eyeY - 4 + i * 8 + 2); ctx.stroke(); } break;
      case 4: ctx.fillStyle = "rgba(120,60,40,0.5)"; ctx.beginPath(); ctx.ellipse(x + s * 5, eyeY + 18, 5, 4, 0.4, 0, 7); ctx.fill(); break;
      case 5: ctx.fillStyle = "rgba(120,70,40,0.55)"; for (let i = 0; i < 14; i++) { ctx.beginPath(); ctx.arc(x + ((i * 7) % 15) - 6, eyeY + 8 + ((i * 5) % 9), 0.55, 0, 7); ctx.fill(); } break;
      case 6: ctx.fillStyle = "rgba(60,30,20,0.8)"; ctx.beginPath(); ctx.arc(x + s * 6, eyeY + 28, 1.1, 0, 7); ctx.fill(); break;
      case 7: ctx.globalAlpha = 0.35 * faint; ctx.fillStyle = "#3a2a4a"; ctx.beginPath(); ctx.ellipse(x, eyeY + 6, 9, 3, 0, 0, 7); ctx.fill(); break;
      case 8: ctx.beginPath(); ctx.moveTo(cx + s * 11, eyeY + 22); ctx.quadraticCurveTo(cx + s * 20, eyeY + 34, cx + s * 13, eyeY + 44); ctx.stroke(); break;
      case 9: ctx.lineWidth = 1.1; ctx.strokeStyle = "#b86a6a"; ctx.beginPath(); ctx.moveTo(x - 4, eyeY - 16); ctx.lineTo(x + 5, eyeY - 8); ctx.stroke(); break;
    }
  }
  ctx.restore();
}

function drawHairBack(ctx: Ctx, kind: number, v: number, c: string, d: string, face: { wc: number; wt: number; len: number }, top: number) {
  const cx = 78;
  const longK = kind === 4 || kind === 5 || kind === 8;
  const len = [0, 0.5, 1, 1.15, 0.7, 0.9][v] ?? 0;
  if (!longK && kind !== 7) return;
  const w = face.wc + 8 + (kind === 7 ? 6 : 0);
  const down = kind === 8 ? 8 : kind === 7 ? 6 : 40 + len * 32;
  ctx.fillStyle = d;
  ctx.beginPath();
  ctx.moveTo(cx - w, top + 14);
  ctx.bezierCurveTo(cx - w - 8, top + 40, cx - w - 4, top + 40 + down, cx - w + 6, top + 50 + down);
  ctx.lineTo(cx + w - 6, top + 50 + down);
  ctx.bezierCurveTo(cx + w + 4, top + 40 + down, cx + w + 8, top + 40, cx + w, top + 14);
  ctx.closePath();
  ctx.fill();
  void c;
}

function drawHairFront(ctx: Ctx, kind: number, v: number, c: string, d: string, face: { wc: number; wt: number; len: number }, top: number, cx: number, ageT: number) {
  const vol = [0, 2, 5, 8, -1, 0][v] ?? 0;
  const high = v === 5 ? 6 : 0;
  const longV = [0, 4, 9, 6, 2, 3][v] ?? 0;
  const hl = top + 20 + high + (kind === 9 ? 10 : 0) + ageT * 4;
  const w = face.wt + 3;
  const grad = ctx.createLinearGradient(0, top - 12, 0, hl + 30);
  grad.addColorStop(0, shade(c, 0.12));
  grad.addColorStop(1, shade(c, -0.25));
  ctx.fillStyle = grad;
  ctx.strokeStyle = d;
  ctx.lineWidth = 0.6;
  const cap = (sideDown: number, lift: number, part = 0) => {
    ctx.beginPath();
    ctx.moveTo(cx - w - 1, top + sideDown);
    ctx.bezierCurveTo(cx - w - 3 - vol, top - 6 - lift, cx - 22, top - 15 - lift - vol, cx + part, top - 14 - lift - vol);
    ctx.bezierCurveTo(cx + 24, top - 15 - lift - vol, cx + w + 3 + vol, top - 6 - lift, cx + w + 1, top + sideDown);
    ctx.lineTo(cx + w - 4, hl - 2);
    ctx.quadraticCurveTo(cx + 22, hl - 12 - (part ? 4 : 0), cx + part, hl - 10);
    ctx.quadraticCurveTo(cx - 22, hl - 6, cx - w + 4, hl + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };
  switch (kind) {
    case 0: cap(22, 1, 0); hairLines(ctx, d, cx, top - 10, 5); break;
    case 1: cap(24, 0, -10); ctx.strokeStyle = shade(c, -0.5); ctx.beginPath(); ctx.moveTo(cx - 10, hl - 8); ctx.lineTo(cx - 8, top - 12); ctx.stroke(); break;
    case 2: cap(16, -2, 0); break;
    case 3: // bald with fringe
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + s * (w + 1), top + 30); ctx.bezierCurveTo(cx + s * (w + 4), top + 6, cx + s * (w - 6), top - 2, cx + s * (w - 10), top + 8); ctx.lineTo(cx + s * (w - 6), top + 34); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(cx - w, top + 28); ctx.bezierCurveTo(cx - w - 2, top + 38, cx - w + 6, top + 44, cx - w + 8, top + 40); ctx.fill(); break;
    case 4: cap(40 + longV, 0, 4); break;
    case 5: cap(36 + longV, 1, 0); ctx.strokeStyle = d; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(cx - w + 2 + i * 3, hl + 4 + i * 3); ctx.bezierCurveTo(cx - w - 2, hl + 20, cx - w + 4, hl + 34, cx - w - 1, hl + 44); ctx.stroke(); } break;
    case 6: cap(20, 8, 0); ctx.beginPath(); ctx.ellipse(cx + 2, top - 18 - vol, w * 0.62, 9, 0, 0, 7); ctx.fill(); ctx.stroke(); break;
    case 7: cap(26, 3, 0); for (let i = 0; i < 14; i++) { ctx.beginPath(); ctx.arc(cx - w + 4 + i * ((w * 2 - 8) / 13), top - 6 - (i % 2) * 4 + Math.abs(i - 6.5) * 0.9, 5, 0, 7); ctx.fill(); } break;
    case 8: cap(28, 1, 0); ctx.beginPath(); ctx.ellipse(cx, top - 16 - vol, 9, 7, 0, 0, 7); ctx.fill(); break;
    case 9: // receding: side tufts and thin top
      ctx.globalAlpha = 0.9;
      cap(26, -2, 0);
      ctx.globalAlpha = 1;
      break;
  }
}
function hairLines(ctx: Ctx, d: string, cx: number, y: number, n: number) {
  ctx.strokeStyle = d;
  ctx.lineWidth = 0.5;
  for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.moveTo(cx - 20 + i * 8, y + 6); ctx.quadraticCurveTo(cx - 16 + i * 8, y - 2, cx - 10 + i * 8, y - 6); ctx.stroke(); }
}

function drawFacialHair(ctx: Ctx, mus: number, beard: number, c: string, d: string, cx: number, ny: number, my: number, face: { wj: number; cw: number; wc: number }, faceBot: number) {
  ctx.fillStyle = c;
  ctx.strokeStyle = d;
  ctx.lineWidth = 0.6;
  if (beard === 1) { ctx.fillStyle = "rgba(20,15,10,0.22)"; ctx.beginPath(); ctx.moveTo(cx - face.wj, my - 14); ctx.quadraticCurveTo(cx - face.wj + 2, faceBot, cx, faceBot + 1); ctx.quadraticCurveTo(cx + face.wj - 2, faceBot, cx + face.wj, my - 14); ctx.quadraticCurveTo(cx, my + 6, cx - face.wj, my - 14); ctx.fill(); }
  if (beard === 2) { ctx.beginPath(); ctx.moveTo(cx - 9, my + 6); ctx.quadraticCurveTo(cx, my + 4, cx + 9, my + 6); ctx.lineTo(cx + 6, faceBot + 4); ctx.lineTo(cx - 6, faceBot + 4); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  if (beard === 3) { ctx.beginPath(); ctx.moveTo(cx - face.wj - 2, my - 22); ctx.quadraticCurveTo(cx - face.wj - 4, faceBot + 4, cx, faceBot + 16); ctx.quadraticCurveTo(cx + face.wj + 4, faceBot + 4, cx + face.wj + 2, my - 22); ctx.lineTo(cx + 14, my + 2); ctx.quadraticCurveTo(cx, my + 8, cx - 14, my + 2); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  if (beard === 4) for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + s * (face.wc - 1), my - 28); ctx.quadraticCurveTo(cx + s * (face.wc + 2), my + 6, cx + s * (face.wj - 6), faceBot - 6); ctx.lineTo(cx + s * (face.wj - 14), my - 4); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  const my0 = ny + 7, w = [0, 10, 16, 15, 12, 12, 14, 11][mus];
  if (mus === 0) return;
  ctx.fillStyle = c;
  ctx.beginPath();
  if (mus === 1) { ctx.rect(cx - 5, my0, 10, 6); }
  else if (mus === 4) { ctx.moveTo(cx - w, my0 + 5); ctx.quadraticCurveTo(cx, my0 + 1, cx + w, my0 + 5); ctx.lineTo(cx + w, my0 + 7); ctx.quadraticCurveTo(cx, my0 + 4, cx - w, my0 + 7); }
  else if (mus === 3) { ctx.moveTo(cx - w, my0 + 9); ctx.quadraticCurveTo(cx - 6, my0 - 1, cx, my0 + 1); ctx.quadraticCurveTo(cx + 6, my0 - 1, cx + w, my0 + 9); ctx.quadraticCurveTo(cx, my0 + 8, cx - w, my0 + 9); }
  else if (mus === 2 || mus === 6 || mus === 7) { const up = mus === 6 ? -9 : mus === 2 ? -5 : 2; ctx.moveTo(cx, my0 + 1); ctx.quadraticCurveTo(cx - w * 0.6, my0 - 1, cx - w, my0 + 5 + up * 0.2); ctx.quadraticCurveTo(cx - w * 0.5, my0 + 5, cx, my0 + 6); ctx.quadraticCurveTo(cx + w * 0.5, my0 + 5, cx + w, my0 + 5 + up * 0.2); ctx.quadraticCurveTo(cx + w * 0.6, my0 - 1, cx, my0 + 1); ctx.moveTo(cx - w, my0 + 5); ctx.lineTo(cx - w - 4, my0 + up); ctx.lineTo(cx - w + 2, my0 + 5); ctx.moveTo(cx + w, my0 + 5); ctx.lineTo(cx + w + 4, my0 + up); ctx.lineTo(cx + w - 2, my0 + 5); }
  else { ctx.moveTo(cx, my0); ctx.quadraticCurveTo(cx - w, my0 + 1, cx - w, my0 + 8); ctx.quadraticCurveTo(cx, my0 + 6, cx + w, my0 + 8); ctx.quadraticCurveTo(cx + w, my0 + 1, cx, my0); }
  ctx.fill();
  ctx.stroke();
}

function drawHeadwear(ctx: Ctx, kind: number, col: string, top: number, face: { wt: number }, cx: number, gold: string) {
  if (kind === 0) return;
  const w = face.wt + 6, dark = shade(col, -0.4), light = shade(col, 0.2);
  ctx.fillStyle = col;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 0.8;
  switch (kind) {
    case 1: // peaked cap
      ctx.beginPath(); ctx.moveTo(cx - w, top + 8); ctx.bezierCurveTo(cx - w - 2, top - 22, cx + w + 2, top - 22, cx + w, top + 8); ctx.lineTo(cx + w - 2, top + 14); ctx.lineTo(cx - w + 2, top + 14); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#1a1a1c"; ctx.beginPath(); ctx.moveTo(cx - w, top + 12); ctx.quadraticCurveTo(cx, top + 24, cx + w, top + 12); ctx.lineTo(cx + w, top + 9); ctx.quadraticCurveTo(cx, top + 20, cx - w, top + 9); ctx.closePath(); ctx.fill();
      ctx.fillStyle = dark; ctx.fillRect(cx - w, top + 6, w * 2, 5); ctx.fillStyle = gold; ctx.beginPath(); ctx.arc(cx, top + 8.5, 2.6, 0, 7); ctx.fill(); break;
    case 2: ctx.beginPath(); ctx.moveTo(cx - w + 2, top + 10); ctx.lineTo(cx - w + 6, top - 14); ctx.quadraticCurveTo(cx, top - 24, cx + w - 6, top - 12); ctx.lineTo(cx + w - 2, top + 10); ctx.quadraticCurveTo(cx, top + 4, cx - w + 2, top + 10); ctx.fill(); ctx.stroke(); ctx.fillStyle = gold; ctx.beginPath(); ctx.arc(cx, top - 2, 2, 0, 7); ctx.fill(); break;
    case 3: ctx.beginPath(); ctx.moveTo(cx - w - 3, top + 16); ctx.bezierCurveTo(cx - w - 4, top - 28, cx + w + 4, top - 28, cx + w + 3, top + 16); ctx.quadraticCurveTo(cx, top + 8, cx - w - 3, top + 16); ctx.fill(); ctx.stroke(); ctx.fillStyle = light; ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.ellipse(cx - 10, top - 10, 14, 6, -0.3, 0, 7); ctx.fill(); ctx.globalAlpha = 1; break;
    case 4: ctx.beginPath(); ctx.moveTo(cx - w - 4, top + 12); ctx.bezierCurveTo(cx - w - 8, top - 34, cx + w + 8, top - 34, cx + w + 4, top + 12); ctx.quadraticCurveTo(cx, top + 4, cx - w - 4, top + 12); ctx.fill(); ctx.stroke(); ctx.strokeStyle = light; ctx.lineWidth = 0.5; for (let i = 0; i < 18; i++) { ctx.beginPath(); ctx.moveTo(cx - w + i * 4, top + 2); ctx.lineTo(cx - w + i * 4 + 2, top - 10 - (i % 3) * 3); ctx.stroke(); } break;
    case 5: ctx.beginPath(); ctx.ellipse(cx + 6, top - 4, w + 4, 15, -0.18, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx + 6, top - 18); ctx.lineTo(cx + 6, top - 22); ctx.stroke(); break;
    case 6: ctx.fillStyle = "#c9a24a"; ctx.beginPath(); ctx.moveTo(cx - w + 4, top + 6); ctx.lineTo(cx - w + 2, top - 20); ctx.lineTo(cx - w / 2, top - 8); ctx.lineTo(cx, top - 26); ctx.lineTo(cx + w / 2, top - 8); ctx.lineTo(cx + w - 2, top - 20); ctx.lineTo(cx + w - 4, top + 6); ctx.closePath(); ctx.fill(); ctx.strokeStyle = "#7a5a1a"; ctx.stroke(); ctx.fillStyle = col; for (const x of [-w / 2, 0, w / 2]) { ctx.beginPath(); ctx.arc(cx + x, top, 2.4, 0, 7); ctx.fill(); } break;
    case 7: ctx.beginPath(); ctx.moveTo(cx - w + 6, top + 8); ctx.lineTo(cx - w + 10, top - 22); ctx.lineTo(cx + w - 10, top - 22); ctx.lineTo(cx + w - 6, top + 8); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.strokeStyle = "#e0c060"; ctx.beginPath(); ctx.moveTo(cx, top - 22); ctx.lineTo(cx + 4, top - 8); ctx.stroke(); ctx.fillStyle = "#e0c060"; ctx.fillRect(cx + 2, top - 10, 5, 8); break;
  }
}

function drawAccessory(ctx: Ctx, kind: number, v: number, cx: number, eyeY: number, eyeDx: number, my: number) {
  if (kind === 0) return;
  const lw = [0.9, 1.8, 1.4, 1.2][v], col = [ "#3a3a3a", "#262626", "#101010", "#c9a24a"][v];
  ctx.strokeStyle = col;
  ctx.lineWidth = lw;
  ctx.fillStyle = "rgba(255,255,255,0.1)";
  switch (kind) {
    case 1: for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + s * eyeDx, eyeY, 8.5, 0, 7); ctx.fill(); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(cx - eyeDx + 8.5, eyeY - 1); ctx.quadraticCurveTo(cx, eyeY - 4, cx + eyeDx - 8.5, eyeY - 1); ctx.stroke(); for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + s * (eyeDx + 8.5), eyeY); ctx.lineTo(cx + s * 52, eyeY + 2); ctx.stroke(); } break;
    case 2: for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + s * eyeDx, eyeY + 1, 7, 6, 0, 0, 7); ctx.fill(); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(cx - eyeDx + 7, eyeY); ctx.quadraticCurveTo(cx, eyeY - 5, cx + eyeDx - 7, eyeY); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx + eyeDx + 7, eyeY + 2); ctx.quadraticCurveTo(cx + eyeDx + 14, eyeY + 18, cx + eyeDx + 10, eyeY + 34); ctx.stroke(); break;
    case 3: ctx.beginPath(); ctx.arc(cx + eyeDx, eyeY, 8, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(cx + eyeDx + 6, eyeY + 6); ctx.quadraticCurveTo(cx + eyeDx + 14, eyeY + 30, cx + eyeDx + 6, eyeY + 52); ctx.stroke(); break;
    case 4: ctx.fillStyle = "rgba(30,40,40,0.55)"; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + s * (eyeDx - 11), eyeY - 6); ctx.lineTo(cx + s * (eyeDx + 11), eyeY - 6); ctx.quadraticCurveTo(cx + s * (eyeDx + 10), eyeY + 13, cx + s * eyeDx, eyeY + 12); ctx.quadraticCurveTo(cx + s * (eyeDx - 10), eyeY + 12, cx + s * (eyeDx - 11), eyeY - 6); ctx.fill(); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(cx - 6, eyeY - 4); ctx.lineTo(cx + 6, eyeY - 4); ctx.stroke(); break;
    case 5: ctx.fillStyle = "#0d0d0d"; ctx.beginPath(); ctx.ellipse(cx - eyeDx, eyeY, 8, 7, 0, 0, 7); ctx.fill(); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx - eyeDx - 8, eyeY - 4); ctx.lineTo(cx - 56, eyeY - 18); ctx.moveTo(cx - eyeDx + 8, eyeY - 2); ctx.lineTo(cx + eyeDx + 12, eyeY - 18); ctx.stroke(); break;
    case 6: ctx.fillStyle = "#4a2e1a"; ctx.lineWidth = 2; ctx.strokeStyle = "#4a2e1a"; ctx.beginPath(); ctx.moveTo(cx + 8, my + 1); ctx.lineTo(cx + 24, my + 8); ctx.stroke(); ctx.beginPath(); ctx.ellipse(cx + 26, my + 6, 4, 5, 0.6, 0, 7); ctx.fill(); break;
    case 7: ctx.fillStyle = "#b8864a"; ctx.fillRect(cx + 8, my - 1.5, 16, 3.4); ctx.fillStyle = "#e05020"; ctx.fillRect(cx + 24, my - 1.5, 2.4, 3.4); break;
  }
}

function filterStack(ctx: Ctx, canvas: HTMLCanvasElement, scale: number, filter: PortraitSpec["filter"], grade: number) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const w = canvas.width, h = canvas.height;
  const kind = Math.floor(grade / 5), strength = ((grade % 5) + 1) / 5;
  // smoothing: soften and then re-lay a little of the sharp image
  if (filter !== "realistic") {
    const copy = document.createElement("canvas");
    copy.width = w; copy.height = h;
    copy.getContext("2d")!.drawImage(canvas, 0, 0);
    ctx.save();
    ctx.filter = `blur(${scale * (filter === "poster" ? 1.0 : 0.55)}px)`;
    ctx.globalAlpha = 0.85;
    ctx.drawImage(copy, 0, 0);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.drawImage(copy, 0, 0);
    ctx.restore();
  }
  // colour grade
  const TINTS = ["rgba(190,140,70,A)", "rgba(110,130,160,A)", "rgba(40,30,20,A)", "rgba(230,220,200,A)", "rgba(200,60,40,A)", "rgba(230,180,80,A)"];
  ctx.save();
  ctx.globalCompositeOperation = kind === 2 ? "multiply" : kind === 3 ? "screen" : "soft-light";
  ctx.fillStyle = TINTS[kind].replace("A", String(0.12 + strength * 0.32));
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  // painterly desaturation toward muted tones
  if (filter !== "realistic") {
    ctx.save();
    ctx.globalCompositeOperation = "saturation";
    ctx.fillStyle = `rgba(128,128,128,${filter === "poster" ? 0.1 : 0.28})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  // paper grain
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  let s = 12345;
  const amt = filter === "realistic" ? 4 : filter === "poster" ? 10 : 9;
  for (let i = 0; i < d.length; i += 4) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const n = ((s >>> 24) - 128) / 128 * amt;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
    if (filter === "poster") { d[i] = Math.round(d[i] / 28) * 28; d[i + 1] = Math.round(d[i + 1] / 28) * 28; d[i + 2] = Math.round(d[i + 2] / 28) * 28; }
  }
  ctx.putImageData(img, 0, 0);
  // vignette
  const vg = ctx.createRadialGradient(w / 2, h * 0.45, w * 0.3, w / 2, h * 0.5, h * 0.75);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, `rgba(0,0,0,${0.25 + strength * 0.2})`);
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
}

/** Cut a rendered master (any size, same ratio) down to w x h with a light sharpen so small sizes stay readable. */
export function downsample(master: HTMLCanvasElement, w: number, h: number, sharpen = 0.35): { width: number; height: number; rgba: Uint8ClampedArray } {
  let src = master;
  // crop to the target's shape (the small portrait is narrower than the large one)
  if (Math.abs(src.width / src.height - w / h) > 0.01) {
    const cw = Math.min(src.width, Math.round(src.height * (w / h))), ch = Math.min(src.height, Math.round(src.width / (w / h)));
    const c = document.createElement("canvas");
    c.width = cw; c.height = ch;
    c.getContext("2d")!.drawImage(src, (src.width - cw) / 2, 0, cw, ch, 0, 0, cw, ch);
    src = c;
  }
  // halve until within 2x of the target for a clean result
  while (src.width / 2 >= w * 1.0 && src.height / 2 >= h) {
    const c = document.createElement("canvas");
    c.width = Math.max(w, Math.floor(src.width / 2));
    c.height = Math.max(h, Math.floor(src.height / 2));
    const x = c.getContext("2d")!;
    x.imageSmoothingQuality = "high";
    x.drawImage(src, 0, 0, c.width, c.height);
    src = c;
  }
  const out = document.createElement("canvas");
  out.width = w; out.height = h;
  const ctx = out.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, w, h);
  const im = ctx.getImageData(0, 0, w, h);
  if (sharpen > 0) {
    const s = new Uint8ClampedArray(im.data);
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++)
        for (let c = 0; c < 3; c++) {
          const i = (y * w + x) * 4 + c;
          const blur = (s[i - 4] + s[i + 4] + s[i - w * 4] + s[i + w * 4]) / 4;
          im.data[i] = s[i] + (s[i] - blur) * sharpen * 2;
        }
  }
  return { width: w, height: h, rgba: im.data };
}

export const PORTRAIT_SIZES = { large: { w: 156, h: 210 }, small: { w: 34, h: 51 } };
