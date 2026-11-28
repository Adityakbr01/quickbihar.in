import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Building2,
  ExternalLink,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Star,
  Tags,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { Mall } from "../../api/adminManagement.api";
import { useAppConfig, useUpdateMall } from "../../hooks/useAdminManagement";
import { useAdminBanners, useAdminCategories } from "../../hooks/useCatalogManagement";
import { verticalLabel } from "@/features/catalog/lib/catalogVerticals";
import { resolveVerticalCapabilities } from "@/features/catalog/lib/verticalCapabilities";
import { useAdminVerticalStore } from "../../store/verticalStore";
import { BannerManagementPanel } from "../banners/BannerManagementPanel";
import { CategoryManagementPanel } from "../categories/CategoryManagementPanel";
import { EmptyState, LoadingState, StatusBadge } from "../shared/TableHelpers";
import type { AdminSection } from "../types";
import { inputClass } from "../types";

type ShowcaseTab = "banners" | "categories" | "top-malls";

const DEFAULT_MALL_IMAGE =
  "https://images.unsplash.com/photo-1519501025264-65ba15a82390?w=120&h=120&fit=crop&q=80";

const SHOWCASE_TABS: Array<{ id: ShowcaseTab; label: string }> = [
  { id: "banners", label: "Banners" },
  { id: "categories", label: "Categories" },
  { id: "top-malls", label: "Top Malls" },
];

function resolveShowcaseTab(raw: string | null): ShowcaseTab {
  if (raw === "categories" || raw === "top-malls" || raw === "banners") {
    return raw;
  }
  return "banners";
}

function isMallPubliclyEligible(mall: Mall) {
  return Boolean(mall.isActive) && (!mall.status || mall.status === "APPROVED");
}

