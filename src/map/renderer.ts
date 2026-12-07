// WebGL2 map renderer. The whole map is one province-ID texture (R16UI, exact pixels from
// provinces.bmp). Colours per province come from a small lookup texture, so switching map
// modes or selecting a state only re-uploads a few KB. Borders are found in the shader by
// comparing neighbouring pixels, so they are exact at every zoom level.

export const LUT_W = 256;

const VS = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
uniform usampler2D uIds;
uniform sampler2D uColor;
uniform sampler2D uInfo;
uniform vec2 uMapSize;
uniform vec2 uOrigin;
uniform float uZoom;
uniform vec2 uCanvas;
uniform int uHover;
uniform int uSelState;
uniform int uSelProv;
uniform int uSelOwner;
uniform int uMode;      // 0 = political-like (country borders strong), 1 = other
uniform vec3 uBg;
uniform vec3 uInk;
uniform vec3 uGold;
out vec4 outColor;

int idAt(vec2 mp) {
  mp.x = mod(mp.x, uMapSize.x);
  ivec2 p = ivec2(clamp(floor(mp), vec2(0.0), uMapSize - 1.0));
  return int(texelFetch(uIds, p, 0).r);
}
ivec2 lut(int id) { return ivec2(id % ${LUT_W}, id / ${LUT_W}); }
// info texel: r,g = state id; b,a = owner index (0 none, 65535 water)
ivec2 infoOf(int id) {
  vec4 t = texelFetch(uInfo, lut(id), 0) * 255.0 + 0.5;
  return ivec2(int(t.r) * 256 + int(t.g), int(t.b) * 256 + int(t.a));
}

