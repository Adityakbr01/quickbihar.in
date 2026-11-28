/**
 * QuickBihar Food palette — Swiggy Flame & Zomato Crimson warmth tuned for high-contrast legibility.
 * Keep contrast >= 4.5:1 for primary text and CTAs in both light and dark modes.
 */

export const foodLight = {
  background: "#FFFFFF",
  surface: "#FFFFFF",
  cardMuted: "#FFF0E5",
  subtleBg: "#F7F3EE",
  ink: "#282C3F",
  mutedText: "#686B78",
  primary: "#D82C3C", // Zomato Crimson (5.3:1 on #FFFFFF)
  onPrimary: "#FFFFFF",
  orange: "#FC8019", // Swiggy Flame
  orangeTint: "#FFF3E6",
  onOrange: "#1C1208",
  vegGreen: "#0F8A4B",
  nonVegRed: "#C62828",
  eggAmber: "#B45309",
  ratingGreen: "#1BA672",
  goldBadge: "#B45309",
  border: "#ECE7E2",
  borderStrong: "#DDD5CD",
  danger: "#D82C3C",
  success: "#0F8A4B",
  shadow: "0 4px 20px rgba(40, 44, 63, 0.06)",
} as const;

export const foodDark = {
  background: "#111012",
  surface: "#1C1A1E",
  cardMuted: "#282220",
  subtleBg: "#232025",
  ink: "#F5EFEA",
  mutedText: "#A69E98",
  primary: "#EF4444",
  onPrimary: "#FFFFFF",
  orange: "#FB923C",
  orangeTint: "#2D2118",
  onOrange: "#1A0F05",
  vegGreen: "#22C55E",
  nonVegRed: "#F87171",
  eggAmber: "#FBBF24",
  ratingGreen: "#16A34A",
  goldBadge: "#F59E0B",
  border: "#2E2A2E",
  borderStrong: "#3F3A40",
  danger: "#F87171",
  success: "#22C55E",
  shadow: "0 6px 24px rgba(0, 0, 0, 0.35)",
} as const;

export type FoodColors = {
  readonly background: string;
  readonly surface: string;
  readonly cardMuted: string;
  readonly subtleBg: string;
  readonly ink: string;
  readonly mutedText: string;
  readonly primary: string;
  readonly onPrimary: string;
  readonly orange: string;
  readonly orangeTint: string;
  readonly onOrange: string;
  readonly vegGreen: string;
  readonly nonVegRed: string;
  readonly eggAmber: string;
  readonly ratingGreen: string;
  readonly goldBadge: string;
  readonly border: string;
  readonly borderStrong: string;
  readonly danger: string;
  readonly success: string;
  readonly shadow: string;
};
