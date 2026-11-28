import React, { useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Bell,
  CircleX,
  Heart,
  House,
  Moon,
  Search,
  ShoppingBag,
  Store,
  Sun,
  User,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import * as Haptics from "@/lib/haptics";
import { goTo } from "@/src/utils/navigation";
import { BREAKPOINTS, DESKTOP, useWindowWidth } from "@/src/utils/responsive";
import {
  filterItemsByModule,
  useCartStore,
} from "@/src/features/common/cart/store/cartStore";
import { useAuthStore } from "@/src/features/common/auth/store/authStore";
import { ModuleSwitcherButton } from "@/src/components/common/ModuleSwitcherButton";
import { TextInput } from "@/src/theme/components/TextInput";
import { useTheme } from "@/src/theme/Provider/ThemeProvider";
import splashIcon from "@/assets/images/icons/splash-icon.webp";
import { useFoodColors } from "../hooks/useFoodColors";

/**
 * Desktop-only top navbar for the Food catalog (web >= 1024px).
 * Mirrors Clothing DesktopNavbar & JeweleryDesktopNavbar 1:1 with the
 * Swiggy/Zomato warm Food palette. Returns null on mobile web.
 */
export default function FoodDesktopNavbar() {
  const width = useWindowWidth();
  const colors = useFoodColors();
  const theme = useTheme() as any;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);

  const isDesktop = width >= BREAKPOINTS.desktopMin;
  const allItems = useCartStore((s) => s.items);
  const trayCount = useMemo(
    () =>
      filterItemsByModule(allItems, "food").reduce(
        (sum, i) => sum + (i.quantity || 1),
        0,
      ),
    [allItems],
  );
  const { isAuthenticated } = useAuthStore();
  const isDark = theme.isDark ?? theme.text === "#ffffff";

  if (!isDesktop) return null;

  const go = (href: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    goTo(navigate, href as any);
  };

  const submitSearch = () => {
    const q = query.trim();
    go(q ? `/food/search?q=${encodeURIComponent(q)}` : "/food/search");
  };

  const isActive = (route: string) =>
    route === "/food"
      ? pathname === "/food" || pathname === "/food/"
      : pathname === route || pathname?.startsWith(`${route}/`);

  const navItem = (
    label: string,
    route: string,
    Icon: LucideIcon,
    badge?: number,
  ) => {
    const active = isActive(route);
    return (
      <button
        key={label}
        type="button"
        onClick={() => go(route)}
        aria-label={label}
        className="flex cursor-pointer flex-row items-center gap-[7px] rounded-full border px-3.5 py-[9px]"
        style={{
          backgroundColor: active ? colors.primary : "transparent",
          borderColor: active ? colors.primary : colors.border,
        }}
      >
        <Icon size={17} color={active ? colors.onPrimary : colors.mutedText} />
        <span
          className="text-sm font-bold"
          style={{ color: active ? colors.onPrimary : colors.ink }}
        >
          {label}
        </span>
        {typeof badge === "number" && badge > 0 ? (
          <span
            className="flex h-5 min-w-5 items-center justify-center rounded-full px-[5px] text-[11px] font-extrabold"
            style={{
              backgroundColor: active ? colors.onPrimary : colors.primary,
              color: active ? colors.primary : colors.onPrimary,
            }}
          >
            {badge > 99 ? "99+" : badge}
          </span>
        ) : null}
      </button>
    );
  };

  return (
    <div
      className="z-50 w-full border-b shadow-lg"
      style={{
        backgroundColor: colors.surface,
        borderBottomColor: colors.border,
      }}
    >
      <div
        className="mx-auto flex w-full flex-row items-center gap-6 px-6 pt-3.5 pb-3"
        style={{ maxWidth: DESKTOP.maxWidth }}
      >
        {/* Brand */}
        <button
          type="button"
          onClick={() => go("/food")}
          aria-label="Quick Bihar food home"
          className="cursor-pointer"
        >
          <div className="flex min-w-[190px] flex-row items-center gap-2.5">
            <img
              src={splashIcon}
              alt="QuickBihar logo - Food Delivery in Bihar"
              title="QuickBihar Food"
              className="h-[46px] w-[42px] rounded-xl object-contain"
            />
            <div className="text-left">
              <p
                className="text-[19px] leading-[22px] font-black tracking-tight"
                style={{ color: colors.ink }}
              >
                Quick Bihar
              </p>
              <p
                className="mt-[1px] text-[10px] font-extrabold tracking-[1.6px]"
                style={{ color: colors.primary }}
              >
                FOOD • BIHAR
              </p>
            </div>
          </div>
        </button>

        {/* Search */}
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={submitSearch}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="Search dishes, thalis, snacks, kitchens…"
          placeholderTextColor={colors.mutedText}
          returnKeyType="search"
          focusBorderColor={colors.primary}
          icon={
            <Search size={18} color={focused ? colors.primary : colors.mutedText} />
          }
          rightIcon={
            <>
              {query.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="cursor-pointer p-1"
                >
                  <CircleX size={18} color={colors.mutedText} />
                </button>
              ) : null}
              <button
                type="button"
                onClick={submitSearch}
                className="cursor-pointer rounded-full px-5 py-2.5 text-sm font-extrabold"
                style={{
                  backgroundColor: colors.primary,
                  color: colors.onPrimary,
                }}
              >
                Search
              </button>
            </>
          }
          containerStyle={{ marginBottom: 0, flex: 1, maxWidth: 560 }}
          inputContainerStyle={{
            backgroundColor: colors.cardMuted,
            borderWidth: 1.5,
            borderRadius: 999,
            paddingLeft: 16,
            paddingRight: 6,
            paddingVertical: 5,
          }}
          style={{ fontSize: 15, fontWeight: "500", color: colors.ink }}
        />

        {/* Nav */}
        <nav className="ml-auto flex flex-row items-center gap-2">
          {navItem("Home", "/food", House)}
          {navItem("Kitchens", "/food/kitchens", Store)}
          {navItem("Wishlist", "/food/wishlist", Heart)}
          {navItem("Tray", "/food/cart", ShoppingBag, trayCount)}
          {navItem(isAuthenticated ? "Account" : "Login", "/food/account", User)}
          <button
            type="button"
            onClick={() => go("/food/notifications")}
            aria-label="Notifications"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border"
            style={{ borderColor: colors.border }}
          >
            <Bell size={18} color={colors.ink} />
          </button>
          <ModuleSwitcherButton />
          <button
            type="button"
            onClick={() => theme.toggleMode?.()}
            aria-label="Toggle theme"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border"
            style={{ borderColor: colors.border }}
          >
            {isDark ? (
              <Sun size={18} color={colors.ink} />
            ) : (
              <Moon size={18} color={colors.ink} />
            )}
          </button>
        </nav>
      </div>
    </div>
  );
}
