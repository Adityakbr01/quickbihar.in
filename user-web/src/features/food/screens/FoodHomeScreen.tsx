import React, { useMemo, useState } from "react";
import { ArrowRight, CircleX, Search, UtensilsCrossed } from "lucide-react";
import { useNavigate } from "react-router-dom";
import * as Haptics from "@/lib/haptics";
import { goTo } from "@/src/utils/navigation";
import { BREAKPOINTS, DESKTOP, useWindowWidth } from "@/src/utils/responsive";
import { cn } from "@/src/lib/utils";
import TopHomeCarousel from "@/src/components/common/carousel/TopHomeCarousel";
import DesktopFooter from "@/src/features/clothing/home/components/DesktopFooter";
import { TextInput } from "@/src/theme/components/TextInput";
import { useFoodColors } from "../hooks/useFoodColors";
import {
  useFoodCategories,
  useFoodKitchens,
  useFoodProducts,
  useFoodTrending,
} from "../hooks/useFoodCatalog";
import { FoodMobileHeader } from "../components/FoodMobileHeader";
import { KitchenCard } from "../components/KitchenCard";
import { FoodDishCard } from "../components/FoodDishCard";
import { FoodFloatingTrayBar } from "../components/FoodFloatingTrayBar";
import type { DietaryType, FoodProductQueryParams } from "../api/food.api";

const DIETARY_FILTERS: Array<{ id: "" | DietaryType; label: string }> = [
  { id: "", label: "All" },
  { id: "VEG", label: "Veg" },
  { id: "NON_VEG", label: "Non-Veg" },
  { id: "EGG", label: "Egg" },
  { id: "VEGAN", label: "Vegan" },
];

const SORT_OPTIONS: Array<{
  id: NonNullable<FoodProductQueryParams["sortBy"]>;
  label: string;
}> = [
  { id: "prep_time", label: "Fastest" },
  { id: "trending", label: "Popular" },
  { id: "rating", label: "Top Rated" },
  { id: "price_low", label: "Low Price" },
];

