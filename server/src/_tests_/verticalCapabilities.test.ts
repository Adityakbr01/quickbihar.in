import { describe, expect, it } from "bun:test";
import { Store } from "../modules/common/store/store.model";
import { applyOnboardingSchema } from "../modules/common/onboarding/onboarding.schema";
import { ApplicationType } from "../modules/common/onboarding/onboarding.model";
import { createProductSchema } from "../modules/clothing/products/product.validation";
import { updateAppConfigSchema } from "../modules/common/appConfig/appConfig.validation";
import {
  buildScopedVerticalCondition,
  buildSubOrderVerticalCondition,
} from "../utils/verticalFilter";

describe("Backend Multi-Vertical Schemas & SubOrder Filtering", () => {
  it("accepts FOOD seller applications in applyOnboardingSchema", () => {
    const res = applyOnboardingSchema.safeParse({
      type: ApplicationType.SELLER,
      documents: [
        {
          name: "FSSAI Certificate",
          url: "https://example.com/fssai.pdf",
          fileId: "file-123",
        },
      ],
      details: {
        businessName: "Patna Litti House",
        sellerType: "FOOD",
      },
    });
    expect(res.success).toBe(true);
  });

  it("requires foodDetails.dietaryType for FOOD products and accepts valid foodDetails", () => {
    const base = {
      title: "Special Litti Chokha",
      category: "Street Food",
      price: 120,
      originalPrice: 150,
      vertical: "FOOD",
      variants: [{ size: "Plate", stock: 25 }],
    };

    const missingFood = createProductSchema.safeParse(base);
    expect(missingFood.success).toBe(false);

    const validFood = createProductSchema.safeParse({
      ...base,
      foodDetails: JSON.stringify({
        dietaryType: "VEG",
        spiceLevel: "MEDIUM",
        prepTimeMinutes: 15,
        servingSize: "2 pcs",
        isPerishable: true,
      }),
    });
    expect(validFood.success).toBe(true);
  });

  it("validates runtime verticalSettings toggles in updateAppConfigSchema", () => {
    const parsed = updateAppConfigSchema.safeParse({
      verticalSettings: {
        CLOTHING: { enabled: true, mallsEnabled: true, sizeChartsEnabled: true },
        JEWELERY: { enabled: true, mallsEnabled: true, sizeChartsEnabled: false },
        FOOD: { enabled: true, mallsEnabled: false, sizeChartsEnabled: false },
      },
    });
    expect(parsed.success).toBe(true);
  });

  it("builds SubOrder vertical query conditions accurately", async () => {
    expect(await buildSubOrderVerticalCondition("ALL")).toBeNull();
    expect(buildScopedVerticalCondition("CLOTHING")?.$or).toBeArrayOfSize(3);
    expect(buildScopedVerticalCondition("FOOD")).toEqual({ vertical: "FOOD" });

    const storeModel = Store as unknown as { find: (...args: any[]) => any };
    const originalFind = storeModel.find;
    storeModel.find = () => ({
      distinct: async () => ["507f1f77bcf86cd799439011"],
    });
    try {
      const foodCond = await buildSubOrderVerticalCondition("FOOD");
      expect(foodCond?.$or).toBeArrayOfSize(2);
      const clothingCond = await buildSubOrderVerticalCondition("CLOTHING");
      expect(clothingCond?.$or).toBeArrayOfSize(4);
    } finally {
      storeModel.find = originalFind;
    }
  });
});
