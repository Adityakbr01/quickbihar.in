import React, { useEffect, useMemo } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Minus,
  Plus,
  ShoppingBag,
  Store,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import * as Haptics from "@/lib/haptics";
import { APP_CURRENCY } from "@/src/constants";
import { goBack } from "@/src/utils/navigation";
import {
  filterItemsByModule,
  totalsForItems,
  useCartStore,
  type CartItem,
} from "@/src/features/common/cart/store/cartStore";
import { useAuthStore } from "@/src/features/common/auth/store/authStore";
import CouponInput from "@/src/features/common/cart/components/CouponInput";
import { trackBeginCheckout } from "@/src/analytics/googleAnalytics";
import { useFoodColors } from "../hooks/useFoodColors";
import { DietaryBadge } from "../components/DietaryBadge";

export default function FoodCartScreen() {
  const colors = useFoodColors();
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const {
    items: allItems,
    appliedCoupons = [],
    updateQuantity,
    removeItem,
    fetchCart,
  } = useCartStore();

  useEffect(() => {
    if (isAuthenticated) {
      void fetchCart();
    }
  }, [isAuthenticated, fetchCart]);

  const items = useMemo(
    () => filterItemsByModule(allItems, "food"),
    [allItems],
  );

  const groupedByKitchen = useMemo(() => {
    const groups = new Map<string, { kitchenName: string; lines: CartItem[] }>();
    for (const item of items) {
      const storeId =
        typeof item.storeId === "object"
          ? String((item.storeId as any)?._id || "kitchen")
          : String(item.storeId || "kitchen");
      const storeName =
        item.storeName ||
        (typeof item.storeId === "object" ? (item.storeId as any)?.name : "") ||
        "Partner Kitchen";
      if (!groups.has(storeId)) {
        groups.set(storeId, { kitchenName: storeName, lines: [] });
      }
      groups.get(storeId)!.lines.push(item);
    }
    return Array.from(groups.entries());
  }, [items]);

  const { subtotal, totalTax } = useMemo(() => totalsForItems(items), [items]);
  const couponDiscount = useMemo(() => {
    const foodSkus = new Set(items.map((i) => i.sku));
    return appliedCoupons.reduce((sum, c) => {
      const coversFood =
        !c.appliedItems?.length ||
        c.appliedItems.some((m) => foodSkus.has(m.sku));
      return coversFood ? sum + (c.appliedDiscount || 0) : sum;
    }, 0);
  }, [appliedCoupons, items]);

  const estimatedToPay = Math.max(0, Math.round(subtotal - couponDiscount));
  const isMultiKitchen = groupedByKitchen.length > 1;

  const proceedToCheckout = () => {
    if (items.length === 0) return;
    if (!isAuthenticated) {
      navigate("/food/auth/sign-in", {
        state: { returnTo: "/food/checkout" },
      });
      return;
    }
    trackBeginCheckout(items);
    navigate("/food/checkout");
  };

  return (
    <div
      className="min-h-screen pb-36 md:pb-28"
      style={{ backgroundColor: colors.background }}
    >
      <div className="mx-auto max-w-[840px] px-4 py-5 md:px-6 md:py-7">
        <div className="mb-5 flex items-center gap-3">
          <button
            type="button"
            onClick={() => goBack(navigate, "/food")}
            aria-label="Back to Food"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border"
            style={{
              borderColor: colors.border,
              backgroundColor: colors.surface,
              color: colors.ink,
            }}
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 className="text-xl font-black tracking-tight" style={{ color: colors.ink }}>
              Your Food Tray
            </h1>
            <p className="text-xs" style={{ color: colors.mutedText }}>
              {items.length > 0
                ? `${items.reduce((s, i) => s + i.quantity, 0)} items across ${groupedByKitchen.length} ${groupedByKitchen.length === 1 ? "kitchen" : "kitchens"}`
                : "Fresh meals from local Bihar kitchens"}
            </p>
          </div>
        </div>

        {items.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center rounded-3xl border px-6 py-16 text-center"
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
          >
            <span
              className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl"
              style={{ backgroundColor: colors.orangeTint, color: colors.orange }}
            >
              <ShoppingBag size={30} />
            </span>
            <h2 className="text-lg font-extrabold" style={{ color: colors.ink }}>
              Your Food Tray is empty
            </h2>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed" style={{ color: colors.mutedText }}>
              Add freshly prepared thalis, biryani, snacks &amp; drinks from
              kitchens near you.
            </p>
            <button
              type="button"
              onClick={() => navigate("/food/kitchens")}
              className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold shadow-sm"
              style={{
                backgroundColor: colors.primary,
                color: colors.onPrimary,
              }}
            >
              Browse Kitchens
              <ArrowRight size={15} />
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {isMultiKitchen && (
              <div
                className="flex items-start gap-2.5 rounded-2xl border p-3.5 text-xs"
                style={{
                  backgroundColor: colors.orangeTint,
                  borderColor: `${colors.orange}55`,
                  color: colors.ink,
                }}
              >
                <Store size={16} color={colors.orange} className="mt-0.5 shrink-0" />
                <div>
                  <span className="font-bold">Multi-Kitchen Tray Active:</span>{" "}
                  Your dishes from {groupedByKitchen.length} kitchens will be
                  prepared simultaneously and arrive as separate sealed orders
                  with per-kitchen packaging &amp; delivery calculated at checkout.
                </div>
              </div>
            )}

            {groupedByKitchen.map(([kitchenId, group]) => (
              <div
                key={kitchenId}
                className="overflow-hidden rounded-2xl border"
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
              >
                <div
                  className="flex items-center justify-between border-b px-4 py-3"
                  style={{
                    backgroundColor: colors.cardMuted,
                    borderColor: colors.border,
                  }}
                >
                  <button
                    type="button"
                    onClick={() =>
                      kitchenId !== "kitchen" &&
                      navigate(`/food/kitchen/${kitchenId}`)
                    }
                    className="flex cursor-pointer items-center gap-2 text-left"
                  >
                    <Store size={15} color={colors.primary} />
                    <span className="text-sm font-extrabold" style={{ color: colors.ink }}>
                      {group.kitchenName}
                    </span>
                  </button>
                  <span
                    className="inline-flex items-center gap-1 text-[11px] font-semibold"
                    style={{ color: colors.mutedText }}
                  >
                    <Clock size={12} color={colors.orange} />
                    {group.lines[0]?.prepTimeMinutes
                      ? `~${group.lines[0].prepTimeMinutes}m prep`
                      : "Freshly cooked"}
                  </span>
                </div>

                <div className="divide-y" style={{ borderColor: colors.border }}>
                  {group.lines.map((line) => (
                    <div
                      key={line.sku}
                      className="flex items-center justify-between gap-3 p-4"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div
                          className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border"
                          style={{
                            borderColor: colors.border,
                            backgroundColor: colors.cardMuted,
                          }}
                        >
                          {line.image ? (
                            <img
                              src={line.image}
                              alt={line.productTitle || "Dish"}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center">
                              <UtensilsCrossed size={20} color={colors.orange} />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <DietaryBadge
                            dietaryType={line.dietaryType}
                            compact
                          />
                          <p
                            className="mt-1 line-clamp-1 text-sm font-bold"
                            style={{ color: colors.ink }}
                          >
                            {line.productTitle}
                          </p>
                          {(line.selectedSize || line.selectedColor) && (
                            <p className="text-[11px]" style={{ color: colors.mutedText }}>
                              {[line.selectedSize, line.selectedColor]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          )}
                          <p className="mt-1 text-sm font-extrabold" style={{ color: colors.ink }}>
                            {APP_CURRENCY}
                            {((line.price || 0) * line.quantity).toLocaleString("en-IN")}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <div
                          className="inline-flex h-8 items-center rounded-xl border"
                          style={{
                            borderColor: colors.primary,
                            backgroundColor: colors.surface,
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                              if (line.quantity <= 1) {
                                void removeItem(line.sku);
                              } else {
                                void updateQuantity(line.sku, line.quantity - 1);
                              }
                            }}
                            aria-label="Decrease quantity"
                            className="flex h-full w-7 cursor-pointer items-center justify-center"
                            style={{ color: colors.primary }}
                          >
                            <Minus size={13} />
                          </button>
                          <span
                            className="min-w-6 text-center text-xs font-extrabold"
                            style={{ color: colors.primary }}
                          >
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                              void updateQuantity(line.sku, line.quantity + 1);
                            }}
                            aria-label="Increase quantity"
                            className="flex h-full w-7 cursor-pointer items-center justify-center"
                            style={{ color: colors.primary }}
                          >
                            <Plus size={13} />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => void removeItem(line.sku)}
                          aria-label={`Remove ${line.productTitle}`}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border"
                          style={{
                            borderColor: colors.border,
                            color: colors.mutedText,
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            <CouponInput module="food" />

            {/* Bill Summary Card */}
            <div
              className="rounded-2xl border p-4 sm:p-5"
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
              }}
            >
              <h2 className="mb-3 text-sm font-black uppercase tracking-wider" style={{ color: colors.ink }}>
                Bill Summary
              </h2>
              <div className="flex flex-col gap-2 text-sm">
                <div className="flex justify-between">
                  <span style={{ color: colors.mutedText }}>Item Total</span>
                  <span className="font-bold" style={{ color: colors.ink }}>
                    {APP_CURRENCY}
                    {Math.round(subtotal).toLocaleString("en-IN")}
                  </span>
                </div>
                {totalTax > 0 && (
                  <div className="flex justify-between text-xs">
                    <span style={{ color: colors.mutedText }}>Included GST</span>
                    <span style={{ color: colors.mutedText }}>
                      {APP_CURRENCY}
                      {Math.round(totalTax).toLocaleString("en-IN")}
                    </span>
                  </div>
                )}
                {couponDiscount > 0 && (
                  <div className="flex justify-between font-bold" style={{ color: colors.vegGreen }}>
                    <span>Coupon Savings</span>
                    <span>-{APP_CURRENCY}{Math.round(couponDiscount).toLocaleString("en-IN")}</span>
                  </div>
                )}
                <div className="flex justify-between text-xs">
                  <span style={{ color: colors.mutedText }}>
                    Packaging &amp; Delivery Fee
                  </span>
                  <span className="font-semibold" style={{ color: colors.orange }}>
                    Calculated at checkout
                  </span>
                </div>
                <div
                  className="mt-1 flex justify-between border-t pt-3 text-base font-black"
                  style={{ borderColor: colors.border, color: colors.ink }}
                >
                  <span>Subtotal Estimate</span>
                  <span>
                    {APP_CURRENCY}
                    {estimatedToPay.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {items.length > 0 && (
        <div
          className="fixed right-0 bottom-[60px] left-0 z-40 border-t px-4 py-3 md:bottom-0"
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
          }}
        >
          <div className="mx-auto flex max-w-[840px] items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: colors.mutedText }}>
                Item Subtotal
              </p>
              <p className="text-lg font-black" style={{ color: colors.ink }}>
                {APP_CURRENCY}
                {estimatedToPay.toLocaleString("en-IN")}
              </p>
            </div>
            <button
              type="button"
              onClick={proceedToCheckout}
              className="inline-flex h-12 flex-1 max-w-xs cursor-pointer items-center justify-center gap-2 rounded-2xl px-6 text-sm font-extrabold shadow-md"
              style={{
                backgroundColor: colors.primary,
                color: colors.onPrimary,
              }}
            >
              Proceed to Checkout
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
