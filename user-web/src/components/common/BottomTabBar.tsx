import React, { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { goTo } from "@/src/utils/navigation";
import {
  Bike,
  House,
  LayoutGrid,
  Search,
  ShoppingBag,
  ShoppingCart,
  Store,
  User,
  UtensilsCrossed,
} from "lucide-react";
import * as Haptics from "@/lib/haptics";
import { useTheme } from "@/src/theme/Provider/ThemeProvider";
import {
  filterItemsByModule,
  useCartStore,
} from "@/src/features/common/cart/store/cartStore";
import {
  getRoleName,
  RIDER_ROLE_ALIAS,
  RoleEnum,
  useAuthStore,
} from "@/src/features/common/auth/store/authStore";
import { useColors as useJeweleryColors } from "@/src/features/Jewelery/hooks/useColors";
import { useFoodColors } from "@/src/features/food/hooks/useFoodColors";
import { BREAKPOINTS, useWindowWidth } from "@/src/utils/responsive";
import { cn } from "@/src/lib/utils";

/**
 * Jewelry tab bar — mirrors mobile `app/jewelery/(tabs)/_layout.tsx`:
 * Home · Collections · Wishlist · Bag · Account, Feather icons,
 * gold active tint. Shown on every /jewelery* route so jewelry
 * never renders the clothing tab set.
 */
const JeweleryTabBar: React.FC<{
  pathname: string;
  onPress: (route: string) => void;
}> = ({ pathname, onPress }) => {
  const colors = useJeweleryColors();
  const jeweleryCount = useCartStore(
    (s) => filterItemsByModule(s.items, "jewelery").length,
  );
  const [pressedTab, setPressedTab] = useState<string | null>(null);

  const tabs = [
    { name: "home", label: "Home", icon: House, route: "/jewelery" },
    {
      name: "collections",
      label: "Collections",
      icon: LayoutGrid,
      route: "/jewelery/collections",
    },
    {
      name: "search",
      label: "Search",
      icon: Search,
      route: "/jewelery/search",
    },
    {
      name: "bag",
      label: "Bag",
      icon: ShoppingBag,
      route: "/jewelery/cart",
      badge: jeweleryCount,
    },
    {
      name: "account",
      label: "Account",
      icon: User,
      route: "/jewelery/account",
    },
  ];

  const isActive = (route: string) => {
    if (route === "/jewelery") {
      return pathname === "/jewelery" || pathname === "/jewelery/";
    }
    if (route === "/jewelery/cart") {
      return (
        pathname === "/jewelery/cart" ||
        pathname === "/jewelry/cart" ||
        pathname.startsWith("/jewelery/cart/")
      );
    }
    if (route === "/jewelery/account") {
      return (
        pathname === "/jewelery/account" ||
        pathname.startsWith("/jewelery/account/") ||
        pathname.startsWith("/jewelery/orders") ||
        pathname.startsWith("/jewelery/addresses") ||
        pathname.startsWith("/jewelery/profile") ||
        pathname.startsWith("/jewelery/wishlist")
      );
    }
    return pathname === route || pathname.startsWith(`${route}/`);
  };

  const handleTabPress = (route: string) => {
    if (isActive(route)) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    onPress(route);
  };

  return (
    <nav
      className="fixed right-0 bottom-0 left-0 z-[9999] flex h-[calc(60px+env(safe-area-inset-bottom))] max-h-[calc(60px+env(safe-area-inset-bottom))] min-h-[calc(60px+env(safe-area-inset-bottom))] shrink-0 flex-row items-center justify-around overflow-hidden border-t px-0 py-1"
      style={{ backgroundColor: colors.ivory, borderTopColor: colors.midGray }}
      aria-label="Jewelery tabs"
      role="tablist"
    >
      {tabs.map((tab) => {
        const active = isActive(tab.route);
        const color = active ? colors.gold : colors.warmGray;
        return (
          <button
            key={tab.name}
            type="button"
            onClick={() => handleTabPress(tab.route)}
            onMouseDown={() => setPressedTab(tab.name)}
            onMouseUp={() => setPressedTab(null)}
            onMouseLeave={() => setPressedTab(null)}
            role="tab"
            aria-selected={active}
            aria-label={tab.label}
            className="flex flex-1 cursor-pointer flex-col items-center justify-center py-1 transition-opacity"
            style={{ opacity: pressedTab === tab.name ? 0.7 : 1 }}
          >
            <span className="relative flex h-[26px] w-7 items-center justify-center">
              <tab.icon size={21} color={color} />
              {typeof tab.badge === "number" && tab.badge > 0 ? (
                <span
                  className="absolute -top-1 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-extrabold text-white"
                  style={{ backgroundColor: colors.gold }}
                >
                  {tab.badge > 99 ? "99+" : tab.badge}
                </span>
              ) : null}
            </span>
            <span
              className="mt-0.5 truncate text-[9px] tracking-[0.8px]"
              style={{ color }}
            >
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};

export const BottomTabBar: React.FC = () => {
  const width = useWindowWidth();
  const theme = useTheme() as any;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user, isAuthenticated } = useAuthStore();
  const [pressedTab, setPressedTab] = useState<string | null>(null);

  const isDesktop = width >= BREAKPOINTS.desktopMin;
  const cartCount = useCartStore(
    (s) => filterItemsByModule(s.items, "clothing").length,
  );

  const roleName = getRoleName(user?.role);
  const isRider =
    roleName === RoleEnum.DELIVERY || roleName === RIDER_ROLE_ALIAS;

  // Bottom tab bar only renders on mobile screen sizes (< 1024px)
  if (isDesktop) return null;

  // Auth flows are full-screen tasks — never show tabs behind them.
  if (
    pathname === "/auth" ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/jewelery/auth/") ||
    pathname.startsWith("/food/auth/")
  ) {
    return null;
  }

  // In QuickBihar, all Jewelry routes start with /jewelery or /jewelry,
  // all Food routes start with /food, and Clothing owns the remaining routes.
  const isJewelery =
    pathname.startsWith("/jewelery") || pathname.startsWith("/jewelry");
  const isFood = pathname === "/food" || pathname.startsWith("/food/");

  const pressTab = (route: string) => {
    try {
      (Haptics as any)?.impactAsync?.(
        (Haptics as any)?.ImpactFeedbackStyle?.Heavy,
      );
    } catch {}
    goTo(navigate, route as any);
  };

  // Jewelry gets its own 5-tab bar (mobile parity) — never the clothing set.
  if (isJewelery) {
    return <JeweleryTabBar pathname={pathname} onPress={pressTab} />;
  }

  if (isFood) {
    return <FoodTabBar pathname={pathname} onPress={pressTab} />;
  }

  const homeRoute = "/clothing/home";
  const searchRoute = "/clothing/search";
  const cartRoute = "/clothing/cart";
  const accountRoute = "/clothing/account";

  const tabs = [
    {
      name: "home",
      label: "Home",
      icon: House,
      activeIcon: House,
      route: homeRoute,
    },
    {
      name: "search",
      label: "Search",
      icon: Search,
      activeIcon: Search,
      route: searchRoute,
    },
    {
      name: "cart",
      label: "Cart",
      icon: ShoppingCart,
      activeIcon: ShoppingCart,
      route: cartRoute,
      badge: cartCount,
    },
    {
      name: "account",
      label: "Account",
      icon: User,
      activeIcon: User,
      route: accountRoute,
    },
  ];

  if (isRider) {
    tabs.push({
      name: "rider",
      label: "Rider",
      icon: Bike,
      activeIcon: Bike,
      route: "/rider",
    });
  }

  const isTabActive = (tabRoute: string) => {
    if (pathname === tabRoute) return true;
    if (
      tabRoute === "/clothing/home" &&
      (pathname === "/" ||
        pathname === "/clothing/home" ||
        pathname === "/clothing" ||
        pathname.startsWith("/product/") ||
        pathname.startsWith("/mall/") ||
        pathname.startsWith("/category/") ||
        pathname.startsWith("/top-selling") ||
        pathname.startsWith("/malls") ||
        pathname.startsWith("/locations/"))
    )
      return true;
    if (
      tabRoute === "/clothing/cart" &&
      (pathname === "/clothing/cart" ||
        pathname === "/cart" ||
        pathname === "/bag" ||
        pathname.startsWith("/checkout") ||
        pathname.startsWith("/order-success"))
    )
      return true;
    if (
      tabRoute === "/clothing/search" &&
      (pathname === "/clothing/search" || pathname === "/search")
    )
      return true;
    if (
      tabRoute === "/clothing/account" &&
      (pathname === "/clothing/account" ||
        pathname === "/account" ||
        pathname.startsWith("/account/") ||
        pathname.startsWith("/orders") ||
        pathname.startsWith("/order") ||
        pathname.startsWith("/addresses") ||
        pathname.startsWith("/address") ||
        pathname.startsWith("/profile"))
    )
      return true;
    return false;
  };

  const handlePress = (tab: (typeof tabs)[0]) => {
    try {
      (Haptics as any)?.impactAsync?.(
        (Haptics as any)?.ImpactFeedbackStyle?.Heavy,
      );
    } catch {}

    if (isTabActive(tab.route)) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    goTo(navigate, tab.route as any);
  };

  return (
    <nav
      className="fixed right-0 bottom-0 left-0 z-[9999] flex h-[calc(60px+env(safe-area-inset-bottom))] max-h-[calc(60px+env(safe-area-inset-bottom))] min-h-[calc(60px+env(safe-area-inset-bottom))] shrink-0 flex-row items-center justify-around overflow-hidden border-t px-0 py-1"
      style={{
        backgroundColor: theme.background,
        borderTopColor: theme.border || "rgba(0,0,0,0.08)",
      }}
      aria-label="Main tabs"
      role="tablist"
    >
      {tabs.map((tab) => {
        const active = isTabActive(tab.route);
        const TabIcon = active ? tab.activeIcon : tab.icon;
        // Inactive tabs must keep ≥4.5:1 contrast in BOTH themes: dark needs
        // the lighter gray (#a1a1a6 on near-black ≈ 5.3:1), light needs the
        // darker one (#636366 on white ≈ 5.9:1).
        const isDark = (theme as any).isDark ?? theme.text === "#ffffff";
        const color = active
          ? theme.primary || theme.iconColor || "#4F46E5"
          : isDark
            ? "#a1a1a6"
            : "#636366";

        return (
          <button
            key={tab.name}
            type="button"
            onClick={() => handlePress(tab)}
            onMouseDown={() => setPressedTab(tab.name)}
            onMouseUp={() => setPressedTab(null)}
            onMouseLeave={() => setPressedTab(null)}
            role="tab"
            aria-selected={active}
            aria-label={tab.label}
            className={cn(
              "flex flex-1 cursor-pointer flex-col items-center justify-center py-1 transition-opacity",
            )}
            style={{ opacity: pressedTab === tab.name ? 0.7 : 1 }}
          >
            <span className="relative flex h-[26px] w-7 items-center justify-center">
              <TabIcon size={22} color={color} />
              {typeof tab.badge === "number" && tab.badge > 0 ? (
                <span
                  className="absolute -top-1 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-extrabold text-white"
                  style={{ backgroundColor: theme.primary || "#4F46E5" }}
                >
                  {tab.badge > 99 ? "99+" : tab.badge}
                </span>
              ) : null}
            </span>
            <span
              className="mt-0.5 truncate text-[10px] tracking-wide"
              style={{ color, fontWeight: active ? "700" : "500" }}
            >
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};

/**
 * Food 5-tab bar: Home · Kitchens · Search · Tray · Account.
 * Shown on all /food* routes on mobile so Food never inherits Clothing tabs.
 */
const FoodTabBar: React.FC<{
  pathname: string;
  onPress: (route: string) => void;
}> = ({ pathname, onPress }) => {
  const colors = useFoodColors();
  const foodCount = useCartStore((s) =>
    filterItemsByModule(s.items, "food").reduce(
      (sum, item) => sum + (item.quantity || 1),
      0,
    ),
  );
  const [pressedTab, setPressedTab] = useState<string | null>(null);

  const tabs = [
    { name: "home", label: "Food", icon: UtensilsCrossed, route: "/food" },
    { name: "kitchens", label: "Kitchens", icon: Store, route: "/food/kitchens" },
    { name: "search", label: "Search", icon: Search, route: "/food/search" },
    {
      name: "cart",
      label: "Tray",
      icon: ShoppingBag,
      route: "/food/cart",
      badge: foodCount,
    },
    { name: "account", label: "Account", icon: User, route: "/food/account" },
  ];

  const isActive = (route: string) => {
    if (route === "/food") {
      return pathname === "/food" || pathname === "/food/" || pathname.startsWith("/food/dish/");
    }
    if (route === "/food/kitchens") {
      return pathname.startsWith("/food/kitchen");
    }
    if (route === "/food/search") {
      return pathname.startsWith("/food/search") || pathname.startsWith("/food/veg");
    }
    if (route === "/food/cart") {
      return pathname.startsWith("/food/cart") || pathname.startsWith("/food/checkout");
    }
    if (route === "/food/account") {
      return (
        pathname.startsWith("/food/account") ||
        pathname.startsWith("/food/orders") ||
        pathname.startsWith("/food/order") ||
        pathname.startsWith("/food/addresses") ||
        pathname.startsWith("/food/address-form") ||
        pathname.startsWith("/food/wishlist") ||
        pathname.startsWith("/food/notifications")
      );
    }
    return pathname === route;
  };

  return (
    <nav
      className="fixed right-0 bottom-0 left-0 z-[9999] flex h-[calc(60px+env(safe-area-inset-bottom))] max-h-[calc(60px+env(safe-area-inset-bottom))] min-h-[calc(60px+env(safe-area-inset-bottom))] shrink-0 flex-row items-center justify-around overflow-hidden border-t px-0 py-1"
      style={{
        backgroundColor: colors.surface,
        borderTopColor: colors.border,
      }}
      aria-label="Food navigation tabs"
      role="tablist"
    >
      {tabs.map((tab) => {
        const active = isActive(tab.route);
        const TabIcon = tab.icon;
        const tint = active ? colors.primary : colors.mutedText;
        return (
          <button
            key={tab.name}
            type="button"
            onClick={() => onPress(tab.route)}
            onMouseDown={() => setPressedTab(tab.name)}
            onMouseUp={() => setPressedTab(null)}
            onMouseLeave={() => setPressedTab(null)}
            role="tab"
            aria-selected={active}
            aria-label={tab.label}
            className="flex flex-1 cursor-pointer flex-col items-center justify-center py-1 transition-opacity"
            style={{ opacity: pressedTab === tab.name ? 0.7 : 1 }}
          >
            <span className="relative flex h-[26px] w-7 items-center justify-center">
              <TabIcon size={20} color={tint} />
              {typeof tab.badge === "number" && tab.badge > 0 ? (
                <span
                  className="absolute -top-1 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-extrabold text-white"
                  style={{ backgroundColor: colors.primary }}
                >
                  {tab.badge > 99 ? "99+" : tab.badge}
                </span>
              ) : null}
            </span>
            <span
              className="mt-0.5 truncate text-[10px] tracking-wide"
              style={{ color: tint, fontWeight: active ? "700" : "500" }}
            >
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};

export default BottomTabBar;
