import React, { useMemo, useState } from "react";
import { ArrowLeft, Clock, Flame, Leaf, Search, X } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { goBack } from "@/src/utils/navigation";
import { useFoodColors } from "../hooks/useFoodColors";
import { useFoodKitchens, useFoodProducts } from "../hooks/useFoodCatalog";
import { FoodDishCard } from "../components/FoodDishCard";
import { KitchenCard } from "../components/KitchenCard";
import { FoodFloatingTrayBar } from "../components/FoodFloatingTrayBar";
import type { DietaryType, FoodProductQueryParams, SpiceLevel } from "../api/food.api";

const RECENT_FOOD_SEARCH_KEY = "qb_recent_food_searches_v1";

export default function FoodSearchScreen({
  pureVegPreset = false,
}: {
  pureVegPreset?: boolean;
}) {
  const colors = useFoodColors();
  const navigate = useNavigate();
  const { search: urlSearch } = useLocation();
  const searchParams = new URLSearchParams(urlSearch);

  const categoryId = searchParams.get("categoryId") || "";
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [selectedDietaryType, setSelectedDietaryType] = useState<DietaryType | "" | null>(null);
  const dietaryType: DietaryType | "" =
    selectedDietaryType !== null
      ? selectedDietaryType
      : pureVegPreset
        ? "VEG"
        : ((searchParams.get("dietaryType") as DietaryType) || "");
  const [spiceLevel, setSpiceLevel] = useState<SpiceLevel | "">("");
  const [maxPrep30, setMaxPrep30] = useState(false);
  const [sortBy, setSortBy] =
    useState<FoodProductQueryParams["sortBy"]>("prep_time");
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_FOOD_SEARCH_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
    } catch {
      return [];
    }
  });

  const rememberSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const next = [clean, ...recentSearches.filter((x) => x !== clean)].slice(0, 6);
    setRecentSearches(next);
    try {
      localStorage.setItem(RECENT_FOOD_SEARCH_KEY, JSON.stringify(next));
    } catch {}
  };

  const productParams: FoodProductQueryParams = useMemo(
    () => ({
      search: query.trim() || undefined,
      categoryId: categoryId || undefined,
      dietaryType: dietaryType || undefined,
      spiceLevel: spiceLevel || undefined,
      maxPrepTimeMinutes: maxPrep30 ? 30 : undefined,
      sortBy,
      limit: 24,
    }),
    [query, categoryId, dietaryType, spiceLevel, maxPrep30, sortBy],
  );

  const productsQuery = useFoodProducts(productParams);
  const kitchensQuery = useFoodKitchens({
    search: query.trim() || undefined,
    isPureVeg: dietaryType === "VEG" ? true : undefined,
    limit: 6,
  });

  const dishes = productsQuery.data?.dishes || [];
  const kitchens = kitchensQuery.data?.kitchens || [];

  return (
    <div
      className="min-h-screen pb-28 md:pb-24"
      style={{ backgroundColor: colors.background }}
    >
      <div className="mx-auto flex max-w-[1280px] flex-col gap-5 px-4 py-5 md:px-6 md:py-7">
        {/* Search Bar Header */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => goBack(navigate, "/food")}
            aria-label="Back to Food home"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border"
            style={{
              borderColor: colors.border,
              backgroundColor: colors.surface,
              color: colors.ink,
            }}
          >
            <ArrowLeft size={18} />
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              rememberSearch(query);
            }}
            className="flex h-11 flex-1 items-center gap-2.5 rounded-2xl border px-3.5"
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.borderStrong,
            }}
          >
            <Search size={17} color={colors.primary} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                pureVegPreset
                  ? "Search Pure Veg thalis, paneer, sweets..."
                  : "Search dishes, biryani, momos, kitchens..."
              }
              className="w-full bg-transparent text-sm outline-none"
              style={{ color: colors.ink }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="cursor-pointer"
              >
                <X size={16} color={colors.mutedText} />
              </button>
            )}
          </form>
        </div>

        {/* Recent Searches */}
        {recentSearches.length > 0 && !query && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: colors.mutedText }}>
              Recent:
            </span>
            {recentSearches.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setQuery(term)}
                className="cursor-pointer rounded-full border px-3 py-1 text-xs font-medium"
                style={{
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                  color: colors.ink,
                }}
              >
                {term}
              </button>
            ))}
          </div>
        )}

        {/* Dietary + Prep + Sort Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { value: "", label: "All" },
                { value: "VEG", label: "Veg", icon: Leaf },
                { value: "NON_VEG", label: "Non-Veg" },
                { value: "EGG", label: "Egg" },
                { value: "VEGAN", label: "Vegan" },
              ] as const
            ).map((opt) => {
              const active = dietaryType === opt.value;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setSelectedDietaryType(opt.value)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border px-3.5 py-1.5 text-xs font-bold"
                  style={{
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                    color: active ? colors.onPrimary : colors.ink,
                  }}
                >
                  {opt.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setMaxPrep30((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border px-3.5 py-1.5 text-xs font-bold"
              style={{
                backgroundColor: maxPrep30 ? colors.orangeTint : colors.surface,
                borderColor: maxPrep30 ? colors.orange : colors.border,
                color: colors.ink,
              }}
            >
              <Clock size={12} color={colors.orange} />
              Under 30m
            </button>

            <button
              type="button"
              onClick={() =>
                setSpiceLevel((s) => (s === "SPICY" ? "" : "SPICY"))
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border px-3.5 py-1.5 text-xs font-bold"
              style={{
                backgroundColor:
                  spiceLevel === "SPICY" ? colors.orangeTint : colors.surface,
                borderColor:
                  spiceLevel === "SPICY" ? colors.orange : colors.border,
                color: colors.ink,
              }}
            >
              <Flame size={12} color={colors.primary} />
              Spicy
            </button>
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            aria-label="Sort dishes"
            className="h-9 rounded-xl border px-3 text-xs font-bold outline-none"
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.ink,
            }}
          >
            <option value="prep_time">Fastest Prep</option>
            <option value="trending">Popular</option>
            <option value="rating">Top Rated</option>
            <option value="price_low">Price: Low to High</option>
            <option value="price_high">Price: High to Low</option>
          </select>
        </div>

        {/* Matching Kitchens */}
        {kitchens.length > 0 && (
          <section>
            <h2 className="mb-3 text-sm font-black uppercase tracking-wider" style={{ color: colors.mutedText }}>
              Matching Kitchens
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {kitchens.map((k) => (
                <KitchenCard key={k._id} kitchen={k} />
              ))}
            </div>
          </section>
        )}

        {/* Matching Dishes */}
        <section>
          <h2 className="mb-3 text-sm font-black uppercase tracking-wider" style={{ color: colors.mutedText }}>
            {pureVegPreset ? "Pure Veg Dishes" : "Dishes"} ({dishes.length})
          </h2>
          {productsQuery.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-64 animate-pulse rounded-2xl border"
                  style={{
                    backgroundColor: colors.cardMuted,
                    borderColor: colors.border,
                  }}
                />
              ))}
            </div>
          ) : dishes.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {dishes.map((dish) => (
                <FoodDishCard key={dish.id} dish={dish} />
              ))}
            </div>
          ) : (
            <div
              className="rounded-2xl border p-12 text-center"
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
              }}
            >
              <p className="text-sm font-bold" style={{ color: colors.ink }}>
                No matching dishes found
              </p>
              <p className="mt-1 text-xs" style={{ color: colors.mutedText }}>
                Try another search term or clear your dietary filters.
              </p>
            </div>
          )}
        </section>
      </div>

      <FoodFloatingTrayBar />
    </div>
  );
}
