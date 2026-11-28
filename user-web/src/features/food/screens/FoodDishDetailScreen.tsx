import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Clock,
  Heart,
  Minus,
  Plus,
  Share2,
  ShieldAlert,
  Star,
  Store,
  ThumbsUp,
  UtensilsCrossed,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import * as Haptics from "@/lib/haptics";
import { APP_CURRENCY } from "@/src/constants";
import { goBack, useRouteParams } from "@/src/utils/navigation";
import { getCanonicalUrl } from "@/src/seo/site";
import { trackViewItem } from "@/src/analytics/googleAnalytics";
import { useModuleTheme } from "@/src/theme/useModuleTheme";
import { useCartStore } from "@/src/features/common/cart/store/cartStore";
import { useWishlistStore } from "@/src/features/common/wishlist/store/wishlistStore";
import {
  useCreateProductReview,
  useProductReviews,
  useVoteHelpfulReview,
} from "@/src/features/clothing/product/hooks/useProducts";
import { WriteReviewModal } from "@/src/features/clothing/product/components/modals/WriteReviewModal";
import ShareSheet from "@/src/components/common/ShareSheet";
import { useFoodColors } from "../hooks/useFoodColors";
import { useFoodDish, useSimilarFood } from "../hooks/useFoodCatalog";
import { DietaryBadge } from "../components/DietaryBadge";
import { FoodDishCard } from "../components/FoodDishCard";

