import { ReactNode } from "react";
import {
  Bell,
  Building2,
  ClipboardList,
  Image as ImageIcon,
  LayoutDashboard,
  Package,
  ReceiptText,
  Ruler,
  ShoppingBag,
  Store,
  Tags,
  TicketPercent,
  Users,
  WalletCards,
  Warehouse,
} from "lucide-react";
import type { SellerSetupStatus } from "@/features/seller/api/sellerPanel.api";
import SidebarFooter from "@/components/dashboard/SidebarFooter";
import { cn } from "@/lib/utils";

// Import split panels
import { SellerDashboardPanel } from "./SellerDashboardPanel";
import { SellerStoreSetupPanel } from "./SellerStoreSetupPanel";
import { SellerProductsPanel } from "./SellerProductsPanel";
import { SellerCategoriesPanel } from "./SellerCategoriesPanel";
import { SellerInventoryPanel } from "./SellerInventoryPanel";
import { SellerOrdersPanel } from "./SellerOrdersPanel";
import { SellerCouponsPanel } from "./SellerCouponsPanel";
import { SellerCustomersPanel } from "./SellerCustomersPanel";
import { SellerBannersPanel } from "./SellerBannersPanel";
import { SellerSizeChartsPanel } from "./SellerSizeChartsPanel";
import { SellerPayoutsPanel } from "./SellerPayoutsPanel";
import { SellerReportsPanel } from "./SellerReportsPanel";
import { SellerNotificationsPanel } from "./SellerNotificationsPanel";
import { SellerMallPanel } from "./SellerMallPanel";
import { toCatalogVertical, type CatalogVertical } from "@/features/catalog/lib/catalogVerticals";
import {
  resolveVerticalCapabilities,
  type VerticalCapabilities,
} from "@/features/catalog/lib/verticalCapabilities";

export const sellerNavigation = [
  {
    title: "Workspace",
    items: [
      { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard className="h-4 w-4" /> },
      { id: "products", label: "Products", icon: <Package className="h-4 w-4" /> },
      { id: "inventory", label: "Inventory", icon: <Warehouse className="h-4 w-4" /> },
      { id: "orders", label: "Orders", icon: <ClipboardList className="h-4 w-4" /> },
    ],
  },
  {
    title: "Growth",
    items: [
      { id: "coupons", label: "Coupons", icon: <TicketPercent className="h-4 w-4" /> },
      { id: "customers", label: "Customers", icon: <Users className="h-4 w-4" /> },
      { id: "banner", label: "Banner", icon: <ImageIcon className="h-4 w-4" /> },
      { id: "reports", label: "Reports", icon: <ReceiptText className="h-4 w-4" /> },
      { id: "notifications", label: "Notifications", icon: <Bell className="h-4 w-4" /> },
    ],
  },
  {
    title: "Setup",
    items: [
      { id: "store", label: "Store", icon: <Store className="h-4 w-4" /> },
      { id: "mall", label: "Mall", icon: <Building2 className="h-4 w-4" /> },
      { id: "size-chart", label: "Size Chart", icon: <Ruler className="h-4 w-4" /> },
      { id: "payouts", label: "Payout & Earnings", icon: <WalletCards className="h-4 w-4" /> },
    ],
  },
] as const;

export type SellerSection = (typeof sellerNavigation)[number]["items"][number]["id"];
export type SellerSectionIntent = {
  inventoryStatus?: "ALL" | "low" | "out";
  productApprovalStatus?: "DRAFT" | "PENDING_REVIEW" | "APPROVED" | "REJECTED" | "ALL";
};

export const sellerSectionPathSegments: Record<SellerSection, string> = {
  dashboard: "",
  products: "Products",
  inventory: "Inventory",
  orders: "Orders",
  coupons: "Coupons",
  customers: "Customers",
  store: "Store",
  mall: "Mall",
  banner: "Banner",
  "size-chart": "Size-Chart",
  payouts: "Payouts",
  reports: "Reports",
  notifications: "Notifications",
};

const sellerSectionAliases: Record<string, SellerSection> = {
  dashboard: "dashboard",
  products: "products",
  product: "products",
  inventory: "inventory",
  stock: "inventory",
  orders: "orders",
  order: "orders",
  coupons: "coupons",
  coupon: "coupons",
  customers: "customers",
  customer: "customers",
  store: "store",
  mall: "mall",
  banner: "banner",
  banners: "banner",
  "size-chart": "size-chart",
  sizechart: "size-chart",
  payouts: "payouts",
  payout: "payouts",
  "payout-earnings": "payouts",
  "payout-and-earnings": "payouts",
  reports: "reports",
  report: "reports",
  notifications: "notifications",
  notification: "notifications",
};

const normalizeSectionSegment = (value?: string) =>
  decodeURIComponent(value || "")
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

export function sellerSectionFromPathname(pathname: string): SellerSection {
  const parts = pathname.split("/").filter(Boolean);
  const segment = parts[0] === "seller" && parts[1] === "dashboard" ? parts[2] : "";
  return sellerSectionAliases[normalizeSectionSegment(segment)] || "dashboard";
}

