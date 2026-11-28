import React, { useMemo } from "react";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import * as Haptics from "@/lib/haptics";
import { APP_CURRENCY } from "@/src/constants";
import {
  filterItemsByModule,
  totalsForItems,
  useCartStore,
} from "@/src/features/common/cart/store/cartStore";
import { BREAKPOINTS, useWindowWidth } from "@/src/utils/responsive";
import { useFoodColors } from "../hooks/useFoodColors";

/**
 * Swiggy-inspired floating Tray CTA shown across Food browse screens
 * whenever there are Food items in the Tray.
 */
export const FoodFloatingTrayBar: React.FC = () => {
  const colors = useFoodColors();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const width = useWindowWidth();
  const isDesktop = width >= BREAKPOINTS.desktopMin;

  const allItems = useCartStore((s) => s.items);
  const foodItems = useMemo(
    () => filterItemsByModule(allItems, "food"),
    [allItems],
  );

  if (
    foodItems.length === 0 ||
    pathname.startsWith("/food/cart") ||
    pathname.startsWith("/food/checkout") ||
    pathname.startsWith("/food/order-success")
  ) {
    return null;
  }

  const totalQty = foodItems.reduce((sum, item) => sum + (item.quantity || 0), 0);
  const { subtotal } = totalsForItems(foodItems);

  return (
    <div
      className="fixed right-4 left-4 z-40 mx-auto max-w-[560px]"
      style={{ bottom: isDesktop ? 20 : 72 }}
    >
      <button
        type="button"
        onClick={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          navigate("/food/cart");
        }}
        className="flex w-full cursor-pointer items-center justify-between rounded-2xl px-4 py-3 text-left shadow-xl transition-transform active:scale-[0.99]"
        style={{
          background: `linear-gradient(90deg, ${colors.primary} 0%, #B91C1C 100%)`,
          color: colors.onPrimary,
        }}
      >
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
            <ShoppingBag size={18} color="#FFFFFF" />
          </span>
          <div>
            <p className="text-xs font-semibold text-white/90">
              {totalQty} {totalQty === 1 ? "Item" : "Items"} in Food Tray
            </p>
            <p className="text-sm font-black text-white">
              {APP_CURRENCY}
              {Math.round(subtotal).toLocaleString("en-IN")} · Extra charges may apply
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-extrabold tracking-wide uppercase">
          View Tray
          <ArrowRight size={14} />
        </span>
      </button>
    </div>
  );
};
