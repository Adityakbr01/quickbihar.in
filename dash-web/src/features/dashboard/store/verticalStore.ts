import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AdminVerticalFilter, CatalogVertical } from "@/features/catalog/lib/catalogVerticals";

interface AdminVerticalState {
  vertical: AdminVerticalFilter;
  setVertical: (vertical: AdminVerticalFilter) => void;
}

/**
 * Global Admin Dashboard vertical filter — defaults to "CLOTHING" so
 * Clothing, Jewelry, and Food catalogs stay cleanly separated unless
 * the admin explicitly switches the dropdown.
 */
export const useAdminVerticalStore = create<AdminVerticalState>()(
  persist(
    (set) => ({
      vertical: "CLOTHING",
      setVertical: (vertical) => set({ vertical }),
    }),
    {
      name: "admin-vertical-storage",
    },
  ),
);

export function defaultCatalogVertical(
  vertical: AdminVerticalFilter,
): CatalogVertical {
  return vertical === "ALL" ? "CLOTHING" : vertical;
}
