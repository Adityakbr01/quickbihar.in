import { describe, expect, it } from "bun:test";
import {
  CATALOG_VERTICALS,
  ADMIN_VERTICAL_OPTIONS,
  isCatalogVertical,
  toCatalogVertical,
  verticalLabel,
} from "../features/catalog/lib/catalogVerticals";
import {
  defaultCatalogVertical,
  useAdminVerticalStore,
} from "../features/dashboard/store/verticalStore";

describe("Admin Vertical Filter & Catalog Verticals", () => {
  it("defaults global admin vertical store to CLOTHING", () => {
    expect(useAdminVerticalStore.getState().vertical).toBe("CLOTHING");
  });

  it("includes Clothing, Jewelry, and Food in catalog verticals and admin dropdown", () => {
    expect(CATALOG_VERTICALS.map((v) => v.value)).toEqual([
      "CLOTHING",
      "JEWELERY",
      "FOOD",
    ]);
    expect(ADMIN_VERTICAL_OPTIONS.map((v) => v.value)).toEqual([
      "CLOTHING",
      "JEWELERY",
      "FOOD",
      "ALL",
    ]);
  });

  it("supports switching between CLOTHING, JEWELERY, FOOD, and ALL", () => {
    const store = useAdminVerticalStore.getState();
    store.setVertical("JEWELERY");
    expect(useAdminVerticalStore.getState().vertical).toBe("JEWELERY");
    expect(defaultCatalogVertical("JEWELERY")).toBe("JEWELERY");

    store.setVertical("FOOD");
    expect(useAdminVerticalStore.getState().vertical).toBe("FOOD");
    expect(defaultCatalogVertical("FOOD")).toBe("FOOD");

    store.setVertical("ALL");
    expect(useAdminVerticalStore.getState().vertical).toBe("ALL");
    expect(defaultCatalogVertical("ALL")).toBe("CLOTHING");

    store.setVertical("CLOTHING");
  });

  it("validates and labels verticals accurately", () => {
    expect(isCatalogVertical("FOOD")).toBe(true);
    expect(isCatalogVertical("INVALID")).toBe(false);
    expect(toCatalogVertical(undefined)).toBe("CLOTHING");
    expect(toCatalogVertical("FOOD")).toBe("FOOD");
    expect(verticalLabel("JEWELERY")).toBe("Jewelry");
    expect(verticalLabel("FOOD")).toBe("Food");
    expect(verticalLabel("GLOBAL")).toBe("Global");
  });
});
