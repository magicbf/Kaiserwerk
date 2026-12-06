// A turntable for a model, with an optional game mesh beside it for scale. Drag to turn, wheel to zoom.
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Loaded } from "../lib/model3d";

export interface RefModel { geometry: THREE.BufferGeometry; scale: number }

export function ModelViewer({ model, scale, yaw, reference }: { model: Loaded | null; scale: number; yaw: number; reference: RefModel | null }) {
  const host = useRef<HTMLDivElement>(null);
  const state = useRef<{ scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; controls: OrbitControls; group: THREE.Group; fitted: boolean } | null>(null);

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
    const grid = new THREE.GridHelper(40, 40, 0x56627a, 0x2b3445);
    scene.add(grid);
    const group = new THREE.Group();
    scene.add(group);
    state.current = { scene, camera, renderer, controls, group, fitted: false };
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();
    let raf = 0;
    const loop = () => {
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
      state.current = null;
    };
  }, []);

  useEffect(() => {
    const s = state.current;
    if (!s) return;
    s.group.clear();
    let right = 0;
    const box = new THREE.Box3();
    if (model) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(model.geo.positions, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(model.geo.normals, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(model.geo.uvs, 2));
      g.setIndex(model.geo.indices);
      const mat = new THREE.MeshStandardMaterial({ color: 0xc8ccd4, roughness: 0.7, metalness: 0.1, side: THREE.DoubleSide });
      if (model.image) {
        const tex = new THREE.DataTexture(new Uint8Array(model.image.data.buffer.slice(0)), model.image.width, model.image.height, THREE.RGBAFormat);
        tex.flipY = false;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.needsUpdate = true;
        mat.map = tex;
        mat.color.set(0xffffff);
      }
      const mesh = new THREE.Mesh(g, mat);
      const holder = new THREE.Group();
      holder.add(mesh);
      holder.rotation.y = (yaw * Math.PI) / 180;
      holder.scale.setScalar(scale);
      holder.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(holder);
      holder.position.y -= b.min.y; // stand on the ground
      holder.position.x -= (b.min.x + b.max.x) / 2;
      holder.position.z -= (b.min.z + b.max.z) / 2;
      holder.updateMatrixWorld(true);
      box.union(new THREE.Box3().setFromObject(holder));
      right = box.max.x;
      s.group.add(holder);
    }
    if (reference) {
      const mesh = new THREE.Mesh(reference.geometry, new THREE.MeshStandardMaterial({ color: 0x6f8fb5, roughness: 0.8, transparent: true, opacity: 0.85 }));
      const holder = new THREE.Group();
      holder.add(mesh);
      holder.scale.setScalar(reference.scale);
      holder.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(holder);
      holder.position.y -= b.min.y;
      holder.position.x += right + 1 - b.min.x;
      holder.position.z -= (b.min.z + b.max.z) / 2;
      holder.updateMatrixWorld(true);
      box.union(new THREE.Box3().setFromObject(holder));
      s.group.add(holder);
    }
    if (!box.isEmpty()) {
      const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
      const r = Math.max(size.x, size.y, size.z) || 1;
      s.controls.target.copy(c);
      if (!s.fitted) { s.camera.position.set(c.x + r * 0.9, c.y + r * 0.7, c.z + r * 1.6); s.fitted = true; }
      s.camera.near = r / 200;
      s.camera.far = r * 200;
      s.camera.updateProjectionMatrix();
    }
  }, [model, scale, yaw, reference]);

  return <div ref={host} className="modelview" />;
}
