import { useTheme } from "./Provider/ThemeProvider";
import { useColors } from "@/src/features/Jewelery/hooks/useColors";
import { useFoodColors } from "@/src/features/food/hooks/useFoodColors";

export type ModuleVariant = "default" | "jewelery" | "food";

/**
 * Returns the theme tokens for a module surface. The default variant is
 * the global app theme untouched; "jewelery" remaps onto the jewellery
 * palette and "food" remaps onto the Swiggy/Zomato warm food palette so
 * shared components match the active vertical cleanly.
 */
export function useModuleTheme(variant: ModuleVariant = "default"): any {
  const theme = useTheme() as any;
  const jewelry = useColors();
  const food = useFoodColors();

  if (variant === "food") {
    return {
      ...theme,
      background: food.background,
      text: food.ink,
      primary: food.primary,
      secondaryText: food.mutedText,
      tertiaryText: food.mutedText,
      secondaryBackground: food.surface,
      tertiaryBackground: food.cardMuted,
      border: food.border,
      error: food.danger,
      success: food.vegGreen,
      orange: food.orange,
      radius: 16,
    };
  }

  if (variant !== "jewelery") return theme;

  return {
    ...theme,
    background: jewelry.ivory,
    text: jewelry.ink,
    primary: jewelry.gold,
    secondaryText: jewelry.warmGray,
    tertiaryText: jewelry.warmGray,
    secondaryBackground: jewelry.pearl,
    tertiaryBackground: jewelry.champagne,
    border: jewelry.midGray,
    error: "#dc2626",
    // Jewellery surfaces are sharp-cornered (radius 2); the default theme
    // carries no radius token, so components fall back to their own radii.
    radius: 2,
  };
}
