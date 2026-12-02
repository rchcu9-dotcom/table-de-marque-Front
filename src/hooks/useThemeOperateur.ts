import { useCallback, useState } from "react";

export type ThemeOperateur = "sombre" | "clair";

export const THEME_OPERATEUR_STORAGE_KEY = "tdm-theme";

function themeInitial(): ThemeOperateur {
  try {
    const memorise = localStorage.getItem(THEME_OPERATEUR_STORAGE_KEY);
    if (memorise === "sombre" || memorise === "clair") return memorise;
  } catch {
    // Stockage indisponible (navigation privée) : préférence du système.
  }
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: light)").matches) {
    return "clair";
  }
  return "sombre";
}

/**
 * Thème de l'écran de table de marque : par défaut celui du système, puis le
 * choix de l'opérateur, mémorisé dans ce navigateur.
 */
export function useThemeOperateur() {
  const [theme, setTheme] = useState<ThemeOperateur>(themeInitial);

  const basculer = useCallback(() => {
    setTheme((actuel) => {
      const suivant: ThemeOperateur = actuel === "sombre" ? "clair" : "sombre";
      try {
        localStorage.setItem(THEME_OPERATEUR_STORAGE_KEY, suivant);
      } catch {
        // Choix non mémorisé : sans conséquence.
      }
      return suivant;
    });
  }, []);

  return { theme, basculer };
}
