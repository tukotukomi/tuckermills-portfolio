// A full-screen toggle. Returns null where the browser can't go full screen (iPhone
// Safari, for one), so no dead button is shown there.

import { t } from "./lang.js";

const root = document.documentElement;
const can = () => !!(root.requestFullscreen || root.webkitRequestFullscreen);
const isOn = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

export function toggleFullscreen() {
  if (isOn()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  else (root.requestFullscreen || root.webkitRequestFullscreen).call(root, { navigationUI: "hide" })?.catch?.(() => {});
}

export function fullscreenButton(className = "icon-btn") {
  if (!can()) return null;
  const b = document.createElement("button");
  b.className = className + " fs-btn";
  const label = () => {
    const on = isOn();
    b.textContent = on ? "🗗" : "⛶";
    b.title = t(on ? "fullscreen.exit" : "fullscreen.enter");
    b.setAttribute("aria-label", b.title);
    b.setAttribute("aria-pressed", String(on));
  };
  label();
  b.addEventListener("click", toggleFullscreen);
  document.addEventListener("fullscreenchange", label);
  document.addEventListener("webkitfullscreenchange", label);
  return b;
}
