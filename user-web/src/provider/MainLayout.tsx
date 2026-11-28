import React, { Suspense, lazy, useEffect } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useParams,
  useLocation,
} from "react-router-dom";
import { QueryProvider } from "@/src/provider/QueryProvider";
import { ThemeProvider, useTheme } from "@/src/theme/Provider/ThemeProvider";
import SocketListenerMount from "@/src/provider/SocketListenerMount";
import { useAuthStore } from "@/src/features/common/auth/store/authStore";
import { useModuleStore } from "@/src/store/useModuleStore";
import { APP_MODULES } from "@/src/constants/modules";
import { ErrorBoundary } from "@/src/components/common/ErrorBoundary";
import { HelmetProvider } from "react-helmet-async";
import SeoRouter from "@/src/seo/SeoRouter";
import { normalizeExpoPathForWeb } from "@/src/utils/navigation";
import DesktopNavbar from "@/src/features/clothing/home/components/DesktopNavbar";
import JeweleryDesktopNavbar from "@/src/features/Jewelery/components/JeweleryDesktopNavbar";
import FoodDesktopNavbar from "@/src/features/food/components/FoodDesktopNavbar";
import BottomTabBar from "@/src/components/common/BottomTabBar";
import ScrollRestoration from "@/src/components/common/ScrollRestoration";

// Core shopping home — eager (first paint).
import ClothingHomeScreen from "@/src/features/clothing/home";

// Everything else — route-split (lazy) so the entry chunk stays lean.
// React Query dedupes data; SeoRouter + prerender cover SEO for these routes.
const ClothingSearchScreen = lazy(
  () => import("@/src/features/clothing/search"),
);
const TopSellingScreen = lazy(
  () => import("@/src/features/clothing/home/top-selling"),
);
const MallDetailScreen = lazy(
  () => import("@/src/features/clothing/home/mall-detail"),
);
const MallsListScreen = lazy(
  () => import("@/src/features/clothing/home/malls-list"),
);
const ProductDetailScreen = lazy(
  () => import("@/src/features/clothing/product"),
);
const CategoryDetailScreen = lazy(
  () => import("@/src/features/common/category/screens/CategoryDetailScreen"),
);
const AccountMain = lazy(
  () => import("@/src/features/common/account/screens/AccountMain"),
);
const ProfileInfoScreen = lazy(
  () =>
    import("@/src/features/common/profileInfo/screen/ProfileInfoScreen"),
);
const AddressFormScreen = lazy(
  () => import("@/src/features/common/address/screen/AddressFormScreen"),
);
const SavedAddressesScreen = lazy(
  () => import("@/src/features/common/address/screen/SavedAddressesScreen"),
);
const CartContent = lazy(
  () => import("@/src/features/common/cart/screen/CartContent"),
);
const CheckoutScreen = lazy(
  () => import("@/src/features/common/order/screen/CheckoutScreen"),
);
const OrderDetailScreen = lazy(
  () => import("@/src/features/common/order/screen/OrderDetailScreen"),
);
const OrderListScreen = lazy(
  () => import("@/src/features/common/order/screen/OrderListScreen"),
);
const OrderSuccessScreen = lazy(
  () => import("@/src/features/common/order/screen/OrderSuccessScreen"),
);
const WishlistScreen = lazy(
  () => import("@/src/features/common/wishlist/screen/WishlistScreen"),
);
const NotificationScreen = lazy(
  () => import("@/src/features/common/notification/screens/NotificationScreen"),
);
const RiderWorkspaceScreen = lazy(
  () => import("@/src/features/Delivery/screens/RiderWorkspaceScreen"),
);
const OnboardingScreen = lazy(
  () => import("@/src/features/Onboarding/screens/OnboardingScreen"),
);
const AuthScreen = lazy(
  () => import("@/src/features/common/auth/screen/auth.screen"),
);

