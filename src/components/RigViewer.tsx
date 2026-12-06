// The rigging view: the model on the donor's skeleton, playing the donor's animation, with weights as colours and a brush.
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { bindWorlds, boneWorlds, localPose, skinMatrices, skinPositions, type Anim, type Skeleton } from "../../shared/rig";
import type { Skin } from "../../shared/rigging";

export interface Brush { on: boolean; radius: number; strength: number }
export interface RigViewerProps {
  positions: number[]; normals: number[]; uvs: number[]; indices: number[]; image: ImageData | null;
  skin: Skin; skeleton: Skeleton; anim: Anim | null; playing: boolean; speed: number;
  showBone: number | null; selectedBone: number | null; showBones: boolean;
  ghost: { positions: number[]; indices: number[] } | null;
  brush: Brush; version: number;
  onPaint: (vertices: number[], strengths: number[]) => void;
}

export function RigViewer(props: RigViewerProps) {
  const host = useRef<HTMLDivElement>(null);
  const P = useRef(props);
  P.current = props;
  const S = useRef<{ scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: OrbitControls; mesh: THREE.Mesh | null; ghost: THREE.Mesh | null; lines: THREE.LineSegments; marker: THREE.Mesh; cursor: THREE.Mesh; fitted: boolean; time: number; posed: Float32Array | null; dirty: boolean } | null>(null);

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 5000);
    camera.position.set(8, 6, 12);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x303844, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(6, 12, 8);
    scene.add(sun);
    scene.add(new THREE.GridHelper(40, 40, 0x56627a, 0x2b3445));
    const lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffd36b, depthTest: false, transparent: true }));
    lines.renderOrder = 10;
    lines.frustumCulled = false;
    scene.add(lines);
    const marker = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), new THREE.MeshBasicMaterial({ color: 0xff4d4d, depthTest: false }));
    marker.renderOrder = 11;
    marker.visible = false;
    scene.add(marker);
    const cursor = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0x66e0ff, transparent: true, opacity: 0.25, depthTest: false }));
    cursor.visible = false;
    cursor.renderOrder = 12;
    scene.add(cursor);
    const st = { scene, camera, controls, mesh: null as THREE.Mesh | null, ghost: null as THREE.Mesh | null, lines, marker, cursor, fitted: false, time: 0, posed: null as Float32Array | null, dirty: true };
    S.current = st;
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h, false);
      renderer.domElement.style.cssText = "width:100%;height:100%;display:block";
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    // brush
    const ray = new THREE.Raycaster();
    let down = false;
    const paintAt = (e: PointerEvent) => {
      const p = P.current;
      if (!p.brush.on || !st.mesh) return;
      const r = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = ray.intersectObject(st.mesh, false)[0];
      if (!hit) { st.cursor.visible = false; return; }
      st.cursor.visible = true;
      st.cursor.position.copy(hit.point);
      st.cursor.scale.setScalar(p.brush.radius);
      if (!down) return;
      const pos = st.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
      const vs: number[] = [], ws: number[] = [];
      for (let i = 0; i < pos.count; i++) {
        const d = Math.hypot(pos.getX(i) - hit.point.x, pos.getY(i) - hit.point.y, pos.getZ(i) - hit.point.z);
        if (d < p.brush.radius) { vs.push(i); ws.push(1 - d / p.brush.radius); }
      }
      if (vs.length) p.onPaint(vs, ws);
    };
    const onDown = (e: PointerEvent) => { if (P.current.brush.on && e.button === 0) { down = true; renderer.domElement.setPointerCapture(e.pointerId); paintAt(e); } };
    const onUp = () => { down = false; };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointermove", paintAt);
    renderer.domElement.addEventListener("pointerup", onUp);

    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const p = P.current;
      const dt = (now - last) / 1000;
      last = now;
      controls.mouseButtons = { LEFT: p.brush.on ? (-1 as THREE.MOUSE) : THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
      if (!p.brush.on) st.cursor.visible = false;
      if (p.playing && p.anim) { st.time += dt * p.speed * p.anim.fps; st.dirty = true; }
      if (st.dirty && st.mesh) {
        const local = p.anim ? localPose(p.anim, st.time) : new Map();
        const world = p.anim ? boneWorlds(p.skeleton, local) : bindWorlds(p.skeleton);
        const attr = st.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
        const out = p.anim ? skinPositions(p.positions, { perVertex: 4, ix: p.skin.ix, w: p.skin.w }, skinMatrices(p.skeleton, local)) : p.positions;
        for (let i = 0; i < out.length; i++) (attr.array as Float32Array)[i] = out[i];
        attr.needsUpdate = true;
        st.mesh.geometry.computeBoundingSphere();
        const seg: number[] = [];
        // bind pose: world = inverse of the inverse bind, which equals the pose with no animation
        p.skeleton.bones.forEach((b) => {
          if (b.parent < 0) return;
          const a = world[b.parent], c = world[b.index];
          if (a && c) seg.push(a[9], a[10], a[11], c[9], c[10], c[11]);
        });
        st.lines.geometry.setAttribute("position", new THREE.Float32BufferAttribute(seg, 3));
        st.lines.visible = p.showBones;
        const sb = p.selectedBone != null ? world[p.selectedBone] : null;
        st.marker.visible = !!sb && p.showBones;
        if (sb) st.marker.position.set(sb[9], sb[10], sb[11]);
        st.dirty = false;
      }
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointermove", paintAt);
      renderer.domElement.removeEventListener("pointerup", onUp);
      el.removeChild(renderer.domElement);
      S.current = null;
    };
  }, []);

  // geometry
  useEffect(() => {
    const st = S.current;
    if (!st) return;
    if (st.mesh) { st.scene.remove(st.mesh); st.mesh.geometry.dispose(); }
    if (!props.positions.length) { st.mesh = null; return; }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(props.positions, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(props.normals, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(props.uvs, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(new Array(props.positions.length).fill(1), 3));
    g.setIndex(props.indices);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0.1, side: THREE.DoubleSide, vertexColors: true });
    if (props.image) {
      const tex = new THREE.DataTexture(new Uint8Array(props.image.data.buffer.slice(0)), props.image.width, props.image.height, THREE.RGBAFormat);
      tex.flipY = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.needsUpdate = true;
      mat.map = tex;
    }
    const mesh = new THREE.Mesh(g, mat);
    mesh.userData.tex = mat.map ?? null;
    mesh.frustumCulled = false;
    st.scene.add(mesh);
    st.mesh = mesh;
    st.dirty = true;
    if (!st.fitted) {
      const b = new THREE.Box3().setFromBufferAttribute(g.getAttribute("position") as THREE.BufferAttribute);
      const c = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3());
      const r = Math.max(size.x, size.y, size.z) || 1;
      st.controls.target.copy(c);
      st.camera.position.set(c.x + r * 1.1, c.y + r * 0.7, c.z + r * 1.8);
      st.camera.near = r / 200;
      st.camera.far = r * 200;
      st.camera.updateProjectionMatrix();
      st.fitted = true;
    }
  }, [props.positions, props.indices, props.normals, props.uvs, props.image]);

  // weights as colours (blue none, red full)
  useEffect(() => {
    const st = S.current;
    if (!st?.mesh) return;
    const col = st.mesh.geometry.getAttribute("color") as THREE.BufferAttribute;
    const n = col.count;
    for (let v = 0; v < n; v++) {
      let w = 1;
      if (props.showBone != null) {
        w = 0;
        for (let k = 0; k < 4; k++) if (props.skin.ix[4 * v + k] === props.showBone) w += props.skin.w[4 * v + k];
      }
      if (props.showBone == null) col.setXYZ(v, 1, 1, 1);
      else {
        // 0 -> dark blue, 0.5 -> green, 1 -> red
        const r = Math.max(0, Math.min(1, w * 2 - 1)), g = w < 0.5 ? w * 2 : 2 - w * 2, b = Math.max(0, 1 - w * 2);
        col.setXYZ(v, 0.15 + 0.85 * r, 0.15 + 0.85 * g, 0.2 + 0.8 * b);
      }
    }
    col.needsUpdate = true;
    const mat = st.mesh.material as THREE.MeshStandardMaterial;
    mat.map = props.showBone == null ? (st.mesh.userData.tex as THREE.Texture | null) : null;
    mat.needsUpdate = true;
  }, [props.skin, props.showBone, props.version, props.positions]);

  // pose again when anything that shapes it changes
  useEffect(() => { if (S.current) S.current.dirty = true; }, [props.skin, props.version, props.anim, props.skeleton, props.showBones, props.selectedBone, props.positions]);
  useEffect(() => { if (S.current) { S.current.time = 0; S.current.dirty = true; } }, [props.anim]);

  // donor ghost
  useEffect(() => {
    const st = S.current;
    if (!st) return;
    if (st.ghost) { st.scene.remove(st.ghost); st.ghost.geometry.dispose(); st.ghost = null; }
    if (!props.ghost) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(props.ghost.positions, 3));
    g.setIndex(props.ghost.indices);
    g.computeVertexNormals();
    st.ghost = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x6f8fb5, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }));
    st.scene.add(st.ghost);
    const b = new THREE.Box3().setFromBufferAttribute(g.getAttribute("position") as THREE.BufferAttribute);
    const c = b.getCenter(new THREE.Vector3()), r = Math.max(...b.getSize(new THREE.Vector3()).toArray()) || 1;
    st.controls.target.copy(c);
    st.camera.position.set(c.x + r * 1.2, c.y + r * 0.6, c.z + r * 2);
    st.camera.near = r / 200;
    st.camera.far = r * 200;
    st.camera.updateProjectionMatrix();
  }, [props.ghost?.positions]);

  return <div ref={host} className="modelview" style={{ cursor: props.brush.on ? "crosshair" : undefined }} />;
}
