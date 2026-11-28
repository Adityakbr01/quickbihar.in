import { describe, expect, it } from "bun:test";
import {
  FOOD_CATEGORY_RX,
  JEWELERY_CATEGORY_RX,
  buildCategoryVerticalCondition,
  buildOrderVerticalCondition,
  buildProductVerticalCondition,
  buildSellerVerticalCondition,
} from "../utils/verticalFilter";

describe("Vertical Filter Query Builders", () => {
  it("excludes jewelry and food keywords from CLOTHING category filter", () => {
    const cond = buildCategoryVerticalCondition("CLOTHING");
    expect(cond).toBeTruthy();
    expect(JEWELERY_CATEGORY_RX.test("Gold Necklace")).toBe(true);
    expect(FOOD_CATEGORY_RX.test("Fresh Food & Snacks")).toBe(true);
    expect(JEWELERY_CATEGORY_RX.test("Men Shirts")).toBe(false);
    expect(FOOD_CATEGORY_RX.test("Men Shirts")).toBe(false);
  });

  it("matches legacy jewelry and food categories even if vertical defaulted to CLOTHING", () => {
    const jCond = buildCategoryVerticalCondition("JEWELERY");
    const fCond = buildCategoryVerticalCondition("FOOD");
    expect(jCond?.$or).toBeArrayOfSize(2);
    expect(fCond?.$or).toBeArrayOfSize(2);
  });

  it("returns null for ALL across builders", () => {
    expect(buildCategoryVerticalCondition("ALL")).toBeNull();
    expect(buildProductVerticalCondition("ALL")).toBeNull();
    expect(buildOrderVerticalCondition("ALL")).toBeNull();
    expect(buildSellerVerticalCondition("ALL")).toBeNull();
  });
});

