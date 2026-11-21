"use client";

import { Moon, Sun } from "@phosphor-icons/react";
import { useSyncExternalStore } from "react";

type Theme = "light" | "dark";

function applyTheme(theme: Theme) {
  const update = () => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("huanyu-theme", theme);
    } catch {}
    window.dispatchEvent(new Event("huanyu-theme-change"));
  };
  if (document.startViewTransition) document.startViewTransition(update);
  else update();
}

function subscribe(onChange: () => void) {
  window.addEventListener("huanyu-theme-change", onChange);
  return () => window.removeEventListener("huanyu-theme-change", onChange);
}

function getTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

export function ThemeSwitch() {
  const theme = useSyncExternalStore(subscribe, getTheme, () => "dark");
  const next = theme === "dark" ? "light" : "dark";

  return (
    <button className="theme-switch" type="button" aria-label={`切换到${next === "dark" ? "深色" : "浅色"}主题`} onClick={() => applyTheme(next)}>
      {theme === "dark" ? <Sun aria-hidden size={18} /> : <Moon aria-hidden size={18} />}
    </button>
  );
}
