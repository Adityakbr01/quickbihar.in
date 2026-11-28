import { SlidersHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import {
  CATALOG_VERTICALS,
  type CatalogVertical,
} from "@/features/catalog/lib/catalogVerticals";
import {
  resolveVerticalFeatureSetting,
  type VerticalFeatureSetting,
  type VerticalSettingsMap,
} from "@/features/catalog/lib/verticalCapabilities";
import { useAppConfig, useUpdateAppConfig } from "../../hooks/useAdminManagement";

export function VerticalFeatureToggles({ compact = false }: { compact?: boolean }) {
  const appConfigQuery = useAppConfig();
  const updateAppConfig = useUpdateAppConfig();
  const settings: VerticalSettingsMap | undefined =
    appConfigQuery.data?.verticalSettings;

  const toggleSetting = (
    vertical: CatalogVertical,
    field: keyof VerticalFeatureSetting,
    nextValue: boolean,
  ) => {
    const currentSettings: Record<CatalogVertical, VerticalFeatureSetting> = {
      CLOTHING: resolveVerticalFeatureSetting("CLOTHING", settings),
      JEWELERY: resolveVerticalFeatureSetting("JEWELERY", settings),
      FOOD: resolveVerticalFeatureSetting("FOOD", settings),
    };
    currentSettings[vertical] = {
      ...currentSettings[vertical],
      [field]: nextValue,
    };
    updateAppConfig.mutate({
      verticalSettings: currentSettings,
    });
  };

  const rows = (
    <div className="grid gap-3">
      {CATALOG_VERTICALS.map((item) => {
        const cfg = resolveVerticalFeatureSetting(item.value, settings);
        return (
          <div
            key={item.value}
            className="flex flex-col gap-3 rounded-xl border border-border bg-muted/40 p-3.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-foreground">
                  {item.label}
                </span>
                <Badge
                  variant="outline"
                  className={
                    cfg.enabled
                      ? "border-emerald-400/40 bg-emerald-400/10 text-[10px] text-emerald-700 dark:text-emerald-300"
                      : "border-red-400/40 bg-red-400/10 text-[10px] text-red-700 dark:text-red-300"
                  }
                >
                  {cfg.enabled ? "ON" : "OFF"}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">{item.hint}</p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                <Switch
                  checked={cfg.enabled}
                  disabled={updateAppConfig.isPending}
                  onCheckedChange={(checked) =>
                    toggleSetting(item.value, "enabled", checked)
                  }
                />
                <span>Active</span>
              </label>

              <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                <Switch
                  checked={cfg.mallsEnabled}
                  disabled={updateAppConfig.isPending}
                  onCheckedChange={(checked) =>
                    toggleSetting(item.value, "mallsEnabled", checked)
                  }
                />
                <span>Malls</span>
              </label>

              <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                <Switch
                  checked={cfg.sizeChartsEnabled}
                  disabled={updateAppConfig.isPending}
                  onCheckedChange={(checked) =>
                    toggleSetting(item.value, "sizeChartsEnabled", checked)
                  }
                />
                <span>Size Charts</span>
              </label>
            </div>
          </div>
        );
      })}
    </div>
  );

  if (compact) return rows;

  return (
    <Card className="border-border bg-card">
      <CardHeader className="border-b border-border pb-3">
        <CardTitle className="flex items-center gap-2 text-base text-foreground">
          <SlidersHorizontal className="h-4 w-4 text-primary" />
          Catalog Feature Toggles (On / Off)
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Turn verticals, Malls, and Size Charts on or off for Admin and Seller sidebars in one click.
        </p>
      </CardHeader>
      <CardContent className="pt-4">{rows}</CardContent>
    </Card>
  );
}
