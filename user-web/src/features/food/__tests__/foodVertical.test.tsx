import React from "react";
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "@/src/test/test-utils";
import {
  filterItemsByModule,
  resolveCartItemModule,
  totalsForItems,
  useCartStore,
  type CartItem,
} from "@/src/features/common/cart/store/cartStore";
import {
  resolveWishlistModule,
  selectWishlistIds,
} from "@/src/features/common/wishlist/store/wishlistStore";
import {
  isFoodProduct,
  orderHasModule,
  resolveOrderItemModule,
} from "@/src/features/common/order/lib/orderModule";
import { APP_MODULES } from "@/src/constants/modules";
import { FoodDishCard } from "../components/FoodDishCard";
import { DietaryBadge } from "../components/DietaryBadge";
import { ModuleSwitcherButton } from "@/src/components/common/ModuleSwitcherButton";
import type { FoodDish } from "../api/food.api";

const verticalSettingsMock = vi.fn().mockReturnValue({
  data: {
    CLOTHING: { enabled: true },
    JEWELERY: { enabled: true },
    FOOD: { enabled: true },
  },
});

vi.mock("@/src/features/common/appConfig/useVerticalSettings", async () => {
  const actual = await vi.importActual<any>(
    "@/src/features/common/appConfig/useVerticalSettings",
  );
  return {
    ...actual,
    useVerticalSettings: () => verticalSettingsMock(),
  };
});

vi.mock("@/lib/haptics", () => ({
  impactAsync: vi.fn().mockResolvedValue(undefined),
  notificationAsync: vi.fn().mockResolvedValue(undefined),
  selectionAsync: vi.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
  NotificationFeedbackType: { Success: "success", Error: "error", Warning: "warning" },
}));