export function sellerSectionHref(section: SellerSection, intent: SellerSectionIntent = {}) {
  const segment = sellerSectionPathSegments[section];
  const pathname = segment ? `/seller/dashboard/${segment}` : "/seller/dashboard";
  const params = new URLSearchParams();

  if (section === "inventory" && intent.inventoryStatus && intent.inventoryStatus !== "ALL") {
    params.set("status", intent.inventoryStatus);
  }

  if (section === "products" && intent.productApprovalStatus && intent.productApprovalStatus !== "ALL") {
    params.set("approvalStatus", intent.productApprovalStatus);
  }

  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

export const sectionLabels: Record<SellerSection, string> = {
  dashboard: "Dashboard",
  products: "Products",
  inventory: "Inventory",
  orders: "Orders",
  coupons: "Coupons",
  customers: "Customers",
  store: "Store",
  mall: "Mall",
  banner: "Banner",
  "size-chart": "Size Chart",
  payouts: "Payout & Earnings",
  reports: "Reports",
  notifications: "Notifications",
};

export function SellerSidebar({
  activeSection,
  onSectionChange,
  forceVertical = false,
  sellerVertical = "CLOTHING",
  capabilities,
}: {
  activeSection: SellerSection;
  onSectionChange: (section: SellerSection) => void;
  /**
   * Render the desktop vertical layout regardless of viewport — used
   * inside the mobile navigation drawer (the default responsive layout
   * is a horizontal scroll strip on small screens).
   */
  forceVertical?: boolean;
  sellerVertical?: CatalogVertical;
  capabilities?: VerticalCapabilities;
}) {
  const caps = capabilities || resolveVerticalCapabilities(sellerVertical);
  const visibleGroups = sellerNavigation
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (item.id === "mall" && !caps.supportsMalls) return false;
        if (item.id === "size-chart" && !caps.supportsSizeCharts) return false;
        return true;
      }),
    }))
    .filter((group) => group.items.length > 0);
  return (
    <aside
      className={cn(
        forceVertical
          ? "flex h-full w-full flex-col overflow-hidden bg-background"
          : "shrink-0 border-b border-border bg-background lg:h-dvh lg:w-72 lg:overflow-hidden lg:border-b-0 lg:border-r",
      )}
    >
      <div className="flex h-full flex-col">
        <div className="border-b border-border px-4 py-3 lg:px-5 lg:py-5">
          <div className="flex items-center gap-2 text-foreground">
            <ShoppingBag className="h-5 w-5 text-primary" />
            <span className="text-base font-semibold lg:text-lg">{caps.sellerBrandTitle}</span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground lg:mt-1">{caps.sellerBrandSubtitle}</p>
        </div>

        <nav
          className={cn(
            forceVertical
              ? "grid min-h-0 flex-1 gap-5 overflow-y-auto p-4"
              : "scrollbar-none flex gap-2 overflow-x-auto px-3 py-3 lg:grid lg:min-h-0 lg:flex-1 lg:gap-5 lg:overflow-x-hidden lg:overflow-y-auto lg:p-4",
          )}
        >
          {visibleGroups.map((group) => (
            <div key={group.title} className={cn(forceVertical ? "block" : "flex shrink-0 gap-2 lg:block")}>
              <div
                className={cn(
                  "mb-2 px-2 text-xs font-medium uppercase tracking-wider text-muted-foreground",
                  !forceVertical && "hidden lg:block",
                )}
              >
                {group.title}
              </div>
              <div className={cn(forceVertical ? "grid gap-1" : "flex gap-2 lg:grid lg:gap-1")}>
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSectionChange(item.id)}
                    aria-current={activeSection === item.id ? "page" : undefined}
                    className={cn(
                      "flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 text-left text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground lg:w-full",
                      forceVertical && "w-full",
                      activeSection === item.id && "bg-primary font-medium text-on-primary shadow-xs hover:bg-primary hover:text-on-primary",
                    )}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <SidebarFooter current="seller" />
      </div>
    </aside>
  );
}

export function SellerSectionRenderer({
  activeSection,
  setup,
  intent,
  onSectionChange,
  sellerVertical,
  capabilities,
}: {
  activeSection: SellerSection;
  setup?: SellerSetupStatus;
  intent?: SellerSectionIntent;
  onSectionChange?: (section: SellerSection, intent?: SellerSectionIntent) => void;
  sellerVertical?: CatalogVertical;
  capabilities?: VerticalCapabilities;
}) {
  const effectiveVertical =
    sellerVertical ||
    toCatalogVertical(setup?.seller?.sellerType || setup?.store?.type || "CLOTHING");
  const caps = capabilities || resolveVerticalCapabilities(effectiveVertical);
  if (activeSection === "dashboard") return <SellerDashboardPanel onNavigate={onSectionChange} capabilities={caps} />;
  if (activeSection === "store") return <SellerStoreSetupPanel sellerVertical={effectiveVertical} />;
  if (activeSection === "products") return <SellerProductsPanel initialApprovalStatus={intent?.productApprovalStatus} sellerVertical={effectiveVertical} />;
  if (activeSection === "inventory") return <SellerInventoryPanel initialStatus={intent?.inventoryStatus} />;
  if (activeSection === "orders") return <SellerOrdersPanel sellerVertical={effectiveVertical} />;
  if (activeSection === "coupons") return <SellerCouponsPanel />;
  if (activeSection === "customers") return <SellerCustomersPanel />;
  if (activeSection === "banner") return <SellerBannersPanel />;
  if (activeSection === "size-chart") return caps.supportsSizeCharts ? <SellerSizeChartsPanel /> : <SellerDashboardPanel onNavigate={onSectionChange} capabilities={caps} />;
  if (activeSection === "payouts") return <SellerPayoutsPanel setup={setup} />;
  if (activeSection === "reports") return <SellerReportsPanel />;
  if (activeSection === "notifications") return <SellerNotificationsPanel />;
  return caps.supportsMalls ? <SellerMallPanel setup={setup} /> : <SellerDashboardPanel onNavigate={onSectionChange} capabilities={caps} />;
}
