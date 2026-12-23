import { useContext } from "react";
import { ThemeContext } from "@/context/ThemeContext";

// Access theme settings from any component
export const useTheme = () => {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error(
      "useTheme must be used inside ThemeProvider"
    );
  }

  return context;
};