describe("Food Vertical Isolation & UI", () => {
  beforeEach(() => {
    useCartStore.setState({
      items: [],
      subtotal: 0,
      totalTax: 0,
      itemCount: 0,
      appliedCoupon: null,
      appliedCoupons: [],
      discountAmount: 0,
    });
  });

  it("registers food in APP_MODULES alongside clothing and jewelery", () => {
    const ids = APP_MODULES.map((m) => m.id);
    expect(ids).toEqual(["clothing", "jewelery", "food"]);
  });

  it("isolates cart items cleanly between clothing, jewelery, and food", () => {
    const clothing: CartItem = {
      productId: "c1",
      sku: "SKU-C1",
      quantity: 1,
      price: 799,
      taxAmount: 40,
      module: "clothing",
    };
    const jewelery: CartItem = {
      productId: "j1",
      sku: "SKU-J1",
      quantity: 1,
      price: 2599,
      taxAmount: 78,
      module: "jewelery",
    };
    const food: CartItem = {
      productId: "f1",
      sku: "SKU-F1",
      quantity: 2,
      price: 180,
      taxAmount: 9,
      module: "food",
    };

    const all = [clothing, jewelery, food];
    expect(resolveCartItemModule(food)).toBe("food");
    expect(filterItemsByModule(all, "food")).toHaveLength(1);
    expect(filterItemsByModule(all, "clothing")).toHaveLength(1);
    expect(filterItemsByModule(all, "jewelery")).toHaveLength(1);
    expect(totalsForItems(filterItemsByModule(all, "food"))).toEqual({
      subtotal: 360,
      totalTax: 18,
      itemCount: 1,
    });
  });

  it("partitions wishlist IDs cleanly across clothing, jewelery, and food", () => {
    const state = {
      items: ["cloth-1", "jewel-1", "food-1"],
      modules: { "cloth-1": "clothing" as const },
      cachedProducts: {
        "jewel-1": { vertical: "JEWELERY" },
        "food-1": { vertical: "FOOD" },
      },
    };

    expect(resolveWishlistModule("food-1", state.modules, state.cachedProducts)).toBe("food");
    expect(selectWishlistIds(state, "food")).toEqual(["food-1"]);
    expect(selectWishlistIds(state, "clothing")).toEqual(["cloth-1"]);
    expect(selectWishlistIds(state, "jewelery")).toEqual(["jewel-1"]);
  });

  it("classifies food orders distinctly from clothing and jewelery orders", () => {
    const foodOrder = {
      _id: "o-food",
      items: [
        {
          productId: {
            _id: "dish-1",
            vertical: "FOOD",
            foodDetails: { dietaryType: "VEG", prepTimeMinutes: 20 },
          },
          quantity: 1,
          price: 220,
        },
      ],
    };

    expect(isFoodProduct(foodOrder.items[0].productId)).toBe(true);
    expect(resolveOrderItemModule(foodOrder.items[0])).toBe("food");
    expect(orderHasModule(foodOrder, "food")).toBe(true);
    expect(orderHasModule(foodOrder, "clothing")).toBe(false);
    expect(orderHasModule(foodOrder, "jewelery")).toBe(false);
  });

  it("renders DietaryBadge with veg label and prep time", () => {
    renderWithProviders(
      <DietaryBadge dietaryType="VEG" spiceLevel="MILD" prepTimeMinutes={25} showLabel />,
    );
    expect(screen.getByText("Pure Veg")).toBeInTheDocument();
    expect(screen.getByText("25m")).toBeInTheDocument();
    expect(screen.getByText(/mild/i)).toBeInTheDocument();
  });

  it("renders FoodDishCard with inline ADD -> quantity stepper transition", async () => {
    const dish: FoodDish = {
      id: "dish-99",
      slug: "paneer-handi",
      title: "Paneer Handi Biryani",
      description: "Slow cooked dum paneer biryani with mint raita",
      price: 249,
      originalPrice: 299,
      discountPercent: 17,
      image: "",
      images: [],
      category: "Biryani",
      dietaryType: "VEG",
      spiceLevel: "MEDIUM",
      prepTimeMinutes: 20,
      allergens: ["Dairy"],
      isPerishable: true,
      variants: [{ size: "Full", color: "Regular", stock: 25, sku: "F-BIR-249" }],
      defaultSku: "F-BIR-249",
      totalStock: 25,
      rating: 4.6,
      reviewCount: 12,
      kitchen: {
        id: "kitchen-1",
        name: "Buxar Rasoi",
        cuisines: ["North Indian"],
        isOpen: true,
      },
      _raw: {
        _id: "dish-99",
        title: "Paneer Handi Biryani",
        slug: "paneer-handi",
        description: "Slow cooked dum paneer biryani with mint raita",
        brand: "Buxar Rasoi",
        category: "Biryani",
        price: 249,
        originalPrice: 299,
        currency: "INR",
        isGstApplicable: false,
        gstPercentage: 0,
        images: [],
        sellerId: "seller-food-1",
        storeId: { _id: "kitchen-1", name: "Buxar Rasoi" },
        vertical: "FOOD",
        foodDetails: { dietaryType: "VEG", prepTimeMinutes: 20 },
        variants: [{ size: "Full", color: "Regular", stock: 25, sku: "F-BIR-249" }],
        totalStock: 25,
        isActive: true,
        isDeleted: false,
        createdAt: "",
        updatedAt: "",
      },
    };

    renderWithProviders(<FoodDishCard dish={dish} />);

    const addBtn = screen.getByRole("button", { name: /add/i });
    expect(addBtn).toBeInTheDocument();
    fireEvent.click(addBtn);

    expect(
      await screen.findByRole("button", { name: /decrease quantity/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("opens 3-way vertical selector in ModuleSwitcherButton and respects verticalSettings toggles", () => {
    renderWithProviders(<ModuleSwitcherButton />);
    const trigger = screen.getByRole("button", { name: /switch store/i });
    fireEvent.click(trigger);

    expect(screen.getByRole("menuitem", { name: /clothing/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /jewelry/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /food/i })).toBeInTheDocument();
  });
});
