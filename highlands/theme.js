// Light ("Daylight") and dark ("Gloaming") looks. Gloaming is the default.
// The choice is kept on this device; the page and the 3D island both follow it.

const KEY = "highlands.theme";
export const THEMES = ["dark", "light"];

export function getTheme() {
  const v = localStorage.getItem(KEY);
  return THEMES.includes(v) ? v : "dark";
}

export function setTheme(name) {
  if (!THEMES.includes(name)) return;
  localStorage.setItem(KEY, name);
  applyTheme();
}

export function applyTheme() {
  const name = getTheme();
  document.documentElement.dataset.theme = name;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", name === "dark" ? "#16121d" : "#2b2236");
  window.dispatchEvent(new CustomEvent("highlands-theme", { detail: name }));
}
