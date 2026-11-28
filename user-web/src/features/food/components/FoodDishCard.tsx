import React, { useMemo, useState } from "react";
import { Heart, Minus, Plus, Star, UtensilsCrossed } from "lucide-react";
import { useNavigate } from "react-router-dom";
import * as Haptics from "@/lib/haptics";
import { APP_CURRENCY } from "@/src/constants";
import { useCartStore } from "@/src/features/common/cart/store/cartStore";
import { useWishlistStore } from "@/src/features/common/wishlist/store/wishlistStore";
import { useFoodColors } from "../hooks/useFoodColors";
import { DietaryBadge } from "./DietaryBadge";
import type { FoodDish } from "../api/food.api";

interface FoodDishCardProps {
  dish: FoodDish;
  variant?: "grid" | "menuRow";
}

/**
 * Swiggy + Zomato styled Dish Card with inline ADD / - qty + tray stepper.
 */
export const FoodDishCard: React.FC<FoodDishCardProps> = ({
  dish,
  variant = "grid",
}) => {
  const colors = useFoodColors();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const items = useCartStore((s) => s.items);
  const addItem = useCartStore((s) => s.addItem);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);

  const wishlistItems = useWishlistStore((s) => s.items);
  const toggleWishlist = useWishlistStore((s) => s.toggleItem);
  const wishlisted = wishlistItems.includes(dish.id);

  // Sum or match the dish in Tray (default SKU or any SKU of same product)
  const matchingLines = useMemo(
    () =>
      items.filter(
        (line) =>
          (line.module ?? "clothing") === "food" &&
          String(
            typeof line.productId === "object"
              ? (line.productId as any)?._id
              : line.productId,
          ) === dish.id,
      ),
    [items, dish.id],
  );
  const primaryLine = matchingLines[0];
  const qtyInTray = matchingLines.reduce((sum, l) => sum + (l.quantity || 0), 0);
  const isKitchenClosed = dish.kitchen?.isOpen === false;
  const isSoldOut = dish.totalStock <= 0;

  const openDetail = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    navigate(`/food/dish/${encodeURIComponent(dish.slug || dish.id)}`);
  };

  const handleAdd = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (busy || isSoldOut || isKitchenClosed) return;
    setBusy(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      await addItem(dish._raw, dish.defaultSku, 1, "food");
    } finally {
      setBusy(false);
    }
  };

  const handleChangeQty = async (e: React.MouseEvent, delta: number) => {
    e.stopPropagation();
    if (!primaryLine || busy) return;
    setBusy(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      const next = primaryLine.quantity + delta;
      if (next <= 0) {
        await removeItem(primaryLine.sku);
      } else {
        await updateQuantity(primaryLine.sku, next);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleWishlist = (e: React.MouseEvent) => {
    e.stopPropagation();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    void toggleWishlist(dish.id, dish._raw, "food");
  };

  const renderStepper = () => {
    if (isKitchenClosed) {
      return (
        <span
          className="inline-flex h-8 items-center rounded-xl border px-3 text-[11px] font-bold"
          style={{
            borderColor: colors.border,
            color: colors.mutedText,
            backgroundColor: colors.subtleBg,
          }}
        >
          Closed
        </span>
      );
    }
    if (isSoldOut) {
      return (
        <span
          className="inline-flex h-8 items-center rounded-xl border px-3 text-[11px] font-bold"
          style={{
            borderColor: colors.border,
            color: colors.mutedText,
            backgroundColor: colors.subtleBg,
          }}
        >
          Sold Out
        </span>
      );
    }
    if (qtyInTray > 0) {
      return (
        <div
          className="inline-flex h-8 items-center overflow-hidden rounded-xl border shadow-sm"
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.primary,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            disabled={busy}
            aria-label={`Decrease quantity of ${dish.title}`}
            onClick={(e) => handleChangeQty(e, -1)}
            className="flex h-full w-7 cursor-pointer items-center justify-center transition-colors hover:opacity-80"
            style={{ color: colors.primary }}
          >
            <Minus size={13} strokeWidth={2.5} />
          </button>
          <span
            className="min-w-6 text-center text-xs font-extrabold"
            style={{ color: colors.primary }}
          >
            {qtyInTray}
          </span>
          <button
            type="button"
            disabled={busy}
            aria-label={`Increase quantity of ${dish.title}`}
            onClick={(e) => handleChangeQty(e, 1)}
            className="flex h-full w-7 cursor-pointer items-center justify-center transition-colors hover:opacity-80"
            style={{ color: colors.primary }}
          >
            <Plus size={13} strokeWidth={2.5} />
          </button>
        </div>
      );
    }
    return (
      <button
        type="button"
        disabled={busy}
        onClick={handleAdd}
        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border px-4 text-xs font-extrabold tracking-wide uppercase shadow-sm transition-transform active:scale-95"
        style={{
          backgroundColor: colors.surface,
          borderColor: colors.primary,
          color: colors.primary,
        }}
      >
        <Plus size={13} strokeWidth={2.5} />
        ADD
      </button>
    );
  };

  if (variant === "menuRow") {
    return (
      <article
        className="flex items-start justify-between gap-4 rounded-2xl border p-4 transition-all hover:shadow-sm"
        style={{
          backgroundColor: colors.surface,
          borderColor: colors.border,
        }}
      >
        <div className="min-w-0 flex-1">
          <DietaryBadge
            dietaryType={dish.dietaryType}
            spiceLevel={dish.spiceLevel}
            prepTimeMinutes={dish.prepTimeMinutes}
          />
          <button
            type="button"
            onClick={openDetail}
            className="mt-2 block w-full cursor-pointer text-left"
          >
            <h3
              className="line-clamp-2 text-[15px] leading-snug font-bold hover:underline"
              style={{ color: colors.ink }}
            >
              {dish.title}
            </h3>
          </button>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-[15px] font-extrabold" style={{ color: colors.ink }}>
              {APP_CURRENCY}
              {dish.price.toLocaleString("en-IN")}
            </span>
            {dish.originalPrice && (
              <span
                className="text-xs line-through"
                style={{ color: colors.mutedText }}
              >
                {APP_CURRENCY}
                {dish.originalPrice.toLocaleString("en-IN")}
              </span>
            )}
            {dish.discountPercent > 0 && (
              <span
                className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                style={{
                  backgroundColor: colors.orangeTint,
                  color: colors.orange,
                }}
              >
                {dish.discountPercent}% OFF
              </span>
            )}
          </div>
          {dish.servingSize && (
            <p className="mt-1 text-[11px] font-medium" style={{ color: colors.mutedText }}>
              Serves: {dish.servingSize}
              {dish.calories ? ` · ${dish.calories} kcal` : ""}
            </p>
          )}
          {dish.description && (
            <p
              className="mt-1.5 line-clamp-2 text-xs leading-relaxed"
              style={{ color: colors.mutedText }}
            >
              {dish.description}
            </p>
          )}
        </div>

        <div className="relative flex w-28 shrink-0 flex-col items-center">
          <div
            className="relative h-24 w-28 overflow-hidden rounded-2xl border"
            style={{
              backgroundColor: colors.cardMuted,
              borderColor: colors.border,
            }}
          >
            <button
              type="button"
              onClick={openDetail}
              aria-label={`View ${dish.title}`}
              className="block h-full w-full cursor-pointer"
            >
              {dish.image ? (
                <img
                  src={dish.image}
                  alt={dish.title}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <UtensilsCrossed size={24} color={colors.orange} />
                </div>
              )}
            </button>
            <button
              type="button"
              onClick={handleToggleWishlist}
              aria-label={wishlisted ? "Remove dish from saved" : "Save dish"}
              className="absolute top-1.5 right-1.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full shadow"
              style={{ backgroundColor: "rgba(255,255,255,0.92)" }}
            >
              <Heart
                size={13}
                color={wishlisted ? colors.primary : "#282C3F"}
                fill={wishlisted ? colors.primary : "none"}
              />
            </button>
          </div>
          <div className="-mt-3.5 z-10">{renderStepper()}</div>
        </div>
      </article>
    );
  }

  return (
    <article
      className="group flex flex-col overflow-hidden rounded-2xl border transition-all hover:-translate-y-0.5 hover:shadow-md"
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
      }}
    >
      <div
        className="relative aspect-[4/3] w-full overflow-hidden"
        style={{ backgroundColor: colors.cardMuted }}
      >
        <button
          type="button"
          onClick={openDetail}
          aria-label={`View ${dish.title}`}
          className="block h-full w-full cursor-pointer"
        >
          {dish.image ? (
            <img
              src={dish.image}
              alt={dish.title}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <UtensilsCrossed size={32} color={colors.orange} />
            </div>
          )}
        </button>

        {dish.discountPercent > 0 && (
          <div
            className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-lg px-2 py-0.5 text-[11px] font-extrabold shadow"
            style={{
              backgroundColor: colors.primary,
              color: colors.onPrimary,
            }}
          >
            {dish.discountPercent}% OFF
          </div>
        )}

        {dish.rating > 0 && (
          <div
            className="pointer-events-none absolute bottom-2.5 right-2.5 flex items-center gap-0.5 rounded-lg px-2 py-0.5 text-[11px] font-bold text-white shadow"
            style={{ backgroundColor: colors.ratingGreen }}
          >
            <Star size={10} fill="#FFFFFF" color="#FFFFFF" />
            <span>{dish.rating.toFixed(1)}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleToggleWishlist}
          aria-label={wishlisted ? "Remove from saved dishes" : "Save dish"}
          className="absolute top-2.5 right-2.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full shadow"
          style={{ backgroundColor: "rgba(255,255,255,0.92)" }}
        >
          <Heart
            size={15}
            color={wishlisted ? colors.primary : "#282C3F"}
            fill={wishlisted ? colors.primary : "none"}
          />
        </button>
      </div>

      <div className="flex flex-1 flex-col justify-between p-3.5">
        <div>
          <DietaryBadge
            dietaryType={dish.dietaryType}
            spiceLevel={dish.spiceLevel}
            prepTimeMinutes={dish.prepTimeMinutes}
            compact
          />
          <button
            type="button"
            onClick={openDetail}
            className="mt-2 block w-full cursor-pointer text-left"
          >
            <h3
              className="line-clamp-1 text-[15px] font-bold hover:underline"
              style={{ color: colors.ink }}
            >
              {dish.title}
            </h3>
          </button>
          {dish.kitchen?.name && (
            <p
              className="mt-0.5 line-clamp-1 text-xs font-medium"
              style={{ color: colors.mutedText }}
            >
              {dish.kitchen.name}
            </p>
          )}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span
              className="text-base font-extrabold"
              style={{ color: colors.ink }}
            >
              {APP_CURRENCY}
              {dish.price.toLocaleString("en-IN")}
            </span>
            {dish.originalPrice && (
              <span
                className="ml-1.5 text-xs line-through"
                style={{ color: colors.mutedText }}
              >
                {APP_CURRENCY}
                {dish.originalPrice.toLocaleString("en-IN")}
              </span>
            )}
          </div>
          {renderStepper()}
        </div>
      </div>
    </article>
  );
};