export function AppHomeManagementPanel({
  malls,
  mallsLoading,
  onNavigate,
}: {
  malls: Mall[];
  mallsLoading: boolean;
  onNavigate?: (section: AdminSection) => void;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { vertical } = useAdminVerticalStore();
  const appConfigQuery = useAppConfig();
  const caps = resolveVerticalCapabilities(
    vertical,
    appConfigQuery.data?.verticalSettings,
  );
  const rawTab = resolveShowcaseTab(searchParams.get("tab"));
  const activeTab: ShowcaseTab =
    rawTab === "top-malls" && !caps.supportsTopMallsTab ? "banners" : rawTab;

  const visibleTabs = caps.supportsTopMallsTab
    ? SHOWCASE_TABS
    : SHOWCASE_TABS.filter((tab) => tab.id !== "top-malls");

  const bannersQuery = useAdminBanners({ vertical });
  const categoriesQuery = useAdminCategories({
    page: 1,
    limit: 100,
    sortBy: "homePosition",
    sortOrder: "asc",
    vertical,
  });

  const banners = useMemo(
    () => bannersQuery.data ?? [],
    [bannersQuery.data],
  );
  const activeBannersCount = useMemo(
    () => banners.filter((b) => Boolean(b.isActive)).length,
    [banners],
  );

  const categories = useMemo(
    () => categoriesQuery.data?.data ?? [],
    [categoriesQuery.data?.data],
  );
  const totalCategoriesCount = categoriesQuery.data?.total ?? categories.length;
  const homeCategoriesCount = useMemo(
    () => categories.filter((c) => Boolean(c.isVisibleOnHome && c.isActive)).length,
    [categories],
  );

  const featuredMalls = useMemo(
    () =>
      malls
        .filter((m) => Boolean(m.isFeatured))
        .sort((a, b) => {
          const rankDiff = (a.featuredRank ?? 99) - (b.featuredRank ?? 99);
          if (rankDiff !== 0) return rankDiff;
          const ratingDiff = (b.rating ?? 0) - (a.rating ?? 0);
          if (ratingDiff !== 0) return ratingDiff;
          return a.name.localeCompare(b.name);
        }),
    [malls],
  );

  const selectTab = (tab: ShowcaseTab) => {
    setSearchParams({ tab }, { replace: true });
  };

  const tabCount: Record<ShowcaseTab, string> = {
    banners: `${activeBannersCount}/${banners.length}`,
    categories: `${homeCategoriesCount} home`,
    "top-malls": `${featuredMalls.length}/10`,
  };

  return (
    <div className="grid gap-5">
      {/* Unified header + quick-switch overview cards */}
      <Card className="border-border bg-card">
        <CardHeader className="gap-2 border-b border-border pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex flex-wrap items-center gap-2 text-lg text-foreground">
                <LayoutGrid className="h-5 w-5 text-primary" />
                App Home &amp; Display Hub
                <Badge variant="outline" className="border-primary/30 bg-primary/10 text-xs text-primary">
                  Catalog: {verticalLabel(vertical)}
                </Badge>
              </CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                Manage Banners, Home Categories, and Top 10 Malls from one place without switching sections.
              </p>
            </div>
            {onNavigate && caps.supportsMalls && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-border bg-muted text-foreground hover:bg-accent"
                onClick={() => onNavigate("seller-mall")}
              >
                All Malls &amp; Requests
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent
          className={cn(
            "grid gap-3 pt-4",
            caps.supportsTopMallsTab ? "sm:grid-cols-3" : "sm:grid-cols-2",
          )}
        >
          <SummarySwitchCard
            active={activeTab === "banners"}
            icon={<ImageIcon className="h-4 w-4" />}
            title="Banners"
            primaryStat={`${activeBannersCount} active`}
            secondaryStat={`${banners.length} total banners`}
            hint="Top, mid-home & category slots"
            onClick={() => selectTab("banners")}
          />
          <SummarySwitchCard
            active={activeTab === "categories"}
            icon={<Tags className="h-4 w-4" />}
            title="Categories"
            primaryStat={`${homeCategoriesCount} on home`}
            secondaryStat={`${totalCategoriesCount} total categories`}
            hint="Home visibility, position & hierarchy"
            onClick={() => selectTab("categories")}
          />
          {caps.supportsTopMallsTab && (
            <SummarySwitchCard
              active={activeTab === "top-malls"}
              icon={<Building2 className="h-4 w-4" />}
              title="Top Malls"
              primaryStat={`${featuredMalls.length} / 10 slots`}
              secondaryStat={`${malls.filter(isMallPubliclyEligible).length} eligible malls`}
              hint="Curated Top 10 rail in customer app"
              onClick={() => selectTab("top-malls")}
            />
          )}
        </CardContent>
      </Card>

      {/* Segmented tab strip */}
      <div
        role="tablist"
        aria-label="App home display sections"
        className="flex flex-wrap items-center gap-2 border-b border-border pb-px"
      >
        {visibleTabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => selectTab(tab.id)}
              className={cn(
                "flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "border-primary font-semibold text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.id === "banners" && <ImageIcon className="h-4 w-4" />}
              {tab.id === "categories" && <Tags className="h-4 w-4" />}
              {tab.id === "top-malls" && <Building2 className="h-4 w-4" />}
              <span>{tab.label}</span>
              <Badge
                variant="outline"
                className={cn(
                  "rounded-full px-2 py-0 text-[11px]",
                  isActive
                    ? "border-primary/30 bg-primary/10 text-primary"
                    : "border-border text-muted-foreground",
                )}
              >
                {tabCount[tab.id]}
              </Badge>
            </button>
          );
        })}
      </div>

      {/* Active tab workspace */}
      {activeTab === "banners" && (
        <div className="animate-in-fade-slide">
          <BannerManagementPanel />
        </div>
      )}

      {activeTab === "categories" && (
        <div className="animate-in-fade-slide">
          <CategoryManagementPanel />
        </div>
      )}

      {activeTab === "top-malls" && (
        <div className="animate-in-fade-slide">
          <TopMallsManager
            malls={malls}
            featuredMalls={featuredMalls}
            isLoading={mallsLoading}
            onOpenMallDirectory={onNavigate ? () => onNavigate("seller-mall") : undefined}
          />
        </div>
      )}
    </div>
  );
}

function SummarySwitchCard({
  active,
  icon,
  title,
  primaryStat,
  secondaryStat,
  hint,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  title: string;
  primaryStat: string;
  secondaryStat: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex flex-col items-start rounded-xl border p-3.5 text-left transition-all",
        active
          ? "border-primary bg-primary/8 shadow-xs ring-1 ring-primary/25"
          : "border-border bg-muted/40 hover:border-primary/40 hover:bg-muted/80",
      )}
    >
      <div className="flex w-full items-center justify-between gap-2">
        <span
          className={cn(
            "inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider",
            active ? "text-primary" : "text-muted-foreground",
          )}
        >
          {icon}
          {title}
        </span>
        {active && (
          <Badge className="h-5 rounded-full bg-primary px-2 text-[10px] text-on-primary">
            Active tab
          </Badge>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-2">
        <span className="text-xl font-bold text-foreground tabular-nums">
          {primaryStat}
        </span>
        <span className="text-xs text-muted-foreground">{secondaryStat}</span>
      </div>
      <div className="mt-1 text-xs text-muted-foreground">{hint}</div>
    </button>
  );
}