void main() {
  vec2 screen = vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y);
  vec2 mp = uOrigin + screen / uZoom;
  if (mp.y < 0.0 || mp.y >= uMapSize.y) { outColor = vec4(uBg, 1.0); return; }

  int id = idAt(mp);
  ivec2 me = infoOf(id);
  vec3 col = texelFetch(uColor, lut(id), 0).rgb;
  bool water = me.y == 65535;

  float d = 1.0 / uZoom;
  vec2 offs[8] = vec2[8](vec2(d, 0.0), vec2(-d, 0.0), vec2(0.0, d), vec2(0.0, -d),
                         vec2(2.0 * d, 0.0), vec2(-2.0 * d, 0.0), vec2(0.0, 2.0 * d), vec2(0.0, -2.0 * d));
  float provEdge = 0.0, stateEdge = 0.0, countryEdge = 0.0, coast = 0.0, selEdge = 0.0;
  for (int i = 0; i < 8; i++) {
    int n = idAt(mp + offs[i]);
    if (n == id) continue;
    ivec2 o = infoOf(n);
    bool nWater = o.y == 65535;
    float near = i < 4 ? 1.0 : 0.0;
    if (near > 0.0) provEdge = 1.0;
    if (water != nWater) coast = max(coast, near);
    else if (!water && o.y != me.y) countryEdge = max(countryEdge, i < 4 ? 1.0 : 0.6);
    else if (!water && o.x != me.x) stateEdge = max(stateEdge, near);
    if (uSelState > 0 && (me.x == uSelState) != (o.x == uSelState)) selEdge = 1.0;
    else if (uSelProv > 0 && (id == uSelProv) != (n == uSelProv)) selEdge = 1.0;
    else if (uSelOwner > 0 && !water && !nWater && (me.y == uSelOwner) != (o.y == uSelOwner)) selEdge = 1.0;
  }

  bool selected = (uSelState > 0 && me.x == uSelState) || id == uSelProv || (uSelOwner > 0 && me.y == uSelOwner && !water);
  if (selected) col = mix(col, uGold, 0.22);
  if (id == uHover) col = mix(col, vec3(1.0), 0.16);

  float provAlpha = water ? 0.04 : clamp((uZoom - 0.9) * 0.25, 0.0, 0.2);
  col = mix(col, uInk, provEdge * provAlpha);
  col = mix(col, uInk, stateEdge * (uMode == 0 ? 0.42 : 0.55));
  col = mix(col, uInk, countryEdge * (uMode == 0 ? 0.9 : 0.7));
  col = mix(col, uInk, coast * 0.7);
  col = mix(col, uGold, selEdge);
  outColor = vec4(col, 1.0);
}`;

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader error");
  return s;
}

const hex = (h: string): [number, number, number] => {
  const n = parseInt(h.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export interface View {
  /** map pixel at the canvas' top-left corner */
  ox: number;
  oy: number;
  /** canvas pixels per map pixel */
  zoom: number;
}

export class MapRenderer {
  readonly gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private colorTex: WebGLTexture;
  private infoTex: WebGLTexture;
  private idTex: WebGLTexture | null = null;
  private lutH: number;
  readonly mapW: number;
  readonly mapH: number;
  view: View = { ox: 0, oy: 0, zoom: 1 };
  hover = 0;
  selState = 0;
  selProv = 0;
  selOwner = 0;
  mode = 0;
  /** called after every draw, for overlays such as labels */
  onDraw: (() => void) | null = null;
  private frame = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    ids: Uint16Array,
    mapW: number,
    mapH: number,
    maxId: number,
  ) {
    const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error("WebGL 2 is not available on this PC.");
    this.gl = gl;
    this.mapW = mapW;
    this.mapH = mapH;
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    if (mapW > max || mapH > max) throw new Error(`Map is ${mapW}×${mapH} but this GPU allows ${max}px textures.`);

    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link error");
    this.prog = prog;
    gl.useProgram(prog);
    for (const n of ["uIds", "uColor", "uInfo", "uMapSize", "uOrigin", "uZoom", "uCanvas", "uHover", "uSelState", "uSelProv", "uSelOwner", "uMode", "uBg", "uInk", "uGold"])
      this.u[n] = gl.getUniformLocation(prog, n);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const idTex = gl.createTexture()!;
    this.idTex = idTex;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, idTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16UI, mapW, mapH, 0, gl.RED_INTEGER, gl.UNSIGNED_SHORT, ids);
    this.nearest();

    this.lutH = Math.ceil((maxId + 1) / LUT_W);
    this.colorTex = this.makeLut(gl.TEXTURE1);
    this.infoTex = this.makeLut(gl.TEXTURE2);

    gl.uniform1i(this.u.uIds, 0);
    gl.uniform1i(this.u.uColor, 1);
    gl.uniform1i(this.u.uInfo, 2);
    gl.uniform2f(this.u.uMapSize, mapW, mapH);
    gl.uniform3fv(this.u.uBg, hex("#0C1729"));
    gl.uniform3fv(this.u.uInk, hex("#0C1729"));
    gl.uniform3fv(this.u.uGold, hex("#C9A24A"));
  }

  get lutSize() {
    return LUT_W * this.lutH;
  }

  private nearest() {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private makeLut(unit: number) {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.activeTexture(unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, LUT_W, this.lutH, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(LUT_W * this.lutH * 4));
    this.nearest();
    return t;
  }

  /** Re-upload a rectangle of the id raster after painting. */
  patchIds(ids: Uint16Array, x0: number, y0: number, w: number, h: number) {
    const gl = this.gl;
    x0 = Math.max(0, x0);
    y0 = Math.max(0, y0);
    w = Math.min(this.mapW - x0, w);
    h = Math.min(this.mapH - y0, h);
    if (w <= 0 || h <= 0) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.idTex);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, this.mapW);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y0);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, w, h, gl.RED_INTEGER, gl.UNSIGNED_SHORT, ids);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    this.requestDraw();
  }

  /** rgba per province id, length lutSize * 4 */
  setColors(data: Uint8Array) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.colorTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, LUT_W, this.lutH, gl.RGBA, gl.UNSIGNED_BYTE, data);
    this.requestDraw();
  }

  setInfo(data: Uint8Array) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.infoTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, LUT_W, this.lutH, gl.RGBA, gl.UNSIGNED_BYTE, data);
    this.requestDraw();
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.requestDraw();
  }

  /** canvas css px -> map px (x wrapped) */
  toMap(cx: number, cy: number): [number, number] {
    const dpr = window.devicePixelRatio || 1;
    const x = this.view.ox + (cx * dpr) / this.view.zoom;
    const y = this.view.oy + (cy * dpr) / this.view.zoom;
    return [((x % this.mapW) + this.mapW) % this.mapW, y];
  }

  zoomAt(cx: number, cy: number, factor: number) {
    const dpr = window.devicePixelRatio || 1;
    const v = this.view;
    const minZoom = this.canvas.height / this.mapH / 1.15;
    const nz = Math.min(24, Math.max(minZoom, v.zoom * factor));
    const mx = v.ox + (cx * dpr) / v.zoom;
    const my = v.oy + (cy * dpr) / v.zoom;
    v.zoom = nz;
    v.ox = mx - (cx * dpr) / nz;
    v.oy = my - (cy * dpr) / nz;
    this.clamp();
    this.requestDraw();
  }

  panBy(dxCss: number, dyCss: number) {
    const dpr = window.devicePixelRatio || 1;
    this.view.ox -= (dxCss * dpr) / this.view.zoom;
    this.view.oy -= (dyCss * dpr) / this.view.zoom;
    this.clamp();
    this.requestDraw();
  }

  /** Centre the view on a map point. */
  centerOn(mx: number, my: number, zoom?: number) {
    if (zoom) this.view.zoom = zoom;
    this.view.ox = mx - this.canvas.width / 2 / this.view.zoom;
    this.view.oy = my - this.canvas.height / 2 / this.view.zoom;
    this.clamp();
    this.requestDraw();
  }

  private clamp() {
    const v = this.view;
    const visH = this.canvas.height / v.zoom;
    const pad = visH * 0.1;
    if (visH + 2 * pad >= this.mapH) v.oy = (this.mapH - visH) / 2;
    else v.oy = Math.min(this.mapH - visH + pad, Math.max(-pad, v.oy));
    v.ox = ((v.ox % this.mapW) + this.mapW) % this.mapW;
  }

  requestDraw() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.draw();
    });
  }

  draw() {
    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.prog);
    gl.uniform2f(this.u.uOrigin, this.view.ox, this.view.oy);
    gl.uniform1f(this.u.uZoom, this.view.zoom);
    gl.uniform2f(this.u.uCanvas, this.canvas.width, this.canvas.height);
    gl.uniform1i(this.u.uHover, this.hover);
    gl.uniform1i(this.u.uSelState, this.selState);
    gl.uniform1i(this.u.uSelProv, this.selProv);
    gl.uniform1i(this.u.uSelOwner, this.selOwner);
    gl.uniform1i(this.u.uMode, this.mode);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.onDraw?.();
  }

  /** map px -> canvas css px, picking the wrapped copy closest to the screen */
  toScreen(mx: number, my: number): [number, number] {
    const dpr = window.devicePixelRatio || 1;
    let dx = mx - this.view.ox;
    if (dx < 0) dx += this.mapW;
    return [(dx * this.view.zoom) / dpr, ((my - this.view.oy) * this.view.zoom) / dpr];
  }

  dispose() {
    // Don't lose the context: React may mount again on the same canvas (StrictMode),
    // and a lost context can't be recovered from getContext().
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    const gl = this.gl;
    gl.deleteTexture(this.colorTex);
    gl.deleteTexture(this.infoTex);
    if (this.idTex) gl.deleteTexture(this.idTex);
    gl.deleteProgram(this.prog);
  }
}
