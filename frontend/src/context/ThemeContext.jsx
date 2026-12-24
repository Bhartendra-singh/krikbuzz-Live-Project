import { useEffect, useState } from "react";

import { ThemeContext } from "./theme";
import { STORAGE_KEYS, THEMES } from "@/constants/config";

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    const isLight = document.documentElement.classList.contains(
      THEMES.LIGHT
    );

    return isLight ? THEMES.LIGHT : THEMES.DARK;
  });

  const isDark = theme === THEMES.DARK;

  // Apply selected theme
  useEffect(() => {
    const root = document.documentElement;

    root.classList.remove(THEMES.DARK, THEMES.LIGHT);
    root.classList.add(theme);

    root.style.colorScheme = theme;

    const themeColor = document.querySelector(
      'meta[name="theme-color"]'
    );

    if (themeColor) {
      themeColor.setAttribute(
        "content",
        isDark ? "#070b14" : "#f4f7f6"
      );
    }

    // Save theme preference
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, theme);
    } catch {
      console.warn("Unable to save theme preference");
    }
  }, [theme, isDark]);

  const toggleTheme = () => {
    setTheme((currentTheme) =>
      currentTheme === THEMES.DARK
        ? THEMES.LIGHT
        : THEMES.DARK
    );
  };

  return (
    <ThemeContext.Provider
      value={{ theme, isDark, toggleTheme }}
    >
      {children}
    </ThemeContext.Provider>
  );
}