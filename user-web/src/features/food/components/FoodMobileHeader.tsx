import React from "react";
import { BREAKPOINTS, useWindowWidth } from "@/src/utils/responsive";
import { ModuleSwitcherButton } from "@/src/components/common/ModuleSwitcherButton";
import { useFoodColors } from "../hooks/useFoodColors";

/**
 * Mobile header bar for Food screens (< 1024px).
 * Matches Clothing HomeHeader and Jewelry Header: ONLY Quick Bihar + ModuleSwitcherButton.
 */
export const FoodMobileHeader: React.FC = () => {
  const width = useWindowWidth();
  const colors = useFoodColors();

  if (width >= BREAKPOINTS.desktopMin) return null;

  return (
    <header
      className="flex h-[52px] flex-row items-center justify-between px-5"
      style={{ backgroundColor: colors.background }}
    >
      <div className="flex flex-row items-center">
        <span
          className="text-xl font-black tracking-tight"
          style={{ color: colors.ink }}
        >
          Quick Bihar
        </span>
      </div>

      <div className="flex flex-row items-center gap-2">
        <ModuleSwitcherButton compact={width < 400} />
      </div>
    </header>
  );
};
