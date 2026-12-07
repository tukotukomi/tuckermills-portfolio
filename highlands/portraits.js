// Little head-and-shoulders portraits of the Farm Hop characters, for the player bar.
//
//   portrait(avatarId, highland) -> a data: URL, or null until it's ready
//   onPortraits(fn)              -> fn() runs whenever new portraits have been drawn
//
// All portraits come from one small hidden WebGL canvas, drawn once each and kept, so
// the bar costs nothing while the game runs. Without WebGL there are simply no pictures.

import * as THREE from "three";
import { buildAvatar, disposeAvatar } from "./avatars.js";

// Characters with something tall above the head (Catstar's star, the Captain's guitar)
// are framed from lower down, so the face sits in the middle of the circle.
// top: how far up the frame reaches, as a share of the model's height.
const FRAME = { catstar: { top: 0.74 }, captain: { top: 0.84, narrow: true, x: 0.03 } }; // narrow: ignore the width (his guitar); x: shift sideways, as a share of the width
const SIZE = 160; // pixels; shown at 30-64 css px, so sharp on any screen
const cache = new Map(); // key -> data URL
const queue = new Set();
const listeners = new Set();
let r = null, failed = false, busy = false;

function setup() {
  if (r || failed) return r;
  try {
    const canvas = document.createElement("canvas");
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(SIZE, SIZE, false);
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xfff4ec, 0x7d6fa8, 1.3));
    const sun = new THREE.DirectionalLight(0xfff3dc, 2.6);
    sun.position.set(-2, 6, -5);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
    r = { renderer, scene, camera, canvas };
  } catch (e) {
    failed = true;
  }
  return r;
}

function draw(key) {
  const [id, outfit] = key.split("|");
  const { renderer, scene, camera, canvas } = r;
  const m = buildAvatar(id, { highland: outfit === "h" });
  scene.add(m.group);
  m.group.updateMatrixWorld(true);
  // Frame the head and shoulders: the top 60% of the character, facing the camera
  // (characters face -z, as on the lobby knoll).
  const box = new THREE.Box3().setFromObject(m.group);
  const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const fit = FRAME[id] || {};
  const top = box.min.y + size.y * (fit.top || 1), bottom = top - size.y * 0.6 * (fit.top || 1);
  const span = Math.max(top - bottom, fit.narrow ? 0 : size.x * 0.95) * 1.08;
  const lookY = (top + bottom) / 2;
  const dist = span / 2 / Math.tan((camera.fov * Math.PI) / 360);
  mid.x += (fit.x || 0) * size.x;
  camera.position.set(mid.x + dist * 0.18, lookY + span * 0.1, mid.z - dist);
  camera.lookAt(mid.x, lookY, mid.z);
  renderer.render(scene, camera);
  cache.set(key, canvas.toDataURL("image/png"));
  scene.remove(m.group);
  disposeAvatar(m);
}

// Draw what's waiting a few at a time, between frames, so the game never stutters.
function work() {
  busy = true;
  requestAnimationFrame(() => {
    let n = 0;
    for (const key of queue) {
      queue.delete(key);
      try { draw(key); } catch (e) { cache.set(key, null); }
      if (++n >= 2) break;
    }
    if (queue.size) work();
    else {
      busy = false;
      for (const fn of listeners) fn();
    }
  });
}

export function portrait(id, highland = false) {
  const key = (id || "betty") + "|" + (highland ? "h" : "e");
  if (cache.has(key)) return cache.get(key);
  if (!setup()) return null;
  queue.add(key);
  if (!busy) work();
  return null;
}

export function onPortraits(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
