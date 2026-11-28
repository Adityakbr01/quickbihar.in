import React, { useEffect, useMemo } from "react";
import { ArrowLeft, Heart, UtensilsCrossed } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { goBack } from "@/src/utils/navigation";
import { useAuthStore } from "@/src/features/common/auth/store/authStore";
import {
  selectWishlistIds,
  useWishlistStore,
} from "@/src/features/common/wishlist/store/wishlistStore";
import { toFoodDish } from "../api/food.api";
import { useFoodColors } from "../hooks/useFoodColors";
import { useFoodDish } from "../hooks/useFoodCatalog";
import { FoodDishCard } from "../components/FoodDishCard";
import { FoodFloatingTrayBar } from "../components/FoodFloatingTrayBar";

function SavedDishItem({ id, cached }: { id: string; cached?: any }) {
  const { data } = useFoodDish(cached ? undefined : id);
  const dish = useMemo(() => (cached ? toFoodDish(cached) : data), [cached, data]);
  if (!dish) return null;
  return <FoodDishCard dish={dish} />;
}

export default function FoodWishlistScreen() {
  const colors = useFoodColors();
  const navigate = useNavigate();

  const items = useWishlistStore((s) => s.items);
  const modules = useWishlistStore((s) => s.modules);
  const cachedProducts = useWishlistStore((s) => s.cachedProducts);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  useEffect(() => {
    if (isInitialized && !isAuthenticated) {
      navigate("/food/auth/sign-in", {
        replace: true,
        state: { returnTo: "/food/wishlist" },
      });
    }
  }, [isInitialized, isAuthenticated, navigate]);

  const wishlistIds = useMemo(
    () => selectWishlistIds({ items, modules, cachedProducts }, "food"),
    [items, modules, cachedProducts],
  );

  return (
    <div
      className="min-h-screen pb-28 md:pb-24"
      style={{ backgroundColor: colors.background }}
    >
      <div className="mx-auto max-w-[1280px] px-4 py-5 md:px-6 md:py-7">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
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
                Saved Dishes
              </h1>
              <p className="text-xs" style={{ color: colors.mutedText }}>
                {wishlistIds.length} favorite{" "}
                {wishlistIds.length === 1 ? "dish" : "dishes"}
              </p>
            </div>
          </div>
        </div>

        {wishlistIds.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center rounded-3xl border px-6 py-16 text-center"
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
          >
            <Heart size={36} color={colors.orange} className="mb-3" />
            <h2 className="text-base font-extrabold" style={{ color: colors.ink }}>
              No saved dishes yet
            </h2>
            <p className="mt-1 max-w-sm text-xs leading-relaxed" style={{ color: colors.mutedText }}>
              Tap the heart icon on any dish to bookmark your favorites for quick reordering.
            </p>
            <button
              type="button"
              onClick={() => navigate("/food")}
              className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold"
              style={{
                backgroundColor: colors.primary,
                color: colors.onPrimary,
              }}
            >
              <UtensilsCrossed size={15} />
              Discover Dishes
            </button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {wishlistIds.map((id) => (
              <SavedDishItem key={id} id={id} cached={cachedProducts[id]} />
            ))}
          </div>
        )}
      </div>

      <FoodFloatingTrayBar />
    </div>
  );
}
