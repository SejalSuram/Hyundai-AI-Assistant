import React, { createContext, useContext, useState } from "react";
import type { RagSettings } from "@/types";

const DEFAULT_SETTINGS: RagSettings = {
  topK: 5,
  similarityThreshold: 0.25,
  defaultVehicleModel: "all",
};

interface SettingsContextValue {
  ragSettings: RagSettings;
  updateRagSettings: (next: Partial<RagSettings>) => void;
  resetRagSettings: () => void;
}

const SettingsContext = createContext<SettingsContextValue | undefined>(undefined);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ragSettings, setRagSettings] = useState<RagSettings>(() => {
    try {
      const saved = localStorage.getItem("hyundai_rag_settings");
      if (saved) return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
    } catch {
      // ignore storage errors
    }
    return DEFAULT_SETTINGS;
  });

  const updateRagSettings = (next: Partial<RagSettings>) => {
    setRagSettings((prev) => {
      const updated = { ...prev, ...next };
      localStorage.setItem("hyundai_rag_settings", JSON.stringify(updated));
      return updated;
    });
  };

  const resetRagSettings = () => {
    localStorage.setItem("hyundai_rag_settings", JSON.stringify(DEFAULT_SETTINGS));
    setRagSettings(DEFAULT_SETTINGS);
  };

  return (
    <SettingsContext.Provider value={{ ragSettings, updateRagSettings, resetRagSettings }}>
      {children}
    </SettingsContext.Provider>
  );
};

export function useRagSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useRagSettings must be used within SettingsProvider");
  return ctx;
}
