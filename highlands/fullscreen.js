// The full-screen button (top-right corner on every screen).
//
// Most browsers can put the page full screen. iPhone Safari can't (only video can go
// full screen there), so on an iPhone the button explains the one way to get it:
// Share -> Add to Home Screen, after which the game opens full screen from its icon
// (see manifest.webmanifest). Once running that way, the button hides itself.

import { t } from "./lang.js";

const root = document.documentElement;
const canApi = () => !!(root.requestFullscreen || root.webkitRequestFullscreen);
const isOn = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
const installed = () => navigator.standalone === true || matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches;
const isIOS = () => /iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1 && !canApi());

export function toggleFullscreen() {
  if (isOn()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  else (root.requestFullscreen || root.webkitRequestFullscreen).call(root, { navigationUI: "hide" })?.catch?.(() => {});
}

// A small note for iPhones: how to get the game full screen.
function iosHint() {
  if (document.querySelector(".fs-hint")) return;
  const box = document.createElement("div");
  box.className = "fs-hint";
  box.setAttribute("role", "dialog");
  const p = document.createElement("p");
  p.textContent = t("fullscreen.ios");
  const ok = document.createElement("button");
  ok.className = "primary small";
  ok.textContent = t("ok");
  ok.addEventListener("click", () => box.remove());
  box.append(p, ok);
  document.body.append(box);
}

export function fullscreenButton(className = "icon-btn") {
  if (installed()) return null; // already full screen as an installed app
  const api = canApi(), ios = !api && isIOS();
  if (!api && !ios) return null; // nothing this browser can do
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
  b.addEventListener("click", api ? toggleFullscreen : iosHint);
  document.addEventListener("fullscreenchange", label);
  document.addEventListener("webkitfullscreenchange", label);
  return b;
}