export default function FoodDishDetailScreen() {
  const colors = useFoodColors();
  const foodTheme = useModuleTheme("food");
  const navigate = useNavigate();
  const { id } = useRouteParams<{ id?: string }>();
  const dishParam = String(id || "");

  const { data: dish, isLoading } = useFoodDish(dishParam);
  const resolvedProductId = dish?.id || "";
  const { data: similarDishes = [] } = useSimilarFood(resolvedProductId, 8);
  const { data: reviewsData } = useProductReviews(resolvedProductId);
  const createReview = useCreateProductReview(resolvedProductId);
  const voteHelpful = useVoteHelpfulReview(resolvedProductId);

  const items = useCartStore((s) => s.items);
  const addItem = useCartStore((s) => s.addItem);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);

  const wishlistItems = useWishlistStore((s) => s.items);
  const toggleWishlist = useWishlistStore((s) => s.toggleItem);

  const [selectedSku, setSelectedSku] = useState<string>("");
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const activeVariant = useMemo(() => {
    if (!dish) return undefined;
    if (selectedSku) {
      return dish.variants.find((v) => v.sku === selectedSku) || dish.variants[0];
    }
    return dish.variants.find((v) => v.stock > 0) || dish.variants[0];
  }, [dish, selectedSku]);

  const effectiveSku = activeVariant?.sku || dish?.defaultSku || "";

  const trayLine = useMemo(
    () =>
      items.find(
        (l) => (l.module ?? "clothing") === "food" && l.sku === effectiveSku,
      ),
    [items, effectiveSku],
  );

  const viewedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!dish?.id || viewedRef.current === dish.id) return;
    viewedRef.current = dish.id;
    trackViewItem(dish._raw);
  }, [dish]);

  if (isLoading) {
    return (
      <div
        className="flex min-h-screen items-center justify-center"
        style={{ backgroundColor: colors.background }}
      >
        <div
          className="h-8 w-8 animate-spin rounded-full border-2 border-t-transparent"
          style={{ borderColor: colors.primary }}
        />
      </div>
    );
  }

  if (!dish) {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center px-4 text-center"
        style={{ backgroundColor: colors.background }}
      >
        <UtensilsCrossed size={38} color={colors.orange} className="mb-3" />
        <h1 className="text-lg font-extrabold" style={{ color: colors.ink }}>
          Dish not found
        </h1>
        <button
          type="button"
          onClick={() => navigate("/food")}
          className="mt-4 cursor-pointer rounded-xl px-5 py-2.5 text-sm font-bold"
          style={{ backgroundColor: colors.primary, color: colors.onPrimary }}
        >
          Back to Food Menu
        </button>
      </div>
    );
  }

  const wishlisted = wishlistItems.includes(dish.id);
  const stockCount = activeVariant ? Number(activeVariant.stock || 0) : dish.totalStock;
  const isKitchenClosed = dish.kitchen?.isOpen === false;
  const shareUrl = getCanonicalUrl(`/food/dish/${dish.slug || dish.id}`);
  const reviews = reviewsData?.reviews || [];
  const averageRating = reviewsData?.stats?.averageRating || dish.rating || 0;
  const totalReviews = reviewsData?.stats?.totalReviews || dish.reviewCount || 0;

  const handleAdd = async () => {
    if (busy || stockCount <= 0 || isKitchenClosed) return;
    setBusy(true);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      await addItem(dish._raw, effectiveSku, 1, "food");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="min-h-screen pb-32 md:pb-24"
      style={{ backgroundColor: colors.background }}
    >
      <div className="mx-auto max-w-[1040px] px-4 py-5 md:px-6 md:py-7">
        {/* Top bar */}
        <div className="mb-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => goBack(navigate, "/food")}
            aria-label="Go back"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border"
            style={{
              borderColor: colors.border,
              backgroundColor: colors.surface,
              color: colors.ink,
            }}
          >
            <ArrowLeft size={18} />
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                void toggleWishlist(dish.id, dish._raw, "food")
              }
              aria-label={wishlisted ? "Remove saved dish" : "Save dish"}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border"
              style={{
                borderColor: colors.border,
                backgroundColor: colors.surface,
              }}
            >
              <Heart
                size={17}
                color={wishlisted ? colors.primary : colors.ink}
                fill={wishlisted ? colors.primary : "none"}
              />
            </button>

            <button
              type="button"
              onClick={() => setShareOpen(true)}
              aria-label="Share dish"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border"
              style={{
                borderColor: colors.border,
                backgroundColor: colors.surface,
                color: colors.ink,
              }}
            >
              <Share2 size={17} />
            </button>
          </div>
        </div>

        {/* Hero Split */}
        <div className="grid gap-6 md:grid-cols-[1.05fr_1fr]">
          {/* Image Gallery */}
          <div className="flex flex-col gap-3">
            <div
              className="relative aspect-[4/3] overflow-hidden rounded-3xl border"
              style={{
                backgroundColor: colors.cardMuted,
                borderColor: colors.border,
              }}
            >
              {dish.images[activeImageIdx] ? (
                <img
                  src={dish.images[activeImageIdx]}
                  alt={dish.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <UtensilsCrossed size={48} color={colors.orange} />
                </div>
              )}
              {dish.discountPercent > 0 && (
                <span
                  className="absolute top-3 left-3 rounded-xl px-2.5 py-1 text-xs font-black shadow"
                  style={{
                    backgroundColor: colors.primary,
                    color: colors.onPrimary,
                  }}
                >
                  {dish.discountPercent}% OFF
                </span>
              )}
            </div>

            {dish.images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {dish.images.map((url, idx) => (
                  <button
                    key={url + idx}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className="h-16 w-20 shrink-0 cursor-pointer overflow-hidden rounded-xl border-2"
                    style={{
                      borderColor:
                        idx === activeImageIdx ? colors.primary : colors.border,
                    }}
                  >
                    <img
                      src={url}
                      alt={`${dish.title} ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info & Action Panel */}
          <div
            className="flex flex-col justify-between gap-5 rounded-3xl border p-5 sm:p-6"
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
          >
            <div>
              <DietaryBadge
                dietaryType={dish.dietaryType}
                spiceLevel={dish.spiceLevel}
                prepTimeMinutes={dish.prepTimeMinutes}
                showLabel
              />

              <h1
                className="mt-3 text-2xl font-black tracking-tight sm:text-3xl"
                style={{ color: colors.ink }}
              >
                {dish.title}
              </h1>

              {dish.kitchen && (
                <button
                  type="button"
                  onClick={() => navigate(`/food/kitchen/${dish.kitchen!.id}`)}
                  className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors hover:opacity-90"
                  style={{
                    backgroundColor: colors.orangeTint,
                    borderColor: `${colors.orange}44`,
                    color: colors.ink,
                  }}
                >
                  <Store size={13} color={colors.orange} />
                  <span>{dish.kitchen.name}</span>
                  <span style={{ color: colors.primary }}>· View Menu →</span>
                </button>
              )}

              <div className="mt-4 flex items-baseline gap-2.5">
                <span className="text-2xl font-black" style={{ color: colors.ink }}>
                  {APP_CURRENCY}
                  {dish.price.toLocaleString("en-IN")}
                </span>
                {dish.originalPrice && (
                  <span
                    className="text-sm line-through"
                    style={{ color: colors.mutedText }}
                  >
                    {APP_CURRENCY}
                    {dish.originalPrice.toLocaleString("en-IN")}
                  </span>
                )}
              </div>

              {totalReviews > 0 && (
                <div className="mt-2 flex items-center gap-2 text-xs">
                  <span
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-bold text-white"
                    style={{ backgroundColor: colors.ratingGreen }}
                  >
                    <Star size={11} fill="#FFFFFF" color="#FFFFFF" />
                    {averageRating.toFixed(1)}
                  </span>
                  <span style={{ color: colors.mutedText }}>
                    {totalReviews} {totalReviews === 1 ? "review" : "reviews"}
                  </span>
                </div>
              )}

              {dish.description && (
                <p
                  className="mt-4 text-sm leading-relaxed"
                  style={{ color: colors.mutedText }}
                >
                  {dish.description}
                </p>
              )}

              {/* Portion / Variant Selector */}
              {dish.variants.length > 1 && (
                <div className="mt-5">
                  <p
                    className="mb-2 text-xs font-extrabold uppercase tracking-wider"
                    style={{ color: colors.ink }}
                  >
                    Select Portion / Option
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {dish.variants.map((v) => {
                      const active = v.sku === effectiveSku;
                      const out = Number(v.stock || 0) <= 0;
                      const label =
                        [v.size, v.color].filter(Boolean).join(" · ") || v.sku;
                      return (
                        <button
                          key={v.sku}
                          type="button"
                          disabled={out}
                          onClick={() => setSelectedSku(v.sku)}
                          className="cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-45"
                          style={{
                            backgroundColor: active
                              ? `${colors.primary}15`
                              : colors.subtleBg,
                            borderColor: active ? colors.primary : colors.border,
                            color: active ? colors.primary : colors.ink,
                          }}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Dish Metadata */}
              <div
                className="mt-5 grid grid-cols-2 gap-2.5 rounded-2xl border p-3.5 text-xs"
                style={{
                  backgroundColor: colors.cardMuted,
                  borderColor: colors.border,
                }}
              >
                {dish.prepTimeMinutes > 0 && (
                  <div className="flex items-center gap-1.5">
                    <Clock size={14} color={colors.orange} />
                    <span style={{ color: colors.ink }}>
                      Prep: <strong>{dish.prepTimeMinutes} mins</strong>
                    </span>
                  </div>
                )}
                {dish.servingSize && (
                  <div style={{ color: colors.ink }}>
                    Serving: <strong>{dish.servingSize}</strong>
                  </div>
                )}
                {dish.calories && (
                  <div style={{ color: colors.ink }}>
                    Calories: <strong>{dish.calories} kcal</strong>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <ShieldAlert size={14} color={colors.mutedText} />
                  <span style={{ color: colors.mutedText }}>
                    {dish.isPerishable ? "Fresh / Non-returnable" : "Sealed Pack"}
                  </span>
                </div>
              </div>

              {dish.allergens.length > 0 && (
                <p className="mt-3 text-xs" style={{ color: colors.mutedText }}>
                  <strong style={{ color: colors.ink }}>Allergens:</strong>{" "}
                  {dish.allergens.join(", ")}
                </p>
              )}
            </div>

            {/* Add / Stepper Action */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {isKitchenClosed ? (
                <div
                  className="flex h-12 w-full items-center justify-center rounded-2xl border text-sm font-bold"
                  style={{
                    borderColor: colors.border,
                    backgroundColor: colors.subtleBg,
                    color: colors.mutedText,
                  }}
                >
                  Kitchen Currently Closed
                </div>
              ) : stockCount <= 0 ? (
                <div
                  className="flex h-12 w-full items-center justify-center rounded-2xl border text-sm font-bold"
                  style={{
                    borderColor: colors.border,
                    backgroundColor: colors.subtleBg,
                    color: colors.mutedText,
                  }}
                >
                  Sold Out Right Now
                </div>
              ) : trayLine ? (
                <div className="flex w-full items-center gap-3">
                  <div
                    className="flex h-12 items-center rounded-2xl border px-2"
                    style={{
                      borderColor: colors.primary,
                      backgroundColor: colors.surface,
                    }}
                  >
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (trayLine.quantity <= 1) {
                          void removeItem(trayLine.sku);
                        } else {
                          void updateQuantity(trayLine.sku, trayLine.quantity - 1);
                        }
                      }}
                      aria-label="Decrease quantity"
                      className="flex h-9 w-9 cursor-pointer items-center justify-center"
                      style={{ color: colors.primary }}
                    >
                      <Minus size={16} />
                    </button>
                    <span
                      className="min-w-9 text-center text-base font-black"
                      style={{ color: colors.primary }}
                    >
                      {trayLine.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void updateQuantity(trayLine.sku, trayLine.quantity + 1)
                      }
                      aria-label="Increase quantity"
                      className="flex h-9 w-9 cursor-pointer items-center justify-center"
                      style={{ color: colors.primary }}
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate("/food/cart")}
                    className="h-12 flex-1 cursor-pointer rounded-2xl text-sm font-extrabold shadow-sm"
                    style={{
                      backgroundColor: colors.primary,
                      color: colors.onPrimary,
                    }}
                  >
                    Go to Food Tray ({trayLine.quantity}) →
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleAdd}
                  className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl text-sm font-extrabold shadow-md transition-transform active:scale-[0.99]"
                  style={{
                    backgroundColor: colors.primary,
                    color: colors.onPrimary,
                  }}
                >
                  <Plus size={17} strokeWidth={2.5} />
                  Add to Food Tray · {APP_CURRENCY}
                  {dish.price.toLocaleString("en-IN")}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Reviews Section */}
        <section
          className="mt-8 rounded-3xl border p-5 sm:p-6"
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
          }}
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-black" style={{ color: colors.ink }}>
                Customer Reviews ({totalReviews})
              </h2>
              <p className="text-xs" style={{ color: colors.mutedText }}>
                Verified ratings from recent Food orders
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReviewOpen(true)}
              className="cursor-pointer rounded-xl border px-4 py-2 text-xs font-extrabold"
              style={{
                borderColor: colors.primary,
                color: colors.primary,
                backgroundColor: colors.surface,
              }}
            >
              Rate This Dish
            </button>
          </div>

          {reviews.length === 0 ? (
            <p className="text-xs" style={{ color: colors.mutedText }}>
              No reviews yet — be the first to taste and review this dish!
            </p>
          ) : (
            <div className="divide-y" style={{ borderColor: colors.border }}>
              {reviews.map((rev) => (
                <div key={rev._id} className="py-3.5 first:pt-1 last:pb-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-bold text-white"
                        style={{ backgroundColor: colors.ratingGreen }}
                      >
                        <Star size={10} fill="#FFFFFF" color="#FFFFFF" />
                        {rev.rating}
                      </span>
                      <span className="text-xs font-bold" style={{ color: colors.ink }}>
                        {rev.title || rev.user?.fullName || "Customer"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => voteHelpful.mutate(rev._id)}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold"
                      style={{ color: colors.mutedText }}
                    >
                      <ThumbsUp size={12} />
                      Helpful ({rev.helpfulCount || 0})
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed" style={{ color: colors.mutedText }}>
                    {rev.comment}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Similar Food */}
        {similarDishes.length > 0 && (
          <section className="mt-8">
            <h2 className="mb-4 text-lg font-black tracking-tight" style={{ color: colors.ink }}>
              More Dishes You Might Crave
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {similarDishes.map((item) => (
                <FoodDishCard key={item.id} dish={item} />
              ))}
            </div>
          </section>
        )}
      </div>

      <WriteReviewModal
        visible={reviewOpen}
        onClose={() => setReviewOpen(false)}
        productTitle={dish.title}
        theme={foodTheme}
        authRoute="/food/auth/sign-in"
        onSubmit={async (payload) => {
          await createReview.mutateAsync(payload);
        }}
      />

      <ShareSheet
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        title={dish.title}
        url={shareUrl}
        text={`Check out ${dish.title} (${APP_CURRENCY}${dish.price}) on QuickBihar Food!`}
        theme={{
          text: colors.ink,
          secondaryBackground: colors.cardMuted,
        }}
      />
    </div>
  );
}
