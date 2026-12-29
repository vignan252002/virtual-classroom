import { useState } from "react";
import { changeTheme, getTheme } from "../theme.js";
import { MoonIcon, SunIcon } from "./Icons.jsx";

export function ThemeSwitch() {
  const [theme, setTheme] = useState(getTheme);
  const dark = theme === "dark";

  function toggle(e) {
    const next = dark ? "light" : "dark";
    changeTheme(next, e.currentTarget, () => setTheme(next));
  }

  return (
    <button type="button" className="theme-switch" role="switch" aria-checked={dark} aria-label="Dark mode" onClick={toggle}>
      <span className="theme-knob">{dark ? <MoonIcon /> : <SunIcon />}</span>
    </button>
  );
}
