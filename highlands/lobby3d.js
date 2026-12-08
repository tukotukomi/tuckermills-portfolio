// The lobby stage: everyone at the table standing on a little Highland knoll, as their
// Farm Hop character, drawn in Farm Hop's style (toon light, soft shadows, ink outlines).
//
//   const stage = createLobbyStage();   // throws without WebGL
//   el.append(stage.el);
//   stage.set([{ key, avatar, name, ready, color, me }, ...]);
//   stage.carousel(ids, index, highland);   // or: the picker, one character at a time
//   stage.carouselTo(index);               // slide to another (one out, the next in)
//
// Each character bobs gently; ready ones do a happy hop now and then. Name tags (with
// the player's piece colour and whether they're ready) float under their feet.

import * as THREE from "three";
import { buildAvatar, disposeAvatar } from "./avatars.js";
import { makePost, MOODS } from "./world.js";
import { avatarById } from "./avatar-list.js";
import { t } from "./lang.js";

const ramp = (() => {
  const tex = new THREE.DataTexture(new Uint8Array([95, 175, 255]), 3, 1, THREE.RedFormat);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
})();
const toon = (o) => new THREE.MeshToonMaterial({ gradientMap: ramp, ...o });

export function createLobbyStage() {
  const el = document.createElement("div");
  el.className = "lobby-stage";
  const canvas = document.createElement("canvas");
  const tags = document.createElement("div");
  tags.className = "stage-tags";
  el.append(canvas, tags);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
  const hemi = new THREE.HemisphereLight(0xfff4ec, 0x7d6fa8, 1.15);
  const sun = new THREE.DirectionalLight(0xfff3dc, 2.9);
  sun.position.set(-2, 10, -3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(hemi, sun);

  // The knoll: turf on an earth bank, a few heather tufts and a standing stone, in the sea.
  const knoll = new THREE.Group();
  const turf = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.5, 0.5, 48), toon({ color: 0x9bd85a }));
  turf.position.y = -0.25;
  turf.receiveShadow = true;
  const bank = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.8, 0.6, 48), toon({ color: 0x8a5a33 }));
  bank.position.y = -0.75;
  const sea = new THREE.Mesh(new THREE.CircleGeometry(30, 48), toon({ color: 0x4fb4dc }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.9;
  knoll.add(turf, bank, sea);
  const heather = toon({ color: 0xa45bb5 }), heather2 = toon({ color: 0xc28ad2 }), rockMat = toon({ color: 0x9a96a8 });
  const tuft = new THREE.SphereGeometry(1, 10, 8);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + (i % 3) * 0.3, r = 2.4 + (i % 4) * 0.22;
    const m = new THREE.Mesh(tuft, i % 2 ? heather : heather2);
    m.scale.set(0.16, 0.1, 0.16);
    m.position.set(Math.cos(a) * r, 0.04, Math.sin(a) * r + 0.6);
    m.castShadow = true;
    knoll.add(m);
  }
  const stone = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.1, 0.18), rockMat);
  stone.position.set(-2.4, 0.5, 1.6);
  stone.rotation.set(0.05, 0.4, -0.06);
  stone.castShadow = true;
  knoll.add(stone);
  scene.add(knoll);

  // The ink outline pass (shared with the island).
  const rtColor = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
  rtColor.texture.colorSpace = THREE.SRGBColorSpace;
  const rtNormal = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }); // smoothed edges, even ink (as in world.js)
  rtNormal.depthTexture = new THREE.DepthTexture(1, 1, THREE.FloatType);
  const normalMat = new THREE.MeshNormalMaterial();
  const post = makePost(rtColor, rtNormal);
  post.uniforms.cnear.value = camera.near;
  post.uniforms.cfar.value = camera.far;
  post.uniforms.fadeNear.value = 30;
  post.uniforms.fadeFar.value = 50;
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post);

  function setMood() {
    const name = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    const m = MOODS[name];
    scene.background = new THREE.Color(m.sky);
    hemi.color.setHex(m.hemiSky);
    hemi.groundColor.setHex(m.hemiGround);
    hemi.intensity = m.hemi;
    sun.color.setHex(m.sun);
    sun.intensity = m.sunI;
    sea.material.color.setHex(m.sea);
    post.uniforms.grade.value.setHex(m.grade);
  }
  setMood();
  addEventListener("highlands-theme", setMood);

  // ----- the people on the knoll -----
  const slots = new Map(); // key -> { model, avatar, tag, x, phase, hopAt }
  let people = [];
  function place() {
    const n = Math.max(1, people.length), gap = n > 3 ? 1.05 : 1.25;
    people.forEach((p, i) => {
      const s = slots.get(p.key);
      s.x = (i - (n - 1) / 2) * gap;
    });
    // Frame them: a wider shot for a fuller table.
    const span = Math.max(1, (n - 1) * gap + 1.4);
    const aspect = camera.aspect || 1;
    const dist = Math.max(4.2, (span / 2) / Math.tan((camera.fov * Math.PI) / 360) / Math.min(1.6, aspect) + 1.8);
    camera.position.set(0, 1.1 + dist * 0.1, -dist);
    camera.lookAt(0, 0.62, 0);
  }
  function set(list) {
    if (mode === "carousel") { dropRing(); mode = "people"; tags.style.display = ""; ringAngle = 0; }
    people = list;
    const keep = new Set(list.map((p) => p.key));
    for (const [key, s] of slots) {
      if (!keep.has(key)) {
        scene.remove(s.model.group);
        disposeAvatar(s.model);
        s.tag.remove();
        slots.delete(key);
      }
    }
    for (const p of list) {
      let s = slots.get(p.key);
      const look = p.avatar + (p.highland ? ":highland" : "");
      if (s && s.look !== look) {
        scene.remove(s.model.group);
        disposeAvatar(s.model);
        s.model = null;
      }
      if (!s) {
        s = { tag: document.createElement("div"), x: 0, phase: Math.random() * 6, hopAt: performance.now() + 1500 + Math.random() * 3000 };
        s.tag.className = "stage-tag";
        tags.append(s.tag);
        slots.set(p.key, s);
      }
      if (!s.model) {
        s.model = buildAvatar(p.avatar, { highland: !!p.highland });
        s.look = look;
        // They cast shadows on the grass but don't shade themselves (no blotches from
        // their own hair across their faces).
        s.model.group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
        scene.add(s.model.group);
      }
      s.tag.classList.toggle("ready", !!p.ready);
      s.tag.classList.toggle("me", !!p.me);
      s.tag.style.setProperty("--pc", p.color || avatarById(p.avatar).major);
      s.tag.replaceChildren(
        Object.assign(document.createElement("span"), { className: "st-dot" }),
        Object.assign(document.createElement("b"), { textContent: p.name }),
        p.ready != null ? Object.assign(document.createElement("small"), { textContent: p.ready ? "✓ " + t("ready.yes") : t("ready.no") }) : "",
      );
    }
    place();
  }

  // ----- the carousel, for choosing a character -----
  // One character on the knoll at a time. Changing slides them along a line: the one
  // shown leaves past one edge as the next comes in from the other (spaced wider than the
  // view, so only one is ever there at rest). Models are built once and kept.
  const SPACING = 3.6;
  let mode = "people", ring = [], ringAngle = 0, ringTarget = 0, ringLook = ""; // angle/target: in characters along the line
  function dropRing() {
    for (const r of ring) { scene.remove(r.model.group); disposeAvatar(r.model); }
    ring = [];
    ringLook = "";
  }
  function carousel(ids, index = 0, highland = false) {
    // Leaving the table's people out of it while the carousel is up.
    for (const [key, sl] of slots) { scene.remove(sl.model.group); disposeAvatar(sl.model); sl.tag.remove(); slots.delete(key); }
    people = [];
    const look = ids.join(",") + (highland ? ":highland" : "");
    if (look !== ringLook) {
      dropRing();
      ringLook = look;
      ring = ids.map((id, i) => {
        const model = buildAvatar(id, { highland: !!highland });
        model.group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
        scene.add(model.group);
        return { id, model, phase: i * 1.7 };
      });
    }
    mode = "carousel";
    tags.style.display = "none";
    ringAngle = ringTarget = index; // opening (or a change of dress): on the chosen one, no slide
    frameRing();
  }
  // How far character i is from the one shown, the short way round (the list wraps).
  const wrap = (d, n) => ((((d + n / 2) % n) + n) % n) - n / 2;
  function carouselTo(index) {
    if (!ring.length) return;
    const n = ring.length, d = wrap(index - ringTarget, n);
    // A jump of several (a tap far along the row) still slides just one step's worth: the
    // new one comes in from the side it lies on, without everyone between whizzing past.
    if (Math.abs(d) > 1) ringAngle = ringTarget + d - Math.sign(d);
    ringTarget += d;
  }
  function frameRing() {
    camera.position.set(0, 1.45, -4.3);
    camera.lookAt(0, 0.62, 0);
  }
  function stepRing(tt) {
    ringAngle += (ringTarget - ringAngle) * 0.16;
    if (Math.abs(ringTarget - ringAngle) < 0.001) ringAngle = ringTarget;
    const n = ring.length;
    ring.forEach((r, i) => {
      const d = wrap(i - ringAngle, n); // 0: the one shown; +1: the next, waiting to the right
      const g = r.model.group;
      g.visible = Math.abs(d) < 1;
      if (!g.visible) return;
      // (the camera looks along +z, so -x is its right: the next one waits on the right)
      g.position.set(-d * SPACING, Math.sin(tt * 2 + r.phase) * 0.02 + 0.02, 0);
      g.rotation.y = Math.abs(d) < 0.02 ? Math.sin(tt * 0.7 + r.phase) * 0.18 : -d * 0.5; // turned a little as they go; looking about when settled
      g.scale.setScalar(1);
      for (const tail of r.model.tails || []) {
        const ax = tail.userData.axis || "z";
        tail.rotation[ax] = Math.sin(tt * 3 + r.phase) * 0.12 * (tail.userData.side || 1);
      }
    });
  }

  // ----- drawing -----
  let w = 0, h = 0;
  function resize() {
    const r = el.getBoundingClientRect();
    const nw = Math.max(1, Math.round(r.width)), nh = Math.max(1, Math.round(r.height));
    if (nw === w && nh === h) return;
    w = nw;
    h = nh;
    renderer.setSize(w, h, false);
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    rtColor.setSize(size.x, size.y);
    rtNormal.setSize(size.x, size.y);
    const px = Math.max(1, renderer.getPixelRatio());
    post.uniforms.texel.value.set(px / size.x, px / size.y);
    post.uniforms.texelN.value.set(px / size.x, px / size.y);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (mode === "carousel") frameRing(); else place();
  }
  const v = new THREE.Vector3();
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || !el.isConnected) return; // off screen (in a game, or the tab hidden): rest
    resize();
    const tt = now / 1000;
    if (mode === "carousel") stepRing(tt);
    for (const p of people) {
      const s = slots.get(p.key);
      if (!s || !s.model) continue;
      const g = s.model.group;
      // A happy hop now and then when ready; otherwise a gentle bob.
      let y = Math.sin(tt * 2 + s.phase) * 0.02 + 0.02;
      if (p.ready) {
        const k = (now - s.hopAt) / 450;
        if (k > 0 && k < 1) y += Math.sin(k * Math.PI) * 0.35;
        if (k >= 1) s.hopAt = now + 2200 + Math.random() * 2600;
      }
      g.position.set(s.x, y, 0);
      g.rotation.y = Math.sin(tt * 0.7 + s.phase) * 0.18; // look about a little
      for (const tail of s.model.tails || []) {
        const ax = tail.userData.axis || "z";
        tail.rotation[ax] = Math.sin(tt * 3 + s.phase) * 0.12 * (tail.userData.side || 1);
      }
      // Name tag under the feet.
      v.set(s.x, -0.05, 0).project(camera);
      s.tag.style.maxWidth = Math.max(64, w / Math.max(1, people.length) - 6) + "px"; // never wider than its share
      s.tag.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, 0)`;
    }
    renderer.setRenderTarget(rtColor);
    renderer.render(scene, camera);
    renderer.setRenderTarget(rtNormal);
    const bg = scene.background;
    scene.overrideMaterial = normalMat;
    scene.background = null;
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    scene.background = bg;
    renderer.setRenderTarget(null);
    renderer.render(postQuad, postCam);
  }
  requestAnimationFrame(frame);

  return { el, set, carousel, carouselTo };
}