export default function FoodHomeScreen() {
  const colors = useFoodColors();
  const navigate = useNavigate();
  const width = useWindowWidth();
  const isDesktop = width >= BREAKPOINTS.desktopMin;
  const isWide = width >= BREAKPOINTS.tabletMin;

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [dietaryType, setDietaryType] = useState<"" | DietaryType>("");
  const [sortBy, setSortBy] =
    useState<NonNullable<FoodProductQueryParams["sortBy"]>>("prep_time");

  const categoriesQuery = useFoodCategories();
  const kitchensQuery = useFoodKitchens({ limit: 8, isOpen: true });
  const trendingQuery = useFoodTrending(8);

  const productParams: FoodProductQueryParams = useMemo(
    () => ({
      search: searchQuery.trim() || undefined,
      category: selectedCategory || undefined,
      dietaryType: dietaryType || undefined,
      sortBy,
      limit: 20,
      page: 1,
    }),
    [searchQuery, selectedCategory, dietaryType, sortBy],
  );

  const productsQuery = useFoodProducts(productParams);

  const categories = categoriesQuery.data || [];
  const kitchens = kitchensQuery.data?.kitchens || [];
  const trendingDishes = trendingQuery.data || [];
  const dishes = productsQuery.data?.dishes || [];
  const hasFiltersActive = Boolean(
    searchQuery.trim() || selectedCategory || dietaryType,
  );

  return (
    <main
      className="flex min-h-screen flex-col"
      style={{
        backgroundColor: colors.background,
        paddingBottom: isDesktop ? 40 : 88,
      }}
    >
      <h1 className="sr-only">
        QuickBihar Food — Order Fresh Food Online from Local Kitchens in Bihar
      </h1>

      <div className="w-full overflow-hidden">
        <div
          className={cn("w-full", isWide && "mx-auto px-6")}
          style={isWide ? { maxWidth: DESKTOP.maxWidth } : undefined}
        >
          <FoodMobileHeader />

          {/* Real FOOD + GLOBAL Top Banners from API (renders null when empty) */}
          <div className="mt-3 w-full lg:mt-5">
            <TopHomeCarousel placement="home_top" vertical="FOOD" />
          </div>

          {/* Real Food Categories Rail (renders only when real categories exist) */}
          {categories.length > 0 && (
            <section className="mt-5 px-4 md:px-0">
              <div className="mb-3 flex items-center justify-between">
                <h2
                  className="text-lg font-extrabold tracking-tight"
                  style={{ color: colors.ink }}
                >
                  Categories
                </h2>
                {selectedCategory && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory("")}
                    className="cursor-pointer text-xs font-bold"
                    style={{ color: colors.primary }}
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="no-scrollbar grid grid-flow-col grid-rows-2 gap-x-3.5 gap-y-3 overflow-x-auto pb-2">
                {categories.map((cat) => {
                  const selected = selectedCategory === cat.title;
                  return (
                    <button
                      key={cat._id}
                      type="button"
                      onClick={() => {
                        Haptics.impactAsync(
                          Haptics.ImpactFeedbackStyle.Light,
                        ).catch(() => {});
                        // Honor admin-configured redirect when set
                        if (cat.redirectType === "external" && cat.externalUrl) {
                          window.open(cat.externalUrl, "_blank");
                          return;
                        }
                        if (cat.redirectType === "product" && cat.redirectId) {
                          goTo(navigate, {
                            pathname: "/food/dish/[id]" as any,
                            params: { id: cat.redirectId },
                          });
                          return;
                        }
                        // Default: navigate to category search page showing all products of this category
                        goTo(navigate, {
                          pathname: "/food/search",
                          params: {
                            category: cat.title,
                            categoryName: cat.title,
                            categoryId: cat._id,
                          },
                        });
                      }}
                      className="flex w-[74px] shrink-0 cursor-pointer flex-col items-center gap-1.5"
                    >
                      <div
                        className="flex h-18 w-18 items-center justify-center rounded-full"
                        style={{
                          borderColor: selected
                            ? colors.primary
                            : colors.border,
                        }}
                      >
                        {cat.image && (
                          <img
                            src={cat.image}
                            alt={cat.title}
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        )}
                      </div>
                      <span
                        className="w-full -mt-4 line-clamp-2 text-center text-[11px] font-black leading-tight"
                        style={{
                          color: selected ? colors.primary : colors.ink,
                        }}
                        title={cat.title}
                      >
                        {cat.title}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Real Kitchens Section (hidden cleanly when DB has 0 food stores) */}
          {kitchens.length > 0 && (
            <section className="mt-6 px-4 md:px-0">
              <div className="mb-4 flex items-center justify-between">
                <h2
                  className="text-[20px] font-extrabold tracking-tight md:text-[22px]"
                  style={{ color: colors.ink }}
                >
                  Kitchens Near You
                </h2>
                <button
                  type="button"
                  onClick={() => navigate("/food/kitchens")}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold"
                  style={{ color: colors.primary }}
                >
                  See All
                  <ArrowRight size={14} />
                </button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {kitchens.map((kitchen) => (
                  <KitchenCard key={kitchen._id} kitchen={kitchen} />
                ))}
              </div>
            </section>
          )}

          {/* Real Trending Dishes (hidden cleanly when DB has 0 trending dishes) */}
          {trendingDishes.length > 0 && (
            <section className="mt-7 px-4 md:px-0">
              <div className="mb-4 flex items-center justify-between">
                <h2
                  className="text-[20px] font-extrabold tracking-tight md:text-[22px]"
                  style={{ color: colors.ink }}
                >
                  Trending Food
                </h2>
                <button
                  type="button"
                  onClick={() => navigate("/food/search")}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold"
                  style={{ color: colors.primary }}
                >
                  Explore
                  <ArrowRight size={14} />
                </button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {trendingDishes.map((dish) => (
                  <FoodDishCard key={dish.id} dish={dish} />
                ))}
              </div>
            </section>
          )}

          {/* Real Middle Banners */}
          <div className="mt-4 w-full">
            <TopHomeCarousel placement="home_middle" vertical="FOOD" />
          </div>

          {/* Filter Bar + Menu Catalog Grid (exact Clothing MoreDeals pattern) */}
          <section className="mt-6 px-4 md:px-0">
            <div
              className={cn(
                "mb-5 rounded-[20px] border p-3.5 md:p-4",
                isDesktop && "shadow-sm",
              )}
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
              }}
            >
              {!isDesktop && (
                <div className="mb-3">
                  <TextInput
                    placeholder="Search dishes, kitchens..."
                    placeholderTextColor={colors.mutedText}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    returnKeyType="search"
                    focusBorderColor={colors.primary}
                    icon={
                      <span
                        className="flex h-[30px] w-[30px] items-center justify-center rounded-full"
                        style={{ backgroundColor: colors.cardMuted }}
                      >
                        <Search
                          size={16}
                          color={
                            searchQuery ? colors.primary : colors.mutedText
                          }
                        />
                      </span>
                    }
                    rightIcon={
                      searchQuery.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => setSearchQuery("")}
                          aria-label="Clear search"
                          className="cursor-pointer p-1"
                        >
                          <CircleX size={16} color={colors.mutedText} />
                        </button>
                      ) : null
                    }
                    containerStyle={{ marginBottom: 0 }}
                    inputContainerStyle={{
                      backgroundColor: colors.background,
                      borderWidth: 1,
                      borderRadius: 999,
                      paddingLeft: 8,
                      paddingRight: 10,
                    }}
                    style={{ fontSize: 14, color: colors.ink }}
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
                  {DIETARY_FILTERS.map((f) => {
                    const active = dietaryType === f.id;
                    const activeColor =
                      f.id === "VEG" || f.id === "VEGAN"
                        ? colors.vegGreen
                        : colors.primary;
                    return (
                      <button
                        key={f.label}
                        type="button"
                        onClick={() => setDietaryType(f.id)}
                        className="shrink-0 cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors"
                        style={{
                          backgroundColor: active
                            ? activeColor
                            : colors.background,
                          borderColor: active ? activeColor : colors.border,
                          color: active ? "#FFFFFF" : colors.ink,
                        }}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  {SORT_OPTIONS.map((opt) => {
                    const active = sortBy === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSortBy(opt.id)}
                        className="cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold"
                        style={{
                          backgroundColor: active
                            ? colors.orangeTint
                            : "transparent",
                          borderColor: active ? colors.orange : colors.border,
                          color: active ? colors.orange : colors.mutedText,
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {productsQuery.isLoading ? (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
                {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <div
                    key={n}
                    className="h-60 animate-pulse rounded-2xl border"
                    style={{
                      backgroundColor: colors.cardMuted,
                      borderColor: colors.border,
                    }}
                  />
                ))}
              </div>
            ) : dishes.length > 0 ? (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
                {dishes.map((dish) => (
                  <FoodDishCard key={dish.id} dish={dish} />
                ))}
              </div>
            ) : (
              <div
                className="flex flex-col items-center justify-center rounded-2xl border px-6 py-16 text-center"
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                }}
              >
                <UtensilsCrossed
                  size={30}
                  color={colors.orange}
                  className="mb-3"
                />
                <p className="text-sm font-bold" style={{ color: colors.ink }}>
                  {hasFiltersActive
                    ? "No matching food items found"
                    : "No food items published yet"}
                </p>
                <p
                  className="mt-1 max-w-sm text-xs"
                  style={{ color: colors.mutedText }}
                >
                  {hasFiltersActive
                    ? "Try clearing your search or dietary filters."
                    : "Dishes added by food sellers will appear here automatically."}
                </p>
                {hasFiltersActive && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedCategory("");
                      setDietaryType("");
                    }}
                    className="mt-4 cursor-pointer rounded-full px-4 py-1.5 text-xs font-bold"
                    style={{
                      backgroundColor: colors.primary,
                      color: colors.onPrimary,
                    }}
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      {isDesktop ? <DesktopFooter /> : null}
      <FoodFloatingTrayBar />
    </main>
  );
}
