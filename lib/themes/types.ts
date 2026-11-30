export type ThemeMode = "system" | "light" | "dark";
export type ThemeSettings = { mode: ThemeMode; light: string; dark: string };
export type Theme = {
  id: string;
  name: string;
  mode: "light" | "dark";
  tokens: Record<string, string>;
};

export const DEFAULT_THEME_SETTINGS: ThemeSettings = {
  mode: "system",
  light: "google-dsa-light",
  dark: "google-dsa-dark",
};

export function snapshotThemeVariables(root: HTMLElement): {
  mode: string | undefined;
  variables: Record<string, string>;
} {
  const variables: Record<string, string> = {};
  for (const key of Array.from(root.style)) {
    if (key.startsWith("--light-") || key.startsWith("--dark-")) {
      variables[key] = root.style.getPropertyValue(key);
    }
  }
  return { mode: root.dataset.themeMode, variables };
}

export function applyThemeVariables(
  root: HTMLElement,
  mode: string | undefined,
  variables: Record<string, string>,
) {
  for (const key of Array.from(root.style)) {
    if (key.startsWith("--light-") || key.startsWith("--dark-")) {
      root.style.removeProperty(key);
    }
  }
  for (const [key, value] of Object.entries(variables)) {
    root.style.setProperty(key, value);
  }
  if (mode === undefined) {
    delete root.dataset.themeMode;
  } else {
    root.dataset.themeMode = mode;
  }
}