// Jewelery Screens (lazy — separate module bundle)
const JeweleryHomeScreen = lazy(
  () => import("@/src/features/Jewelery/home"),
);
const JeweleryCartScreen = lazy(
  () => import("@/src/features/Jewelery/cart"),
);
const JeweleryCheckoutScreen = lazy(
  () => import("@/src/features/Jewelery/checkout"),
);
const JeweleryCollectionsScreen = lazy(
  () => import("@/src/features/Jewelery/collections"),
);
const JeweleryProductDetailScreen = lazy(
  () => import("@/src/features/Jewelery/product-detail"),
);
const JeweleryAccountScreen = lazy(
  () => import("@/src/features/Jewelery/account"),
);
const JeweleryAddressFormScreen = lazy(
  () => import("@/src/features/Jewelery/address-form"),
);
const JeweleryAddressesScreen = lazy(
  () => import("@/src/features/Jewelery/addresses"),
);
const JeweleryOrderDetailScreen = lazy(
  () => import("@/src/features/Jewelery/order-detail"),
);
const JeweleryOrderSuccessScreen = lazy(
  () => import("@/src/features/Jewelery/order-success"),
);
const JeweleryOrdersScreen = lazy(
  () => import("@/src/features/Jewelery/orders"),
);
const JewelerySearchScreen = lazy(
  () => import("@/src/features/Jewelery/search"),
);
const JeweleryTryOnScreen = lazy(() =>
  import("@/src/features/Jewelery/try-on").then((m) => ({
    default: m.JeweleryTryOnScreen,
  })),
);
const JeweleryWishlistScreen = lazy(
  () => import("@/src/features/Jewelery/wishlist"),
);

// Food Screens (lazy — separate Swiggy/Zomato-styled module bundle)
const FoodHomeScreen = lazy(
  () => import("@/src/features/food/screens/FoodHomeScreen"),
);
const FoodKitchensScreen = lazy(
  () => import("@/src/features/food/screens/FoodKitchensScreen"),
);
const FoodKitchenDetailScreen = lazy(
  () => import("@/src/features/food/screens/FoodKitchenDetailScreen"),
);
const FoodSearchScreen = lazy(
  () => import("@/src/features/food/screens/FoodSearchScreen"),
);
const FoodDishDetailScreen = lazy(
  () => import("@/src/features/food/screens/FoodDishDetailScreen"),
);
const FoodCartScreen = lazy(
  () => import("@/src/features/food/screens/FoodCartScreen"),
);
const FoodCheckoutScreen = lazy(
  () => import("@/src/features/food/screens/FoodCheckoutScreen"),
);
const FoodOrdersScreen = lazy(
  () => import("@/src/features/food/screens/FoodOrdersScreen"),
);
const FoodOrderDetailScreen = lazy(
  () => import("@/src/features/food/screens/FoodOrderDetailScreen"),
);
const FoodOrderSuccessScreen = lazy(
  () => import("@/src/features/food/screens/FoodOrderSuccessScreen"),
);
const FoodWishlistScreen = lazy(
  () => import("@/src/features/food/screens/FoodWishlistScreen"),
);
const FoodAccountScreen = lazy(
  () => import("@/src/features/food/screens/FoodAccountScreen"),
);

const LocationDetailScreen = lazy(
  () => import("@/src/features/common/locations/screens/LocationDetailScreen"),
);
/** Minimal route-loading fallback (lazy chunks). */
function RouteLoader() {
  return (
    <div
      className="flex flex-1 items-center justify-center"
      style={{ minHeight: "50vh" }}
    >
      <span
        className="block h-9 w-9 animate-spin rounded-full border-[3px] border-t-transparent"
        style={{ borderColor: "#E11D4830", borderTopColor: "#E11D48" }}
      />
    </div>
  );
}

function MallDetailRoute() {
  const { slug } = useParams<{ slug: string }>();
  return <MallDetailScreen id={slug || ""} />;
}

function ProductDetailRoute() {
  const { id } = useParams<{ id: string }>();
  return <ProductDetailScreen id={id || ""} />;
}

function CategoryDetailRoute() {
  const { slug } = useParams<{ slug: string }>();
  return <CategoryDetailScreen slug={slug || ""} />;
}

function RootRedirect() {
  const { currentModuleId } = useModuleStore();
  const activeModule =
    APP_MODULES.find((m) => m.id === currentModuleId) || APP_MODULES[0];
  // Normalize: handles legacy "/(tabs)/clothing/home" left over from mobile.
  const targetRoute = normalizeExpoPathForWeb(activeModule.route);
  return <Navigate to={targetRoute} replace />;
}

