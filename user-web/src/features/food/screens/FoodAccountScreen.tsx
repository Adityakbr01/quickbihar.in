import React from "react";
import {
  Bell,
  ChevronRight,
  Heart,
  Key,
  LogOut,
  MapPin,
  MessageCircle,
  Moon,
  Package,
  Sun,
  User,
  UtensilsCrossed,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import * as Haptics from "@/lib/haptics";
import {
  FOOD_MODULE_CONFIG,
  SUPPORT_WHATSAPP_INTL,
} from "@/src/constants";
import { useQueryClient } from "@tanstack/react-query";
import { logoutRequest } from "@/src/features/common/auth/api/auth.api";
import { useAuthStore } from "@/src/features/common/auth/store/authStore";
import { useCartStore } from "@/src/features/common/cart/store/cartStore";
import {
  selectWishlistIds,
  useWishlistStore,
} from "@/src/features/common/wishlist/store/wishlistStore";
import { useAccountStore } from "@/src/features/common/account/store/accountStore";
import PasswordEmailSetupSheet from "@/src/features/common/account/components/PasswordEmailSetupSheet";
import { ThemeToggle } from "@/src/components/common/ThemeToggle";
import { ModuleSwitcherButton } from "@/src/components/common/ModuleSwitcherButton";
import { useTheme } from "@/src/theme/Provider/ThemeProvider";
import { useFoodColors } from "../hooks/useFoodColors";

export default function FoodAccountScreen() {
  const colors = useFoodColors();
  const theme = useTheme();
  const navigate = useNavigate();

  const queryClient = useQueryClient();
  const { user, isAuthenticated, clearAuth } = useAuthStore();
  const wishlistItems = useWishlistStore((s) => s.items);
  const wishlistModules = useWishlistStore((s) => s.modules);
  const wishlistCached = useWishlistStore((s) => s.cachedProducts);
  const savedCount = selectWishlistIds(
    { items: wishlistItems, modules: wishlistModules, cachedProducts: wishlistCached },
    "food",
  ).length;
  const setPasswordSheetVisible = useAccountStore((s) => s.setPasswordSheetVisible);

  const handleLogout = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    try {
      await logoutRequest();
    } catch {}
    await clearAuth();
    queryClient.removeQueries({ queryKey: ["userProfile"] });
    await useCartStore.getState().clearCart().catch(() => {});
    navigate("/food", { replace: true });
  };

  const rows = [
    {
      icon: Package,
      label: "Your Food Orders",
      sub: "Live kitchen status, OTPs & receipts",
      route: "/food/orders",
    },
    {
      icon: Heart,
      label: "Saved Dishes",
      sub: `${savedCount} favorite dishes`,
      route: "/food/wishlist",
    },
    {
      icon: MapPin,
      label: "Delivery Addresses",
      sub: "Manage home, hostel & office pins",
      route: "/food/addresses",
    },
    {
      icon: Bell,
      label: "Food Notifications",
      sub: "Order updates & kitchen offers",
      route: "/food/notifications",
    },
  ];

  return (
    <div
      className="min-h-screen pb-28 md:pb-24"
      style={{ backgroundColor: colors.background }}
    >
      <div className="mx-auto max-w-[720px] px-4 py-6 md:px-6 md:py-8">
        <div
          className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <div className="flex items-center gap-3.5">
            <span
              className="flex h-12 w-12 items-center justify-center rounded-2xl text-white"
              style={{
                background: `linear-gradient(135deg, ${colors.primary}, ${colors.orange})`,
              }}
            >
              <User size={22} />
            </span>
            <div>
              <h1 className="text-lg font-black" style={{ color: colors.ink }}>
                {isAuthenticated ? user?.fullName || "Food Lover" : "QuickBihar Food Account"}
              </h1>
              <p className="text-xs" style={{ color: colors.mutedText }}>
                {isAuthenticated
                  ? user?.email || user?.phone
                  : "Sign in to order, track meals & save favorites"}
              </p>
            </div>
          </div>

          {!isAuthenticated ? (
            <button
              type="button"
              onClick={() => navigate("/food/auth/sign-in")}
              className="cursor-pointer rounded-xl px-4 py-2 text-xs font-extrabold"
              style={{ backgroundColor: colors.primary, color: colors.onPrimary }}
            >
              Sign In
            </button>
          ) : (
            <ModuleSwitcherButton compact />
          )}
        </div>

        {/* Food Quick Links */}
        <div
          className="mt-5 overflow-hidden rounded-3xl border"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          {rows.map((row, idx) => (
            <button
              key={row.route}
              type="button"
              onClick={() => navigate(row.route)}
              className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:opacity-90"
              style={{
                borderBottomWidth: idx < rows.length - 1 ? 1 : 0,
                borderBottomStyle: "solid",
                borderBottomColor: colors.border,
              }}
            >
              <div className="flex items-center gap-3">
                <row.icon size={18} color={colors.primary} />
                <div>
                  <p className="text-sm font-bold" style={{ color: colors.ink }}>
                    {row.label}
                  </p>
                  <p className="text-xs" style={{ color: colors.mutedText }}>
                    {row.sub}
                  </p>
                </div>
              </div>
              <ChevronRight size={16} color={colors.mutedText} />
            </button>
          ))}
        </div>

        {/* Appearance & Support */}
        <div
          className="mt-5 overflow-hidden rounded-3xl border"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <div
            className="flex items-center justify-between border-b px-5 py-4"
            style={{ borderColor: colors.border }}
          >
            <div className="flex items-center gap-3">
              {theme.isDark ? (
                <Moon size={18} color={colors.orange} />
              ) : (
                <Sun size={18} color={colors.orange} />
              )}
              <div>
                <p className="text-sm font-bold" style={{ color: colors.ink }}>
                  {theme.isDark ? "Dark Theme" : "Light Theme"}
                </p>
                <p className="text-xs" style={{ color: colors.mutedText }}>
                  Switch Swiggy/Zomato display palette
                </p>
              </div>
            </div>
            <ThemeToggle value={theme.isDark} onToggle={() => theme.toggleMode()} />
          </div>

          {isAuthenticated && (
            <button
              type="button"
              onClick={() => setPasswordSheetVisible(true)}
              className="flex w-full cursor-pointer items-center justify-between border-b px-5 py-4 text-left"
              style={{ borderColor: colors.border }}
            >
              <div className="flex items-center gap-3">
                <Key size={18} color={colors.primary} />
                <div>
                  <p className="text-sm font-bold" style={{ color: colors.ink }}>
                    Password &amp; Recovery Email
                  </p>
                  <p className="text-xs" style={{ color: colors.mutedText }}>
                    Secure your account credentials
                  </p>
                </div>
              </div>
              <ChevronRight size={16} color={colors.mutedText} />
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              window.open(
                `https://wa.me/${SUPPORT_WHATSAPP_INTL}?text=${encodeURIComponent(
                  "Hi QuickBihar Food Support, I need help with my order.",
                )}`,
                "_blank",
                "noopener,noreferrer",
              )
            }
            className="flex w-full cursor-pointer items-center justify-between px-5 py-4 text-left"
          >
            <div className="flex items-center gap-3">
              <MessageCircle size={18} color={colors.vegGreen} />
              <div>
                <p className="text-sm font-bold" style={{ color: colors.ink }}>
                  WhatsApp Food Support
                </p>
                <p className="text-xs" style={{ color: colors.mutedText }}>
                  {FOOD_MODULE_CONFIG.whatsappPhone} · {FOOD_MODULE_CONFIG.supportEmail}
                </p>
              </div>
            </div>
            <UtensilsCrossed size={15} color={colors.orange} />
          </button>
        </div>

        {isAuthenticated && (
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="mt-5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border py-3.5 text-sm font-extrabold"
            style={{
              borderColor: `${colors.danger}55`,
              backgroundColor: colors.surface,
              color: colors.danger,
            }}
          >
            <LogOut size={16} />
            Sign Out
          </button>
        )}
      </div>

      <PasswordEmailSetupSheet variant="food" />
    </div>
  );
}
