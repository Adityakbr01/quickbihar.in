import React, { useMemo, useState } from "react";
import { ArrowLeft, Compass, Leaf, Search, Store } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { goBack } from "@/src/utils/navigation";
import { useFoodColors } from "../hooks/useFoodColors";
import { useFoodKitchens } from "../hooks/useFoodCatalog";
import { KitchenCard } from "../components/KitchenCard";
import { FoodFloatingTrayBar } from "../components/FoodFloatingTrayBar";

export default function FoodKitchensScreen() {
  const colors = useFoodColors();
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [isPureVeg, setIsPureVeg] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const [cuisine, setCuisine] = useState("");
  const [sortBy, setSortBy] = useState<"prepTime" | "nearest" | "name" | "newest">("prepTime");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  const queryParams = useMemo(
    () => ({
      search: search.trim() || undefined,
      isPureVeg: isPureVeg ? true : undefined,
      isOpen: openOnly ? true : undefined,
      cuisine: cuisine || undefined,
      sortBy,
      lat: coords?.lat,
      lng: coords?.lng,
      limit: 24,
    }),
    [search, isPureVeg, openOnly, cuisine, sortBy, coords],
  );

  const kitchensQuery = useFoodKitchens(queryParams);
  const kitchens = useMemo(
    () => kitchensQuery.data?.kitchens || [],
    [kitchensQuery.data?.kitchens],
  );

  const allCuisines = useMemo(() => {
    const set = new Set<string>();
    kitchens.forEach((k) =>
      (k.foodConfig?.cuisineTypes || k.foodConfig?.cuisines || []).forEach(
        (c) => c && set.add(c),
      ),
    );
    return Array.from(set);
  }, [kitchens]);

  const useNearMe = () => {
    if (!navigator?.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setSortBy("nearest");
      },
      () => {},
    );
  };

  return (
    <div
      className="min-h-screen pb-28 md:pb-24"
      style={{ backgroundColor: colors.background }}
    >
      <div className="mx-auto flex max-w-[1280px] flex-col gap-5 px-4 py-5 md:px-6 md:py-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => goBack(navigate, "/food")}
              aria-label="Back to Food home"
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
              <h1 className="text-xl font-black tracking-tight sm:text-2xl" style={{ color: colors.ink }}>
                Local Kitchens &amp; Restaurants
              </h1>
              <p className="text-xs" style={{ color: colors.mutedText }}>
                {kitchens.length} {kitchens.length === 1 ? "kitchen" : "kitchens"} available
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={useNearMe}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold"
            style={{
              backgroundColor: coords ? colors.orangeTint : colors.surface,
              borderColor: coords ? colors.orange : colors.border,
              color: colors.ink,
            }}
          >
            <Compass size={14} color={colors.orange} />
            {coords ? "Near You Active" : "Sort Nearest Me"}
          </button>
        </div>

        {/* Search + Filter Controls */}
        <div
          className="grid gap-3 rounded-2xl border p-4 md:grid-cols-[1fr_auto]"
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
          }}
        >
          <div
            className="flex h-10 items-center gap-2 rounded-xl border px-3"
            style={{
              backgroundColor: colors.subtleBg,
              borderColor: colors.border,
            }}
          >
            <Search size={15} color={colors.primary} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search kitchens by name or cuisine..."
              className="w-full bg-transparent text-sm outline-none"
              style={{ color: colors.ink }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPureVeg((v) => !v)}
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-bold"
              style={{
                backgroundColor: isPureVeg ? `${colors.vegGreen}1A` : colors.subtleBg,
                borderColor: isPureVeg ? colors.vegGreen : colors.border,
                color: isPureVeg ? colors.vegGreen : colors.ink,
              }}
            >
              <Leaf size={13} />
              Pure Veg
            </button>

            <button
              type="button"
              onClick={() => setOpenOnly((v) => !v)}
              className="h-10 cursor-pointer rounded-xl border px-3 text-xs font-bold"
              style={{
                backgroundColor: openOnly ? `${colors.primary}18` : colors.subtleBg,
                borderColor: openOnly ? colors.primary : colors.border,
                color: openOnly ? colors.primary : colors.ink,
              }}
            >
              Open Now
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              aria-label="Sort kitchens"
              className="h-10 rounded-xl border px-3 text-xs font-bold outline-none"
              style={{
                backgroundColor: colors.subtleBg,
                borderColor: colors.border,
                color: colors.ink,
              }}
            >
              <option value="prepTime">Fastest Prep</option>
              <option value="nearest">Nearest First</option>
              <option value="name">Name (A–Z)</option>
              <option value="newest">Newest Kitchens</option>
            </select>
          </div>
        </div>

        {allCuisines.length > 0 && (
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setCuisine("")}
              className="shrink-0 cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-bold"
              style={{
                backgroundColor: !cuisine ? colors.primary : colors.surface,
                borderColor: !cuisine ? colors.primary : colors.border,
                color: !cuisine ? colors.onPrimary : colors.ink,
              }}
            >
              All Cuisines
            </button>
            {allCuisines.map((c) => {
              const active = cuisine === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCuisine(active ? "" : c)}
                  className="shrink-0 cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-bold"
                  style={{
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                    color: active ? colors.onPrimary : colors.ink,
                  }}
                >
                  {c}
                </button>
              );
            })}
          </div>
        )}

        {kitchensQuery.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((n) => (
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
        ) : kitchens.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {kitchens.map((k) => (
              <KitchenCard key={k._id} kitchen={k} />
            ))}
          </div>
        ) : (
          <div
            className="flex flex-col items-center justify-center rounded-3xl border px-6 py-14 text-center"
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
          >
            <Store size={36} color={colors.orange} className="mb-3" />
            <h2 className="text-base font-extrabold" style={{ color: colors.ink }}>
              No kitchens found
            </h2>
            <p className="mt-1 max-w-md text-xs leading-relaxed" style={{ color: colors.mutedText }}>
              Try clearing your search or filters. Approved Food sellers appear
              here automatically once their kitchen store is published.
            </p>
          </div>
        )}
      </div>

      <FoodFloatingTrayBar />
    </div>
  );
}