function LegacyRedirect() {
  // Handles pasted/bookmarked Expo URLs (e.g. "/(tabs)/clothing/home",
  // "/jewelery/(tabs)/cart") and any in-app goTo/replaceTo to those paths.
  // Preserves the destination instead of bouncing to the module home.
  // Without this, react-router hits "*" and blank-loops.
  const location = useLocation();
  const fullPath = `${location.pathname}${location.search}${location.hash}`;
  const cleanPath = normalizeExpoPathForWeb(fullPath);
  // If normalization didn't change anything and it's still unknown,
  // fall back to the module home instead of looping.
  if (cleanPath === fullPath) {
    return <RootRedirect />;
  }
  return <Navigate to={cleanPath} replace />;
}

function ThemedChrome() {
  const theme = useTheme();

  useEffect(() => {
    document.body.style.backgroundColor = theme.background;
    document.body.style.color = theme.text;
  }, [theme]);

  return null;
}

function ModuleSync() {
  const location = useLocation();
  const setModule = useModuleStore((s) => s.setModule);

  useEffect(() => {
    const isJewelery =
      location.pathname === "/jewelery" ||
      location.pathname.startsWith("/jewelery/") ||
      location.pathname === "/jewelry" ||
      location.pathname.startsWith("/jewelry/");
    const isFood =
      location.pathname === "/food" ||
      location.pathname.startsWith("/food/");
    setModule(isFood ? "food" : isJewelery ? "jewelery" : "clothing");
  }, [location.pathname, setModule]);

  return null;
}

