import { flushSync } from "react-dom";

const KEY = "theme";
export const getTheme = () => (localStorage.getItem(KEY) === "dark" ? "dark" : "light");

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
}

// Change the theme. Where the browser can, the new colours spread out from the switch
export function changeTheme(theme, button, render) {
  localStorage.setItem(KEY, theme);
  const change = () => {
    applyTheme(theme);
    flushSync(render);
  };
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || calm) return change();

  const box = button.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(change).ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 500, easing: "ease-in-out", pseudoElement: "::view-transition-new(root)" }
    );
  }).catch(() => {}); // skipped, for example when the tab is hidden: the theme still changed
}
