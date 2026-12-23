import { createContext, useEffect, useState } from "react";
import { STORAGE_KEYS, THEMES } from "@/constants/config";

export const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  // Get the theme applied when the page loaded
  const [theme, setTheme] = useState(() => {
    const isLight = document.documentElement.classList.contains(
      THEMES.LIGHT
    );

    return isLight ? THEMES.LIGHT : THEMES.DARK;
  });

  const isDark = theme === THEMES.DARK;

  // Apply theme whenever it changes
  useEffect(() => {
    const root = document.documentElement;

    root.classList.remove(THEMES.DARK, THEMES.LIGHT);
    root.classList.add(theme);

    root.style.colorScheme = theme;

    // Update browser theme color
    const themeColor = document.querySelector(
      'meta[name="theme-color"]'
    );

    if (themeColor) {
      themeColor.setAttribute(
        "content",
        isDark ? "#070b14" : "#f4f7f6"
      );
    }

    // Remember user's theme preference
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, theme);
    } catch {
      console.warn("Unable to save theme preference");
    }
  }, [theme, isDark]);

  // Switch between dark and light mode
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