function MainLayout() {
  const theme = useTheme();
  const location = useLocation();
  const isJeweleryRoute =
    location.pathname === "/jewelery" ||
    location.pathname.startsWith("/jewelery/") ||
    location.pathname === "/jewelry" ||
    location.pathname.startsWith("/jewelry/");
  const isFoodRoute =
    location.pathname === "/food" ||
    location.pathname.startsWith("/food/");
  // Auth flows are full-screen tasks — no navbars behind them.
  const isAuthRoute =
    location.pathname === "/auth" ||
    location.pathname.startsWith("/auth/") ||
    location.pathname.startsWith("/jewelery/auth/") ||
    location.pathname.startsWith("/food/auth/");

  return (
    <div
      style={{ flex: 1, backgroundColor: theme.background, minHeight: "100vh" }}
    >
      <ThemedChrome />
      <ModuleSync />
      <ScrollRestoration />
      <SeoRouter />
      <SocketListenerMount />
      <>
        {isAuthRoute ? null : isJeweleryRoute ? (
          <JeweleryDesktopNavbar />
        ) : isFoodRoute ? (
          <FoodDesktopNavbar />
        ) : (
          <DesktopNavbar />
        )}
        <Suspense fallback={<RouteLoader />}>
          <div
            className={
              isAuthRoute
                ? undefined
                : "max-lg:pb-[calc(60px+env(safe-area-inset-bottom))]"
            }
          >
            <Routes>
            <Route path="/" element={<RootRedirect />} />
            {/* Legacy Expo URLs: "/(tabs)/clothing/home" -> "/clothing/home" */}
            <Route
              path="/(tabs)/clothing/home"
              element={<ClothingHomeScreen />}
            />
            <Route
              path="/(tabs)/clothing/search"
              element={<ClothingSearchScreen />}
            />
            <Route path="/(tabs)/clothing/cart" element={<CartContent />} />
            <Route path="/(tabs)/clothing/account" element={<AccountMain />} />
            <Route
              path="/(tabs)/clothing/checkout"
              element={<CheckoutScreen />}
            />
            <Route
              path="/(tabs)/clothing/rider"
              element={<RiderWorkspaceScreen />}
            />

            {/* Clothing & Main Routes */}
            <Route
              path="/clothing"
              element={<Navigate to="/clothing/home" replace />}
            />
            <Route path="/clothing/home" element={<ClothingHomeScreen />} />
            <Route path="/clothing/search" element={<ClothingSearchScreen />} />
            <Route path="/clothing/cart" element={<CartContent />} />
            <Route path="/cart" element={<CartContent />} />
            <Route path="/bag" element={<CartContent />} />
            <Route path="/clothing/account" element={<AccountMain />} />
            <Route path="/clothing/checkout" element={<CheckoutScreen />} />
            <Route path="/clothing/rider" element={<RiderWorkspaceScreen />} />

            <Route path="/top-selling" element={<TopSellingScreen />} />
            <Route path="/malls" element={<MallsListScreen />} />
            <Route path="/mall/:slug" element={<MallDetailRoute />} />
            <Route path="/product/:id" element={<ProductDetailRoute />} />
            <Route path="/category/:slug" element={<CategoryDetailRoute />} />

            {/* Buxar location hubs — restored hyperlocal SEO pages */}
            <Route path="/locations/bihar/buxar" element={<LocationDetailScreen />} />
            <Route path="/locations/bihar/buxar/:slug" element={<LocationDetailScreen />} />

            {/* Account Routes */}
            <Route path="/account" element={<AccountMain />} />
            <Route
              path="/account/addresses"
              element={<SavedAddressesScreen />}
            />
            <Route
              path="/account/address-form"
              element={<AddressFormScreen />}
            />
            <Route path="/account/orders" element={<OrderListScreen />} />
            <Route path="/account/orders/:id" element={<OrderDetailScreen />} />
            <Route
              path="/account/profile-info"
              element={<ProfileInfoScreen />}
            />
            <Route path="/account/profile" element={<ProfileInfoScreen />} />
            <Route path="/profile" element={<ProfileInfoScreen />} />
            <Route path="/account/wishlist" element={<WishlistScreen />} />
            <Route
              path="/account/notifications"
              element={<NotificationScreen />}
            />

            {/* Orders */}
            <Route path="/orders" element={<OrderListScreen />} />
            <Route path="/order/:id" element={<OrderDetailScreen />} />
            <Route path="/orders/:id" element={<OrderDetailScreen />} />
            <Route path="/order-detail" element={<OrderDetailScreen />} />
            <Route path="/order-detail/:id" element={<OrderDetailScreen />} />
            <Route path="/checkout" element={<CheckoutScreen />} />
            <Route path="/order-success" element={<OrderSuccessScreen />} />
            <Route
              path="/order-success/:orderId"
              element={<OrderSuccessScreen />}
            />

            {/* Other Modules */}
            <Route path="/rider" element={<RiderWorkspaceScreen />} />
            <Route path="/Onboarding" element={<OnboardingScreen />} />

            {/* Auth (common sign-in used by every module's guest flows) */}
            <Route path="/auth" element={<AuthScreen />} />

            {/* Jewelery Module */}
            <Route path="/jewelery" element={<JeweleryHomeScreen />} />
            <Route
              path="/jewelry"
              element={<Navigate to="/jewelery" replace />}
            />
            <Route
              path="/jewelery/collections"
              element={<JeweleryCollectionsScreen />}
            />
            <Route path="/jewelery/cart" element={<JeweleryCartScreen />} />
            <Route path="/jewelry/cart" element={<JeweleryCartScreen />} />
            <Route path="/jewelery/bag" element={<JeweleryCartScreen />} />
            <Route
              path="/jewelery/checkout"
              element={<JeweleryCheckoutScreen />}
            />
            <Route path="/jewelery/try-on" element={<JeweleryTryOnScreen />} />
            <Route
              path="/jewelery/account"
              element={<JeweleryAccountScreen />}
            />
            <Route
              path="/jewelery/account/orders"
              element={<JeweleryOrdersScreen />}
            />
            <Route
              path="/jewelery/account/orders/:id"
              element={<JeweleryOrderDetailScreen />}
            />
            <Route
              path="/jewelery/account/addresses"
              element={<JeweleryAddressesScreen />}
            />
            <Route
              path="/jewelery/account/address-form"
              element={<JeweleryAddressFormScreen />}
            />
            <Route
              path="/jewelery/account/profile-info"
              element={<ProfileInfoScreen />}
            />
            <Route
              path="/jewelery/account/profile"
              element={<ProfileInfoScreen />}
            />
            <Route
              path="/jewelery/account/wishlist"
              element={<JeweleryWishlistScreen />}
            />
            <Route
              path="/jewelery/account/notifications"
              element={<NotificationScreen />}
            />
            <Route
              path="/jewelery/profile-info"
              element={<ProfileInfoScreen />}
            />
            <Route
              path="/jewelery/profile"
              element={<ProfileInfoScreen />}
            />
            <Route
              path="/jewelery/addresses"
              element={<JeweleryAddressesScreen />}
            />
            <Route
              path="/jewelery/address-form"
              element={<JeweleryAddressFormScreen />}
            />
            <Route path="/jewelery/orders" element={<JeweleryOrdersScreen />} />
            <Route
              path="/jewelery/order/:id"
              element={<JeweleryOrderDetailScreen />}
            />
            <Route
              path="/jewelery/order-detail"
              element={<JeweleryOrderDetailScreen />}
            />
            <Route
              path="/jewelery/order-detail/:id"
              element={<JeweleryOrderDetailScreen />}
            />
            {/* Mobile dynamic route /jewelery/orders/[id] */}
            <Route
              path="/jewelery/orders/:id"
              element={<JeweleryOrderDetailScreen />}
            />
            <Route
              path="/jewelery/order-success"
              element={<JeweleryOrderSuccessScreen />}
            />
            <Route
              path="/jewelery/order-success/:orderId"
              element={<JeweleryOrderSuccessScreen />}
            />
            <Route
              path="/jewelery/wishlist"
              element={<JeweleryWishlistScreen />}
            />
            <Route path="/jewelery/search" element={<JewelerySearchScreen />} />
            <Route
              path="/jewelery/notifications"
              element={<NotificationScreen />}
            />
            <Route path="/jewelery/auth/sign-in" element={<AuthScreen />} />
            <Route path="/jewelery/auth/sign-up" element={<AuthScreen />} />
            <Route
              path="/jewelery/product/:id"
              element={<JeweleryProductDetailScreen />}
            />

            {/* Food Module */}
            <Route path="/food" element={<FoodHomeScreen />} />
            <Route path="/food/kitchens" element={<FoodKitchensScreen />} />
            <Route path="/food/kitchen/:id" element={<FoodKitchenDetailScreen />} />
            <Route path="/food/search" element={<FoodSearchScreen />} />
            <Route path="/food/veg" element={<FoodSearchScreen pureVegPreset />} />
            <Route path="/food/dish/:id" element={<FoodDishDetailScreen />} />
            <Route path="/food/product/:id" element={<FoodDishDetailScreen />} />
            <Route path="/food/cart" element={<FoodCartScreen />} />
            <Route path="/food/bag" element={<FoodCartScreen />} />
            <Route path="/food/checkout" element={<FoodCheckoutScreen />} />
            <Route path="/food/orders" element={<FoodOrdersScreen />} />
            <Route path="/food/orders/:id" element={<FoodOrderDetailScreen />} />
            <Route path="/food/order/:id" element={<FoodOrderDetailScreen />} />
            <Route path="/food/order-detail" element={<FoodOrderDetailScreen />} />
            <Route path="/food/order-detail/:id" element={<FoodOrderDetailScreen />} />
            <Route path="/food/order-success" element={<FoodOrderSuccessScreen />} />
            <Route path="/food/order-success/:orderId" element={<FoodOrderSuccessScreen />} />
            <Route path="/food/wishlist" element={<FoodWishlistScreen />} />
            <Route path="/food/account" element={<FoodAccountScreen />} />
            <Route path="/food/account/orders" element={<FoodOrdersScreen />} />
            <Route path="/food/account/orders/:id" element={<FoodOrderDetailScreen />} />
            <Route path="/food/account/wishlist" element={<FoodWishlistScreen />} />
            <Route path="/food/account/addresses" element={<SavedAddressesScreen />} />
            <Route path="/food/account/address-form" element={<AddressFormScreen />} />
            <Route path="/food/addresses" element={<SavedAddressesScreen />} />
            <Route path="/food/address-form" element={<AddressFormScreen />} />
            <Route path="/food/notifications" element={<NotificationScreen />} />
            <Route path="/food/auth/sign-in" element={<AuthScreen />} />
            <Route path="/food/auth/sign-up" element={<AuthScreen />} />

            {/* Catch-all: normalize legacy Expo paths, else module home */}
            <Route path="*" element={<LegacyRedirect />} />
          </Routes>
          </div>
        </Suspense>
        <BottomTabBar />
      </>
    </div>
  );
}

export default MainLayout;
