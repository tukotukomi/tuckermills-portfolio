// The buddies: the first FitMon's rigged Farm Hop hoppers (hoppers.js), which act out each
// exercise. A Hopper is a canvas at sprite size, scaled up with crisp pixels, ticking at 10 fps
// like a pocket pet.

import { drawHopper, pose, moveFor, HOPPERS, hopperName, SW, SH, PERIOD } from './hoppers.js';
export { moveFor, SW, SH };

// Tuko, FitMon's mascot, leads the line-up and is the default hopper.
export const BUDDIES = [...HOPPERS.filter(h => h.id === 'tuko'), ...HOPPERS.filter(h => h.id !== 'tuko')];
export const buddy = id => ({ id: HOPPERS.some(h => h.id === id) ? id : 'tuko', name: hopperName(id) });

export class Hopper {
  constructor(canvas, id, move = 'idle', diff = 0) {
    Object.assign(this, { canvas, id, move, diff, t0: performance.now() });
    canvas.width = SW; canvas.height = SH;
    this.ctx = canvas.getContext('2d');
    this.img = this.ctx.createImageData(SW, SH);
    Hopper.all.add(this);
    this.draw(performance.now());
  }
  set(id, move = this.move, diff = this.diff) {
    if (move !== this.move) this.t0 = performance.now();
    Object.assign(this, { id, move, diff });
    if (!Hopper.all.has(this)) Hopper.all.add(this);
    this.draw(performance.now());
  }
  draw(now) {
    if (!this.canvas.isConnected) { Hopper.all.delete(this); return; }
    const period = PERIOD[this.move] || 1600;
    const t = ((now - this.t0) % period) / period;
    this.img.data.set(drawHopper(this.id, pose(this.move, t), this.diff, t));
    this.ctx.putImageData(this.img, 0, 0);
  }
}
Hopper.all = new Set();
let last = 0;
(function tick(now) {
  if (now - last > 95) { last = now; for (const h of Hopper.all) h.draw(now); }
  requestAnimationFrame(tick);
})(0);

// One still frame (standing), for lists and pickers that don't need to move.
export function still(canvas, id, move = 'idle') {
  canvas.width = SW; canvas.height = SH;
  const g = canvas.getContext('2d'), img = g.createImageData(SW, SH);
  img.data.set(drawHopper(id, pose(move, 0), 0, 0));
  g.putImageData(img, 0, 0);
  return canvas;
}