function TopMallsManager({
  malls,
  featuredMalls,
  isLoading,
  onOpenMallDirectory,
}: {
  malls: Mall[];
  featuredMalls: Mall[];
  isLoading: boolean;
  onOpenMallDirectory?: () => void;
}) {
  const updateMall = useUpdateMall();
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<"available" | "all">("available");
  const [pendingMallId, setPendingMallId] = useState<string | null>(null);

  const usedRanks = useMemo(
    () =>
      new Set(
        featuredMalls
          .map((m) => m.featuredRank)
          .filter((r): r is number => typeof r === "number" && r >= 1 && r <= 10),
      ),
    [featuredMalls],
  );

  const nextAvailableRank = useMemo(() => {
    for (let rank = 1; rank <= 10; rank += 1) {
      if (!usedRanks.has(rank)) return rank;
    }
    return Math.min(10, featuredMalls.length + 1);
  }, [featuredMalls.length, usedRanks]);

  const filteredMalls = useMemo(() => {
    const q = search.trim().toLowerCase();
    return malls
      .filter((mall) => {
        if (filterMode === "available" && mall.isFeatured) return false;
        if (!q) return true;
        return (
          mall.name.toLowerCase().includes(q) ||
          (mall.address?.city || "").toLowerCase().includes(q) ||
          mall.slug.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const eligibleDiff = Number(isMallPubliclyEligible(b)) - Number(isMallPubliclyEligible(a));
        if (eligibleDiff !== 0) return eligibleDiff;
        return a.name.localeCompare(b.name);
      });
  }, [filterMode, malls, search]);

  const setFeaturedState = async (
    mall: Mall,
    isFeatured: boolean,
    featuredRank?: number,
  ) => {
    setPendingMallId(mall._id);
    try {
      await updateMall.mutateAsync({
        mallId: mall._id,
        updates: isFeatured
          ? { isFeatured: true, featuredRank: featuredRank ?? nextAvailableRank }
          : { isFeatured: false },
      });
    } finally {
      setPendingMallId(null);
    }
  };

  const moveFeaturedMall = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= featuredMalls.length) return;
    const current = featuredMalls[index];
    const neighbor = featuredMalls[targetIndex];
    const currentRank = current.featuredRank ?? index + 1;
    const neighborRank = neighbor.featuredRank ?? targetIndex + 1;

    setPendingMallId(current._id);
    try {
      const nextCurrentRank = neighborRank === currentRank ? targetIndex + 1 : neighborRank;
      const nextNeighborRank = neighborRank === currentRank ? index + 1 : currentRank;
      await updateMall.mutateAsync({
        mallId: current._id,
        updates: { isFeatured: true, featuredRank: nextCurrentRank },
      });
      await updateMall.mutateAsync({
        mallId: neighbor._id,
        updates: { isFeatured: true, featuredRank: nextNeighborRank },
      });
    } finally {
      setPendingMallId(null);
    }
  };

  const slotsFull = featuredMalls.length >= 10;

  return (
    <div className="grid gap-4 xl:grid-cols-[1.1fr_1fr]">
      {/* Curated Top 10 Lineup */}
      <Card className="border-border bg-card">
        <CardHeader className="gap-2 border-b border-border">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base text-foreground">
                <Sparkles className="h-4 w-4 text-primary" />
                Live App Top 10 Lineup
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Shown on the customer app home screen in rank order (1 to 10).
              </p>
            </div>
            <Badge
              variant="outline"
              className={cn(
                "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                slotsFull
                  ? "border-amber-400/40 bg-amber-400/10 text-amber-700 dark:text-amber-300"
                  : "border-emerald-400/40 bg-emerald-400/10 text-emerald-700 dark:text-emerald-300",
              )}
            >
              {featuredMalls.length} / 10 Slots Used
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-2.5 pt-4">
          {isLoading && <LoadingState label="Loading top malls..." />}
          {!isLoading && !featuredMalls.length && (
            <EmptyState label="No malls are featured yet. Pick malls from the right panel to add them to Top 10." />
          )}
          {!isLoading &&
            featuredMalls.map((mall, index) => {
              const eligible = isMallPubliclyEligible(mall);
              const isBusy = pendingMallId === mall._id;
              const currentRank = mall.featuredRank ?? index + 1;

              return (
                <div
                  key={mall._id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 p-3 transition-colors hover:bg-muted/70"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-xs font-bold text-primary">
                      #{currentRank}
                    </div>
                    <img
                      src={mall.logoUrl || mall.coverImageUrl || DEFAULT_MALL_IMAGE}
                      alt={mall.name}
                      className="h-11 w-11 shrink-0 rounded-lg border border-border bg-muted object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-foreground">
                          {mall.name}
                        </span>
                        {!eligible && (
                          <Badge
                            variant="outline"
                            className="border-amber-400/40 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
                          >
                            <AlertTriangle className="h-3 w-3" />
                            Hidden ({!mall.isActive ? "Inactive" : mall.status})
                          </Badge>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>{mall.address?.city || "City not set"}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1 text-amber-500">
                          <Star className="h-3 w-3 fill-current" />
                          {mall.rating ?? 4.5}
                        </span>
                        <span>•</span>
                        <span>{mall.sellerCount || 0} sellers</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label={`Rank for ${mall.name}`}
                      value={String(Math.min(10, Math.max(1, currentRank)))}
                      disabled={isBusy}
                      onChange={(e) =>
                        setFeaturedState(mall, true, Number(e.target.value))
                      }
                      className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-medium text-foreground outline-none"
                    >
                      {Array.from({ length: 10 }, (_, idx) => idx + 1).map((rank) => (
                        <option key={rank} value={rank}>
                          Rank {rank}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      disabled={isBusy || index === 0}
                      aria-label={`Move ${mall.name} up`}
                      className="h-8 w-8 border-border bg-background"
                      onClick={() => moveFeaturedMall(index, -1)}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      disabled={isBusy || index === featuredMalls.length - 1}
                      aria-label={`Move ${mall.name} down`}
                      className="h-8 w-8 border-border bg-background"
                      onClick={() => moveFeaturedMall(index, 1)}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={isBusy}
                      aria-label={`Remove ${mall.name} from Top 10`}
                      onClick={() => setFeaturedState(mall, false)}
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <X className="h-3.5 w-3.5" />
                      )}
                      Remove
                    </Button>
                  </div>
                </div>
              );
            })}
        </CardContent>
      </Card>

      {/* Add Malls to Top 10 */}
      <Card className="border-border bg-card">
        <CardHeader className="gap-3 border-b border-border">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base text-foreground">
                <Building2 className="h-4 w-4 text-primary" />
                Add Malls to Top 10
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                One click adds an active, approved mall to the next open slot.
              </p>
            </div>
            {onOpenMallDirectory && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-border bg-muted text-foreground"
                onClick={onOpenMallDirectory}
              >
                Create / Edit Malls
              </Button>
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search malls by name or city..."
                className={cn(inputClass, "pl-8")}
              />
            </div>
            <select
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value as "available" | "all")}
              className="h-9 rounded-lg border border-border bg-background px-2.5 text-sm text-foreground outline-none"
            >
              <option value="available">Not in Top 10</option>
              <option value="all">All Malls</option>
            </select>
          </div>
        </CardHeader>
        <CardContent className="max-h-[560px] space-y-2.5 overflow-y-auto pt-4">
          {isLoading && <LoadingState label="Loading malls..." />}
          {!isLoading && !filteredMalls.length && (
            <EmptyState
              label={
                search
                  ? "No malls match your search."
                  : "Every available mall is already in the Top 10 lineup."
              }
            />
          )}
          {!isLoading &&
            filteredMalls.map((mall) => {
              const eligible = isMallPubliclyEligible(mall);
              const isBusy = pendingMallId === mall._id;
              const isAlreadyFeatured = Boolean(mall.isFeatured);

              return (
                <div
                  key={mall._id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 p-3"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <img
                      src={mall.logoUrl || mall.coverImageUrl || DEFAULT_MALL_IMAGE}
                      alt={mall.name}
                      className="h-10 w-10 shrink-0 rounded-lg border border-border bg-muted object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium text-foreground">
                          {mall.name}
                        </span>
                        <StatusBadge
                          active={eligible}
                          label={
                            eligible
                              ? "Ready"
                              : !mall.isActive
                                ? "Inactive"
                                : mall.status || "Pending"
                          }
                        />
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>{mall.address?.city || "City not set"}</span>
                        <span>•</span>
                        <span>{mall.totalStores || 0} stores</span>
                        <span>•</span>
                        <span>{mall.sellerCount || 0} sellers</span>
                      </div>
                    </div>
                  </div>

                  {isAlreadyFeatured ? (
                    <Badge
                      variant="outline"
                      className="border-primary/30 bg-primary/10 text-primary"
                    >
                      In Top 10 (#{mall.featuredRank ?? "-"})
                    </Badge>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      disabled={isBusy || !eligible || slotsFull}
                      onClick={() => setFeaturedState(mall, true, nextAvailableRank)}
                      title={
                        !eligible
                          ? "Only active and approved malls can appear in Top 10"
                          : slotsFull
                            ? "All 10 slots are full. Remove a mall first."
                            : `Feature at rank #${nextAvailableRank}`
                      }
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      {slotsFull ? "Slots Full" : `Add (#${nextAvailableRank})`}
                    </Button>
                  )}
                </div>
              );
            })}
        </CardContent>
      </Card>
    </div>
  );
}
