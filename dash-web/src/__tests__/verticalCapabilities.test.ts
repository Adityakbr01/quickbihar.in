import { describe, expect, it } from "bun:test";
import {
  DEFAULT_VERTICAL_SETTINGS,
  resolveVerticalCapabilities,
  resolveVerticalFeatureSetting,
} from "../features/catalog/lib/verticalCapabilities";

describe("Vertical Capabilities & Feature Toggles", () => {
  it("provides sensible defaults for CLOTHING, JEWELERY, and FOOD", () => {
    expect(DEFAULT_VERTICAL_SETTINGS.CLOTHING).toEqual({
      enabled: true,
      mallsEnabled: true,
      sizeChartsEnabled: true,
    });
    expect(DEFAULT_VERTICAL_SETTINGS.JEWELERY).toEqual({
      enabled: true,
      mallsEnabled: true,
      sizeChartsEnabled: false,
    });
    expect(DEFAULT_VERTICAL_SETTINGS.FOOD).toEqual({
      enabled: true,
      mallsEnabled: false,
      sizeChartsEnabled: false,
    });
  });

  it("hides malls and size charts for FOOD by default", () => {
    const caps = resolveVerticalCapabilities("FOOD");
    expect(caps.supportsMalls).toBe(false);
    expect(caps.supportsSizeCharts).toBe(false);
    expect(caps.supportsTopMallsTab).toBe(false);
    expect(caps.sellerBrandTitle).toBe("Food Partner");
    expect(caps.productSections).toEqual({
      clothingDetails: false,
      sizeChart: false,
      jeweleryDetails: false,
      foodDetails: true,
    });
  });

  it("hides size charts for JEWELERY by default while keeping malls enabled", () => {
    const caps = resolveVerticalCapabilities("JEWELERY");
    expect(caps.supportsMalls).toBe(true);
    expect(caps.supportsSizeCharts).toBe(false);
    expect(caps.productSections).toEqual({
      clothingDetails: false,
      sizeChart: false,
      jeweleryDetails: true,
      foodDetails: false,
    });
  });

  it("respects admin runtime ON/OFF toggles cleanly", () => {
    const overrides = {
      JEWELERY: { sizeChartsEnabled: true, mallsEnabled: false },
      FOOD: { mallsEnabled: true },
      CLOTHING: { enabled: false, mallsEnabled: false, sizeChartsEnabled: false },
    };

    const jewelery = resolveVerticalCapabilities("JEWELERY", overrides);
    expect(jewelery.supportsSizeCharts).toBe(true);
    expect(jewelery.supportsMalls).toBe(false);
    expect(jewelery.productSections.sizeChart).toBe(true);

    const food = resolveVerticalCapabilities("FOOD", overrides);
    expect(food.supportsMalls).toBe(true);
    expect(food.supportsTopMallsTab).toBe(true);

    const clothing = resolveVerticalCapabilities("CLOTHING", overrides);
    expect(clothing.enabled).toBe(false);
    expect(clothing.supportsMalls).toBe(false);
    expect(clothing.supportsSizeCharts).toBe(false);

    const all = resolveVerticalCapabilities("ALL", overrides);
    expect(all.supportsMalls).toBe(true);
    expect(all.supportsSizeCharts).toBe(true);
    expect(resolveVerticalFeatureSetting("CLOTHING", overrides).enabled).toBe(false);
  });
});
