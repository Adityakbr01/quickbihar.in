import React, { useMemo, useState } from "react";
import { ArrowLeft, Clock, Leaf, MapPin, Search, ShieldCheck, UtensilsCrossed } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { goBack, useRouteParams } from "@/src/utils/navigation";
import { APP_CURRENCY } from "@/src/constants";
import { useFoodColors } from "../hooks/useFoodColors";
import { useFoodKitchenDetail, useFoodProducts } from "../hooks/useFoodCatalog";
import { FoodDishCard } from "../components/FoodDishCard";
import { FoodFloatingTrayBar } from "../components/FoodFloatingTrayBar";

export default function FoodKitchenDetailScreen() {
  const colors = useFoodColors();
  const navigate = useNavigate();
  const { id } = useRouteParams<{ id?: string }>();
  const kitchenId = String(id || "");

  const [menuSearch, setMenuSearch] = useState("");
  const [dietFilter, setDietFilter] = useState<"ALL" | "VEG" | "NON_VEG" | "EGG">("ALL");

  const kitchenQuery = useFoodKitchenDetail(kitchenId);
  const dishesQuery = useFoodProducts({
    storeId: kitchenId,
    search: menuSearch.trim() || undefined,
    dietaryType: dietFilter === "ALL" ? undefined : dietFilter,
    limit: 100,
  });

  const kitchen = kitchenQuery.data;
  const dishes = useMemo(
    () => dishesQuery.data?.dishes || [],
    [dishesQuery.data?.dishes],
  );

  // Group dishes cleanly by menu category
  const groupedMenu = useMemo(() => {
    const groups = new Map<string, typeof dishes>();
    for (const dish of dishes) {
      const key = dish.category || "Chef's Specials";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(dish);
    }
    return Array.from(groups.entries());
  }, [dishes]);

  const cfg = kitchen?.foodConfig || {};
  const isOpen = kitchen?.isOpen !== false;

  return (
    <div
      className="min-h-screen pb-32 md:pb-24"
      style={{ backgroundColor: colors.background }}
    >
      <div className="mx-auto flex max-w-[1040px] flex-col gap-5 px-4 py-5 md:px-6 md:py-7">
        <button
          type="button"
          onClick={() => goBack(navigate, "/food/kitchens")}
          className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold"
          style={{
            borderColor: colors.border,
            backgroundColor: colors.surface,
            color: colors.ink,
          }}
        >
          <ArrowLeft size={14} />
          All Kitchens
        </button>

        {/* Kitchen Header Hero */}
        {kitchenQuery.isLoading ? (
          <div
            className="h-48 animate-pulse rounded-3xl border"
            style={{
              backgroundColor: colors.cardMuted,
              borderColor: colors.border,
            }}
          />
        ) : kitchen ? (
          <div
            className="overflow-hidden rounded-3xl border shadow-sm"
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
          >
            <div
              className="relative h-44 w-full overflow-hidden sm:h-52"
              style={{ backgroundColor: colors.cardMuted }}
            >
              {kitchen.bannerUrl || kitchen.logoUrl ? (
                <img
                  src={kitchen.bannerUrl || kitchen.logoUrl}
                  alt={kitchen.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <UtensilsCrossed size={42} color={colors.orange} />
                </div>
              )}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(0,0,0,0.08) 0%, rgba(17,16,18,0.78) 100%)",
                }}
              />
              <div className="absolute right-5 bottom-4 left-5 flex flex-wrap items-end justify-between gap-3 text-white">
                <div>
                  <div className="mb-1.5 flex flex-wrap gap-1.5">
                    {cfg.isPureVeg && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white"
                        style={{ backgroundColor: colors.vegGreen }}
                      >
                        <Leaf size={10} />
                        PURE VEG
                      </span>
                    )}
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white"
                      style={{
                        backgroundColor: isOpen ? colors.ratingGreen : "#52525B",
                      }}
                    >
                      {isOpen ? "ACCEPTING ORDERS" : "CURRENTLY CLOSED"}
                    </span>
                  </div>
                  <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
                    {kitchen.name}
                  </h1>
                  {(cfg.cuisineTypes || cfg.cuisines)?.length ? (
                    <p className="mt-0.5 text-xs text-white/85">
                      {(cfg.cuisineTypes || cfg.cuisines)!.join(" · ")}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="grid gap-3 p-4 text-xs sm:grid-cols-4 sm:p-5">
              <div className="flex items-center gap-2">
                <Clock size={16} color={colors.orange} />
                <div>
                  <p className="font-bold" style={{ color: colors.ink }}>
                    {cfg.avgPrepTimeMinutes
                      ? `${cfg.avgPrepTimeMinutes} mins`
                      : "Kitchen Prep"}
                  </p>
                  <p style={{ color: colors.mutedText }}>Estimated time</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <MapPin size={16} color={colors.primary} />
                <div>
                  <p className="font-bold" style={{ color: colors.ink }}>
                    {kitchen.address?.city || "Local Kitchen"}
                  </p>
                  <p style={{ color: colors.mutedText }}>
                    {kitchen.address?.line1 || "Fresh doorstep delivery"}
                  </p>
                </div>
              </div>
              <div>
                <p className="font-bold" style={{ color: colors.ink }}>
                  {cfg.packagingFee
                    ? `${APP_CURRENCY}${cfg.packagingFee} Packaging`
                    : "Zero Packaging Fee"}
                </p>
                <p style={{ color: colors.mutedText }}>
                  {cfg.minOrderAmount
                    ? `Min order ${APP_CURRENCY}${cfg.minOrderAmount}`
                    : "No minimum order"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck size={16} color={colors.vegGreen} />
                <div>
                  <p className="font-bold" style={{ color: colors.ink }}>
                    {cfg.fssaiNumber ? `FSSAI ${cfg.fssaiNumber}` : "Verified Kitchen"}
                  </p>
                  <p style={{ color: colors.mutedText }}>
                    {cfg.openingTime && cfg.closingTime
                      ? `${cfg.openingTime} – ${cfg.closingTime}`
                      : "Hygiene checked"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div
            className="rounded-2xl border p-8 text-center"
            style={{ backgroundColor: colors.surface, borderColor: colors.border }}
          >
            <p className="text-sm font-bold" style={{ color: colors.ink }}>
              Kitchen not found.
            </p>
          </div>
        )}

        {/* Menu Search & Dietary Filters */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5"
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
          }}
        >
          <div
            className="flex h-9 min-w-[220px] flex-1 items-center gap-2 rounded-xl border px-3"
            style={{
              backgroundColor: colors.subtleBg,
              borderColor: colors.border,
            }}
          >
            <Search size={14} color={colors.primary} />
            <input
              type="text"
              value={menuSearch}
              onChange={(e) => setMenuSearch(e.target.value)}
              placeholder="Search in this menu..."
              className="w-full bg-transparent text-xs outline-none"
              style={{ color: colors.ink }}
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(["ALL", "VEG", "NON_VEG", "EGG"] as const).map((tab) => {
              const active = dietFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setDietFilter(tab)}
                  className="cursor-pointer rounded-full border px-3 py-1.5 text-xs font-bold"
                  style={{
                    backgroundColor: active ? colors.primary : colors.subtleBg,
                    borderColor: active ? colors.primary : colors.border,
                    color: active ? colors.onPrimary : colors.ink,
                  }}
                >
                  {tab === "ALL"
                    ? "All"
                    : tab === "NON_VEG"
                      ? "Non-Veg"
                      : tab === "EGG"
                        ? "Egg"
                        : "Veg"}
                </button>
              );
            })}
          </div>
        </div>

        {/* Menu Sections */}
        {dishesQuery.isLoading ? (
          <div className="grid gap-3">
            {[0, 1, 2].map((n) => (
              <div
                key={n}
                className="h-32 animate-pulse rounded-2xl border"
                style={{
                  backgroundColor: colors.cardMuted,
                  borderColor: colors.border,
                }}
              />
            ))}
          </div>
        ) : groupedMenu.length > 0 ? (
          <div className="flex flex-col gap-6">
            {groupedMenu.map(([categoryTitle, list]) => (
              <section key={categoryTitle} className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-black tracking-tight sm:text-lg" style={{ color: colors.ink }}>
                    {categoryTitle} ({list.length})
                  </h2>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {list.map((dish) => (
                    <FoodDishCard key={dish.id} dish={dish} variant="menuRow" />
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div
            className="rounded-2xl border p-10 text-center"
            style={{ backgroundColor: colors.surface, borderColor: colors.border }}
          >
            <UtensilsCrossed size={32} color={colors.orange} className="mx-auto mb-2" />
            <p className="text-sm font-bold" style={{ color: colors.ink }}>
              No dishes found on this menu
            </p>
            <p className="mt-1 text-xs" style={{ color: colors.mutedText }}>
              Try clearing your menu filters or check back when dishes are published.
            </p>
          </div>
        )}
      </div>

      <FoodFloatingTrayBar />
    </div>
  );
}
