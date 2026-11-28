import { useTheme } from "@/src/theme/Provider/ThemeProvider";
import { foodDark, foodLight, type FoodColors } from "../constants/foodColors";

/** Returns reactive Swiggy + Zomato Food palette colors aligned with light/dark theme mode. */
export function useFoodColors(): FoodColors {
  const { isDark } = useTheme();
  return isDark ? foodDark : foodLight;
}
