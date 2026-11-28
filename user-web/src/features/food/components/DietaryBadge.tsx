import React from "react";
import { Clock, Flame, Leaf } from "lucide-react";
import { useFoodColors } from "../hooks/useFoodColors";
import type { DietaryType, SpiceLevel } from "../api/food.api";

interface DietaryBadgeProps {
  dietaryType?: DietaryType | string;
  spiceLevel?: SpiceLevel | string;
  prepTimeMinutes?: number;
  showLabel?: boolean;
  compact?: boolean;
}

/**
 * Standard Indian FSSAI veg / non-veg / egg dietary symbol paired with
 * optional spice and prep-time badges.
 */
export const DietaryBadge: React.FC<DietaryBadgeProps> = ({
  dietaryType = "VEG",
  spiceLevel,
  prepTimeMinutes,
  showLabel = false,
  compact = false,
}) => {
  const colors = useFoodColors();
  const type = String(dietaryType || "VEG").toUpperCase();

  const symbolColor =
    type === "NON_VEG"
      ? colors.nonVegRed
      : type === "EGG"
        ? colors.eggAmber
        : colors.vegGreen;

  const label =
    type === "NON_VEG"
      ? "Non-Veg"
      : type === "EGG"
        ? "Contains Egg"
        : type === "VEGAN"
          ? "Vegan"
          : "Pure Veg";

  const boxSize = compact ? 14 : 16;

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className="inline-flex items-center gap-1"
        title={label}
        aria-label={label}
      >
        <span
          className="inline-flex shrink-0 items-center justify-center rounded-[3px] border-[1.5px]"
          style={{
            width: boxSize,
            height: boxSize,
            borderColor: symbolColor,
            backgroundColor: colors.surface,
          }}
        >
          {type === "NON_VEG" ? (
            <span
              className="block h-0 w-0"
              style={{
                borderLeft: "4px solid transparent",
                borderRight: "4px solid transparent",
                borderBottom: `7px solid ${symbolColor}`,
              }}
            />
          ) : (
            <span
              className="block rounded-full"
              style={{
                width: compact ? 6 : 7,
                height: compact ? 6 : 7,
                backgroundColor: symbolColor,
              }}
            />
          )}
        </span>
        {showLabel && (
          <span
            className="text-[11px] font-semibold"
            style={{ color: symbolColor }}
          >
            {label}
          </span>
        )}
        {type === "VEGAN" && !showLabel && (
          <span
            className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold"
            style={{
              backgroundColor: `${colors.vegGreen}1A`,
              color: colors.vegGreen,
            }}
          >
            <Leaf size={10} />
            VEGAN
          </span>
        )}
      </span>

      {spiceLevel && spiceLevel !== "NONE" && (
        <span
          className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase"
          style={{
            backgroundColor: `${colors.orange}1E`,
            color: colors.orange,
          }}
        >
          <Flame size={10} />
          {spiceLevel.toLowerCase()}
        </span>
      )}

      {typeof prepTimeMinutes === "number" && prepTimeMinutes > 0 && (
        <span
          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
          style={{
            backgroundColor: colors.cardMuted,
            color: colors.ink,
          }}
        >
          <Clock size={10} color={colors.orange} />
          {prepTimeMinutes}m
        </span>
      )}
    </div>
  );
};
