import React from "react";
import { ArrowRight, Clock, Leaf, MapPin, ShieldCheck, UtensilsCrossed } from "lucide-react";
import { useNavigate } from "react-router-dom";
import * as Haptics from "@/lib/haptics";
import { APP_CURRENCY } from "@/src/constants";
import { useFoodColors } from "../hooks/useFoodColors";
import type { FoodKitchen } from "../api/food.api";

interface KitchenCardProps {
  kitchen: FoodKitchen;
}

export const KitchenCard: React.FC<KitchenCardProps> = ({ kitchen }) => {
  const colors = useFoodColors();
  const navigate = useNavigate();
  const cfg = kitchen.foodConfig || {};
  const isOpen = kitchen.isOpen !== false;
  const rawCuisines = cfg.cuisineTypes || cfg.cuisines;
  const cuisines = Array.isArray(rawCuisines) ? rawCuisines.slice(0, 3) : [];
  const prepTime = Number(cfg.avgPrepTimeMinutes || 0);

  const openKitchen = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    navigate(`/food/kitchen/${kitchen._id}`);
  };

  return (
    <button
      type="button"
      onClick={openKitchen}
      className="group flex w-full cursor-pointer flex-col overflow-hidden rounded-2xl border text-left transition-all hover:-translate-y-0.5 hover:shadow-md"
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        opacity: isOpen ? 1 : 0.85,
      }}
    >
      <div
        className="relative h-40 w-full overflow-hidden"
        style={{ backgroundColor: colors.cardMuted }}
      >
        {kitchen.bannerUrl || kitchen.logoUrl ? (
          <img
            src={kitchen.bannerUrl || kitchen.logoUrl}
            alt={kitchen.name}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <UtensilsCrossed size={34} color={colors.orange} />
          </div>
        )}

        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(0,0,0,0.05) 30%, rgba(17,16,18,0.72) 100%)",
          }}
        />

        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          {cfg.isPureVeg && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow"
              style={{ backgroundColor: colors.vegGreen }}
            >
              <Leaf size={10} />
              PURE VEG
            </span>
          )}
          <span
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow"
            style={{
              backgroundColor: isOpen ? colors.ratingGreen : "#52525B",
            }}
          >
            {isOpen ? "OPEN NOW" : "CLOSED"}
          </span>
        </div>

        <div className="absolute right-3 bottom-3 left-3 flex items-end justify-between gap-2 text-white">
          <div className="min-w-0">
            <h3 className="line-clamp-1 text-base font-extrabold">{kitchen.name}</h3>
            {cuisines.length > 0 && (
              <p className="line-clamp-1 text-[11px] text-white/85">
                {cuisines.join(" · ")}
              </p>
            )}
          </div>
          {prepTime > 0 && (
            <span
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold"
              style={{
                backgroundColor: "rgba(255,255,255,0.92)",
                color: "#282C3F",
              }}
            >
              <Clock size={11} color="#FC8019" />
              {prepTime} min
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-2.5 p-3.5">
        <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: colors.mutedText }}>
          {kitchen.address?.city && (
            <span className="inline-flex items-center gap-1">
              <MapPin size={12} color={colors.orange} />
              {kitchen.address.city}
              {typeof kitchen.distanceKm === "number"
                ? ` · ${kitchen.distanceKm.toFixed(1)} km`
                : ""}
            </span>
          )}
          {typeof kitchen.productCount === "number" && (
            <span>· {kitchen.productCount} dishes</span>
          )}
        </div>

        <div
          className="flex items-center justify-between border-t pt-2.5 text-xs"
          style={{ borderColor: colors.border }}
        >
          <span style={{ color: colors.mutedText }}>
            {cfg.minOrderAmount
              ? `Min ${APP_CURRENCY}${cfg.minOrderAmount}`
              : "No min order"}
            {cfg.packagingFee
              ? ` · ${APP_CURRENCY}${cfg.packagingFee} pkg`
              : ""}
          </span>
          <span
            className="inline-flex items-center gap-1 font-bold"
            style={{ color: colors.primary }}
          >
            {cfg.fssaiNumber ? (
              <ShieldCheck size={12} color={colors.vegGreen} />
            ) : null}
            View Menu
            <ArrowRight size={13} />
          </span>
        </div>
      </div>
    </button>
  );
};
