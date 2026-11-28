import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import * as Haptics from "@/lib/haptics";
import { useNavigate } from "react-router-dom";
import { replaceTo } from "@/src/utils/navigation";
import { useTheme } from "@/src/theme/Provider/ThemeProvider";
import { useModuleStore } from "@/src/store/useModuleStore";
import { APP_MODULES, type AppModule } from "@/src/constants/modules";
import {
  isModuleEnabled,
  useVerticalSettings,
} from "@/src/features/common/appConfig/useVerticalSettings";
import { cn } from "@/src/lib/utils";

const MODULE_SUBTITLES: Record<AppModule["id"], string> = {
  clothing: "Fashion, apparel & local malls",
  jewelery: "Gold, silver & bridal sets",
  food: "Hot meals, sweets & kitchens",
};

/**
 * 3-way vertical selector pill (Clothing / Jewelry / Food).
 * Shows the active vertical with a quick dropdown popover and automatically
 * hides verticals disabled in Admin -> AppConfig -> verticalSettings.
 */
export const ModuleSwitcherButton: React.FC<{ compact?: boolean }> = ({
  compact = false,
}) => {
  const theme = useTheme();
  const navigate = useNavigate();
  const { currentModule, setModule } = useModuleStore();
  const { data: verticalSettings } = useVerticalSettings();
  const [open, setOpen] = useState(false);
  const [pressed, setPressed] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const isNavigating = useRef(false);

  const enabledModules = useMemo(() => {
    const filtered = APP_MODULES.filter((m) =>
      isModuleEnabled(verticalSettings, m.id),
    );
    return filtered.length > 0 ? filtered : APP_MODULES;
  }, [verticalSettings]);

  const activeModule =
    enabledModules.find((m) => m.id === currentModule.id) ||
    currentModule ||
    enabledModules[0];
  const ActiveIcon = activeModule.iconName;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const selectModule = useCallback(
    (mod: AppModule) => {
      setOpen(false);
      if (isNavigating.current) return;
      isNavigating.current = true;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

      requestAnimationFrame(() => {
        setModule(mod.id);
        replaceTo(navigate, mod.route as any);
        setTimeout(() => {
          isNavigating.current = false;
        }, 250);
      });
    },
    [navigate, setModule],
  );

  const canSwitch = enabledModules.length > 1;

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => {
          if (!canSwitch) return;
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          setOpen((prev) => !prev);
        }}
        onMouseDown={() => setPressed(true)}
        onMouseUp={() => setPressed(false)}
        onMouseLeave={() => setPressed(false)}
        aria-label={`Active store vertical: ${activeModule.label}. Switch store`}
        aria-haspopup={canSwitch ? "menu" : undefined}
        aria-expanded={canSwitch ? open : undefined}
        className={cn(
          "flex h-[38px] cursor-pointer flex-row items-center gap-1.5 rounded-[19px] border-[1.5px] px-3 transition-all duration-150",
          compact && "gap-1 px-2.5",
        )}
        style={{
          backgroundColor: theme.tertiaryBackground,
          borderColor: `${activeModule.badgeColor}95`,
          opacity: pressed ? 0.72 : 1,
          transform: pressed ? "scale(0.96)" : undefined,
        }}
      >
        <ActiveIcon size={15} color={activeModule.badgeColor} />
        <span
          className="block truncate font-semibold tracking-wide"
          style={{
            color: theme.text,
            fontFamily: "DMSans_500Medium",
            fontSize: compact ? 11 : 12,
          }}
        >
          {activeModule.label}
        </span>
        {canSwitch && (
          <ChevronDown
            size={13}
            color={theme.tertiaryText}
            className={cn("transition-transform duration-150", open && "rotate-180")}
          />
        )}
      </button>

      {open && canSwitch && (
        <div
          role="menu"
          aria-label="Choose marketplace vertical"
          className="absolute right-0 z-[1200] mt-2 w-60 overflow-hidden rounded-2xl border p-1.5 shadow-xl"
          style={{
            backgroundColor: theme.background,
            borderColor: theme.border,
          }}
        >
          <div
            className="px-2.5 py-1 text-[10px] font-bold tracking-[0.8px] uppercase"
            style={{ color: theme.tertiaryText }}
          >
            Switch Marketplace
          </div>
          <div className="mt-0.5 flex flex-col gap-1">
            {enabledModules.map((mod) => {
              const Icon = mod.iconName;
              const isActive = mod.id === activeModule.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  role="menuitem"
                  onClick={() => selectModule(mod)}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors"
                  style={{
                    backgroundColor: isActive
                      ? `${mod.badgeColor}18`
                      : "transparent",
                  }}
                >
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                    style={{
                      backgroundColor: `${mod.badgeColor}1F`,
                      color: mod.badgeColor,
                    }}
                  >
                    <Icon size={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className="block text-[13px] font-bold"
                      style={{ color: theme.text }}
                    >
                      {mod.label}
                    </span>
                    <span
                      className="block truncate text-[11px]"
                      style={{ color: theme.secondaryText }}
                    >
                      {MODULE_SUBTITLES[mod.id]}
                    </span>
                  </span>
                  {isActive && <Check size={15} color={mod.badgeColor} />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
