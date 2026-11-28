import type { AdminVerticalFilter, CatalogVertical } from "./catalogVerticals";

export interface VerticalFeatureSetting {
  enabled: boolean;
  mallsEnabled: boolean;
  sizeChartsEnabled: boolean;
}

export type VerticalSettingsMap = Partial<
  Record<CatalogVertical, Partial<VerticalFeatureSetting>>
>;

export const DEFAULT_VERTICAL_SETTINGS: Record<CatalogVertical, VerticalFeatureSetting> = {
  CLOTHING: {
    enabled: true,
    mallsEnabled: true,
    sizeChartsEnabled: true,
  },
  JEWELERY: {
    enabled: true,
    mallsEnabled: true,
    sizeChartsEnabled: false,
  },
  FOOD: {
    enabled: true,
    mallsEnabled: false,
    sizeChartsEnabled: false,
  },
};

export interface VerticalCapabilities {
  vertical: AdminVerticalFilter;
  enabled: boolean;
  supportsMalls: boolean;
  supportsSizeCharts: boolean;
  supportsTopMallsTab: boolean;
  sellerBrandTitle: string;
  sellerBrandSubtitle: string;
  productSections: {
    clothingDetails: boolean;
    sizeChart: boolean;
    jeweleryDetails: boolean;
    foodDetails: boolean;
  };
}

export function resolveVerticalFeatureSetting(
  vertical: CatalogVertical,
  settings?: VerticalSettingsMap,
): VerticalFeatureSetting {
  const defaults = DEFAULT_VERTICAL_SETTINGS[vertical];
  const override = settings?.[vertical];
  return {
    enabled: override?.enabled ?? defaults.enabled,
    mallsEnabled: override?.mallsEnabled ?? defaults.mallsEnabled,
    sizeChartsEnabled: override?.sizeChartsEnabled ?? defaults.sizeChartsEnabled,
  };
}

export function resolveVerticalCapabilities(
  vertical: AdminVerticalFilter,
  settings?: VerticalSettingsMap,
): VerticalCapabilities {
  if (vertical === "ALL") {
    const c = resolveVerticalFeatureSetting("CLOTHING", settings);
    const j = resolveVerticalFeatureSetting("JEWELERY", settings);
    const f = resolveVerticalFeatureSetting("FOOD", settings);
    const anyMalls = c.mallsEnabled || j.mallsEnabled || f.mallsEnabled;
    const anySizeCharts = c.sizeChartsEnabled || j.sizeChartsEnabled || f.sizeChartsEnabled;
    return {
      vertical: "ALL",
      enabled: c.enabled || j.enabled || f.enabled,
      supportsMalls: anyMalls,
      supportsSizeCharts: anySizeCharts,
      supportsTopMallsTab: anyMalls,
      sellerBrandTitle: "QuickBihar Seller",
      sellerBrandSubtitle: "All Verticals",
      productSections: {
        clothingDetails: true,
        sizeChart: anySizeCharts,
        jeweleryDetails: true,
        foodDetails: true,
      },
    };
  }

  const setting = resolveVerticalFeatureSetting(vertical, settings);
  const brandMeta: Record<CatalogVertical, { title: string; subtitle: string }> = {
    CLOTHING: { title: "Fashion Seller", subtitle: "QuickBihar Clothing" },
    JEWELERY: { title: "Jewelry Seller", subtitle: "QuickBihar Jewelry" },
    FOOD: { title: "Food Partner", subtitle: "QuickBihar Food" },
  };

  return {
    vertical,
    enabled: setting.enabled,
    supportsMalls: setting.mallsEnabled,
    supportsSizeCharts: setting.sizeChartsEnabled,
    supportsTopMallsTab: setting.mallsEnabled,
    sellerBrandTitle: brandMeta[vertical].title,
    sellerBrandSubtitle: brandMeta[vertical].subtitle,
    productSections: {
      clothingDetails: vertical === "CLOTHING",
      sizeChart: setting.sizeChartsEnabled,
      jeweleryDetails: vertical === "JEWELERY",
      foodDetails: vertical === "FOOD",
    },
  };
}
