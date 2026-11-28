import { useQuery } from "@tanstack/react-query";
import axiosInstance from "@/src/api/axiosInstance";
import type { ModuleId } from "@/src/constants/modules";

export interface VerticalToggleState {
  enabled: boolean;
  mallsEnabled?: boolean;
  sizeChartsEnabled?: boolean;
}

export interface VerticalSettingsMap {
  CLOTHING: VerticalToggleState;
  JEWELERY: VerticalToggleState;
  FOOD: VerticalToggleState;
}

const DEFAULT_SETTINGS: VerticalSettingsMap = {
  CLOTHING: { enabled: true, mallsEnabled: true, sizeChartsEnabled: true },
  JEWELERY: { enabled: true, mallsEnabled: true, sizeChartsEnabled: true },
  FOOD: { enabled: true, mallsEnabled: false, sizeChartsEnabled: false },
};

export function useVerticalSettings() {
  return useQuery<VerticalSettingsMap>({
    queryKey: ["publicAppConfig", "verticalSettings"],
    queryFn: async () => {
      try {
        const res = await axiosInstance.get("/app-config");
        const raw = res.data?.data?.verticalSettings || {};
        return {
          CLOTHING: {
            ...DEFAULT_SETTINGS.CLOTHING,
            ...(raw.CLOTHING || {}),
            enabled: raw.CLOTHING?.enabled !== false,
          },
          JEWELERY: {
            ...DEFAULT_SETTINGS.JEWELERY,
            ...(raw.JEWELERY || {}),
            enabled: raw.JEWELERY?.enabled !== false,
          },
          FOOD: {
            ...DEFAULT_SETTINGS.FOOD,
            ...(raw.FOOD || {}),
            enabled: raw.FOOD?.enabled !== false,
          },
        };
      } catch {
        return DEFAULT_SETTINGS;
      }
    },
    staleTime: 60_000,
    placeholderData: DEFAULT_SETTINGS,
  });
}

export function isModuleEnabled(
  settings: VerticalSettingsMap | undefined,
  moduleId: ModuleId,
): boolean {
  if (!settings) return true;
  if (moduleId === "jewelery") return settings.JEWELERY?.enabled !== false;
  if (moduleId === "food") return settings.FOOD?.enabled !== false;
  return settings.CLOTHING?.enabled !== false;
}
