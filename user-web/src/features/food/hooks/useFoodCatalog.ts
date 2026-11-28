import { useQuery } from "@tanstack/react-query";
import { useBanners } from "@/src/features/common/banner/hooks/useBanners";
import {
  getFoodCategoriesRequest,
  getFoodDishByIdRequest,
  getFoodKitchenByIdRequest,
  getFoodKitchensRequest,
  getFoodProductsRequest,
  getFoodTrendingRequest,
  getSimilarFoodRequest,
  toFoodDish,
  type FoodDish,
  type FoodKitchen,
  type FoodKitchenQueryParams,
  type FoodProductQueryParams,
} from "../api/food.api";

export function useFoodBanners(placement = "home_top") {
  return useBanners(placement, "FOOD");
}

export function useFoodCategories() {
  return useQuery({
    queryKey: ["food", "categories"],
    queryFn: getFoodCategoriesRequest,
    staleTime: 60_000,
  });
}

export function useFoodProducts(params: FoodProductQueryParams = {}) {
  return useQuery<{
    dishes: FoodDish[];
    total: number;
    page: number;
    totalPages: number;
  }>({
    queryKey: ["food", "products", params],
    queryFn: async () => {
      const res = await getFoodProductsRequest(params);
      const raw = res?.data;
      const list = Array.isArray(raw)
        ? raw
        : Array.isArray(raw?.products)
          ? raw.products
          : Array.isArray(raw?.data)
            ? raw.data
            : [];
      const pagination = res?.pagination || raw?.pagination || {};
      return {
        dishes: list.map(toFoodDish),
        total: Number(pagination.totalCount ?? pagination.total ?? list.length),
        page: Number(pagination.page ?? params.page ?? 1),
        totalPages: Number(pagination.totalPages ?? 1),
      };
    },
    staleTime: 30_000,
  });
}

export function useFoodTrending(limit = 10) {
  return useQuery<FoodDish[]>({
    queryKey: ["food", "trending", limit],
    queryFn: () => getFoodTrendingRequest(limit),
    staleTime: 30_000,
  });
}

export function useFoodKitchens(params: FoodKitchenQueryParams = {}) {
  return useQuery<{
    kitchens: FoodKitchen[];
    total: number;
    page: number;
    totalPages: number;
  }>({
    queryKey: ["food", "kitchens", params],
    queryFn: async () => {
      const res = await getFoodKitchensRequest(params);
      const payload = res?.data;
      const list = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.data)
          ? payload.data
          : [];
      return {
        kitchens: list,
        total: Number(payload?.total ?? list.length),
        page: Number(payload?.page ?? params.page ?? 1),
        totalPages: Number(payload?.totalPages ?? 1),
      };
    },
    staleTime: 30_000,
  });
}

export function useFoodKitchenDetail(id?: string) {
  return useQuery<FoodKitchen | null>({
    queryKey: ["food", "kitchen", id],
    queryFn: () => (id ? getFoodKitchenByIdRequest(id) : Promise.resolve(null)),
    enabled: Boolean(id),
    staleTime: 30_000,
  });
}

export function useFoodDish(idOrSlug?: string) {
  return useQuery<FoodDish | null>({
    queryKey: ["food", "dish", idOrSlug],
    queryFn: () =>
      idOrSlug ? getFoodDishByIdRequest(idOrSlug) : Promise.resolve(null),
    enabled: Boolean(idOrSlug),
    staleTime: 30_000,
  });
}

export function useSimilarFood(id?: string, limit = 8) {
  return useQuery<FoodDish[]>({
    queryKey: ["food", "similar", id, limit],
    queryFn: () => (id ? getSimilarFoodRequest(id, limit) : Promise.resolve([])),
    enabled: Boolean(id),
    staleTime: 60_000,
  });
}
