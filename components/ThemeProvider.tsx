"use client";

import { createContext, useContext, useState } from "react";
import { saveThemeSettings } from "@/app/theme-actions";
import {
  applyThemeVariables,
  snapshotThemeVariables,
  type ThemeSettings,
} from "@/lib/themes/types";

const ThemeContext = createContext<{
  settings: ThemeSettings;
  saving: boolean;
  message: string;
  error: string | null;
  update: (settings: ThemeSettings, variables?: Record<string, string>) => Promise<void>;
} | null>(null);

export function ThemeProvider({ initialSettings, children }: {
  initialSettings: ThemeSettings; children: React.ReactNode;
}) {
  const [settings, setSettings] = useState(initialSettings);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function update(next: ThemeSettings, nextVariables?: Record<string, string>) {
    if (saving) return;
    const previous = settings;
    const root = document.documentElement;
    const previousSnapshot = snapshotThemeVariables(root);
    setSaving(true);
    setError(null);
    setMessage("Saving appearance…");
    setSettings(next);
    try {
      const resolvedVariables =
        nextVariables ?? (await import("@/lib/themes/catalog")).themeVariables(next);
      applyThemeVariables(root, next.mode, resolvedVariables);
      const result = await saveThemeSettings(next);
      if (result.error) throw new Error(result.error);
      setMessage("Appearance saved.");
    } catch {
      setSettings(previous);
      applyThemeVariables(root, previousSnapshot.mode, previousSnapshot.variables);
      setMessage("");
      setError("Your theme could not be saved. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return <ThemeContext.Provider value={{ settings, saving, message, error, update }}>
    {children}
  </ThemeContext.Provider>;
}

export function useThemeSettings() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("Theme settings require ThemeProvider");
  return context;
}
