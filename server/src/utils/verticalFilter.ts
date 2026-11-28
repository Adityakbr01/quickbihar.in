import { Store } from "@/modules/common/store/store.model";

export const JEWELERY_CATEGORY_RX =
  /jewel|necklace|ring|earring|pendant|bangle|jhumka|mangalsutra|bracelet|anklet/i;

export const FOOD_CATEGORY_RX =
  /food|grocery|beverage|snack|meal|restaurant|bakery|cafe|sweet|dairy|fruit|vegetable|drink/i;

export function buildCategoryVerticalCondition(vertical?: string): Record<string, any> | null {
  if (!vertical || vertical === "ALL") return null;
  if (vertical === "CLOTHING") {
    return {
      $and: [
        { $or: [{ vertical: "CLOTHING" }, { vertical: { $exists: false } }, { vertical: null }] },
        { title: { $not: JEWELERY_CATEGORY_RX } },
        { title: { $not: FOOD_CATEGORY_RX } },
      ],
    };
  }
  if (vertical === "JEWELERY") {
    return {
      $or: [
        { vertical: "JEWELERY" },
        {
          $and: [
            { $or: [{ vertical: "CLOTHING" }, { vertical: { $exists: false } }, { vertical: null }] },
            { title: JEWELERY_CATEGORY_RX },
          ],
        },
      ],
    };
  }
  if (vertical === "FOOD") {
    return {
      $or: [
        { vertical: "FOOD" },
        {
          $and: [
            { $or: [{ vertical: "CLOTHING" }, { vertical: { $exists: false } }, { vertical: null }] },
            { title: FOOD_CATEGORY_RX },
          ],
        },
      ],
    };
  }
  return { vertical };
}

export function buildProductVerticalCondition(vertical?: string): Record<string, any> | null {
  if (vertical === "ALL") return null;
  const target = vertical || "CLOTHING";
  if (target === "CLOTHING") {
    return {
      $and: [
        { $or: [{ vertical: "CLOTHING" }, { vertical: { $exists: false } }, { vertical: null }] },
        { category: { $not: JEWELERY_CATEGORY_RX } },
        { category: { $not: FOOD_CATEGORY_RX } },
      ],
    };
  }
  if (target === "JEWELERY") {
    return {
      $or: [
        { vertical: "JEWELERY" },
        { "jeweleryDetails.metalType": { $exists: true, $ne: "" } },
        {
          $and: [
            { $or: [{ vertical: "CLOTHING" }, { vertical: { $exists: false } }, { vertical: null }] },
            { category: JEWELERY_CATEGORY_RX },
          ],
        },
      ],
    };
  }
  if (target === "FOOD") {
    return {
      $or: [
        { vertical: "FOOD" },
        {
          $and: [
            { $or: [{ vertical: "CLOTHING" }, { vertical: { $exists: false } }, { vertical: null }] },
            { category: FOOD_CATEGORY_RX },
          ],
        },
      ],
    };
  }
  return { vertical: target };
}

export function buildOrderVerticalCondition(vertical?: string): Record<string, any> | null {
  if (!vertical || vertical === "ALL") return null;
  if (vertical === "CLOTHING") {
    return { $or: [{ vertical: "CLOTHING" }, { vertical: { $exists: false } }, { vertical: null }] };
  }
  return { $or: [{ vertical }, { "items.vertical": vertical }] };
}

export function buildSellerVerticalCondition(vertical?: string): Record<string, any> | null {
  if (!vertical || vertical === "ALL") return null;
  if (vertical === "CLOTHING") {
    return { $or: [{ sellerType: "CLOTHING" }, { sellerType: { $exists: false } }, { sellerType: null }] };
  }
  return { sellerType: vertical };
}

export function buildScopedVerticalCondition(vertical?: string): Record<string, any> | null {
  if (!vertical || vertical === "ALL") return null;
  if (vertical === "CLOTHING") {
    return { $or: [{ vertical: "CLOTHING" }, { vertical: { $exists: false } }, { vertical: null }] };
  }
  return { vertical };
}

export async function buildSubOrderVerticalCondition(vertical?: string): Promise<Record<string, any> | null> {
  if (!vertical || vertical === "ALL") return null;
  const storeFilter =
    vertical === "CLOTHING"
      ? { $or: [{ type: "CLOTHING" }, { type: { $exists: false } }, { type: null }] }
      : { type: vertical };
  const storeIds = await Store.find(storeFilter).distinct("_id");
  const verticalOr: any[] = [{ vertical }, { storeId: { $in: storeIds } }];
  if (vertical === "CLOTHING") {
    verticalOr.push({ vertical: { $exists: false } }, { vertical: null });
  }
  return { $or: verticalOr };
}

