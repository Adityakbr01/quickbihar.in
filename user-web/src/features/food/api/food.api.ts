import axiosInstance from "@/src/api/axiosInstance";
import type { IProduct, IVariant } from "@/src/features/clothing/product/types/product.types";

export type DietaryType = "VEG" | "NON_VEG" | "EGG" | "VEGAN";
export type SpiceLevel = "NONE" | "MILD" | "MEDIUM" | "SPICY";

export interface FoodKitchen {
  _id: string;
  name: string;
  description?: string;
  logoUrl?: string;
  bannerUrl?: string;
  address?: {
    line1?: string;
    city?: string;
    state?: string;
    pincode?: string;
  };
  isOpen?: boolean;
  isActive?: boolean;
  deliveryRadiusKm?: number;
  distanceKm?: number | null;
  productCount?: number;
  rating?: number;
  foodConfig?: {
    cuisineTypes?: string[];
    cuisines?: string[];
    avgPrepTimeMinutes?: number;
    minOrderAmount?: number;
    isPureVeg?: boolean;
    packagingFee?: number;
    openingTime?: string;
    closingTime?: string;
    fssaiNumber?: string;
  };
}

export interface FoodDishKitchenRef {
  id: string;
  name: string;
  logoUrl?: string;
  isOpen?: boolean;
  city?: string;
  cuisines: string[];
  avgPrepTimeMinutes?: number;
  packagingFee?: number;
  minOrderAmount?: number;
  isPureVeg?: boolean;
  fssaiNumber?: string;
}

export interface FoodDish {
  id: string;
  slug: string;
  title: string;
  description: string;
  price: number;
  originalPrice?: number;
  discountPercent: number;
  image: string;
  images: string[];
  category: string;
  dietaryType: DietaryType;
  spiceLevel: SpiceLevel;
  prepTimeMinutes: number;
  servingSize?: string;
  calories?: number;
  allergens: string[];
  isPerishable: boolean;
  variants: IVariant[];
  defaultSku: string;
  totalStock: number;
  rating: number;
  reviewCount: number;
  kitchen?: FoodDishKitchenRef;
  _raw: IProduct;
}

export interface FoodCategory {
  _id: string;
  title: string;
  slug: string;
  image?: string;
  vertical?: string;
  redirectType?: "none" | "product" | "external";
  redirectId?: string;
  externalUrl?: string;
}

export function extractDishImages(raw: any): string[] {
  if (!Array.isArray(raw?.images)) return [];
  return raw.images
    .map((img: any) => (typeof img === "string" ? img : img?.url))
    .filter((url: unknown): url is string => typeof url === "string" && url.trim().length > 0);
}

export function toFoodDish(raw: any): FoodDish {
  const images = extractDishImages(raw);
  const price = Number(raw?.price || 0);
  const originalPrice = Number(raw?.originalPrice || 0);
  const discountPercent =
    originalPrice > price && originalPrice > 0
      ? Math.round(((originalPrice - price) / originalPrice) * 100)
      : 0;

  const variants: IVariant[] = Array.isArray(raw?.variants) ? raw.variants : [];
  const inStockVariant = variants.find((v) => Number(v?.stock || 0) > 0) || variants[0];
  const defaultSku =
    inStockVariant?.sku ||
    String(raw?._id || raw?.id || raw?.slug || "dish-default");

  const store = raw?.storeId && typeof raw.storeId === "object" ? raw.storeId : null;
  const fd = raw?.foodDetails || {};

  const dietaryRaw = String(fd.dietaryType || "VEG").toUpperCase();
  const dietaryType: DietaryType =
    dietaryRaw === "NON_VEG" || dietaryRaw === "EGG" || dietaryRaw === "VEGAN"
      ? dietaryRaw
      : "VEG";

  const spiceRaw = String(fd.spiceLevel || "NONE").toUpperCase();
  const spiceLevel: SpiceLevel =
    spiceRaw === "MILD" || spiceRaw === "MEDIUM" || spiceRaw === "SPICY"
      ? spiceRaw
      : "NONE";

  const kitchen: FoodDishKitchenRef | undefined = store?._id
    ? {
        id: String(store._id),
        name: String(store.name || raw?.brand || "QuickBihar Kitchen"),
        logoUrl: store.logoUrl || store.logo?.url,
        isOpen: store.isOpen !== false,
        city: store.address?.city || store.city,
        cuisines: Array.isArray(store.foodConfig?.cuisineTypes)
          ? store.foodConfig.cuisineTypes
          : Array.isArray(store.foodConfig?.cuisines)
            ? store.foodConfig.cuisines
            : [],
        avgPrepTimeMinutes: store.foodConfig?.avgPrepTimeMinutes,
        packagingFee: store.foodConfig?.packagingFee,
        minOrderAmount: store.foodConfig?.minOrderAmount,
        isPureVeg: Boolean(store.foodConfig?.isPureVeg),
        fssaiNumber: store.foodConfig?.fssaiNumber,
      }
    : undefined;

  return {
    id: String(raw?._id || raw?.id || ""),
    slug: String(raw?.slug || raw?._id || ""),
    title: String(raw?.title || raw?.name || "Fresh Dish"),
    description: String(raw?.description || ""),
    price,
    originalPrice: originalPrice > price ? originalPrice : undefined,
    discountPercent,
    image: images[0] || "",
    images,
    category: String(raw?.category || "Meals"),
    dietaryType,
    spiceLevel,
    prepTimeMinutes: Number(
      fd.prepTimeMinutes || store?.foodConfig?.avgPrepTimeMinutes || 0,
    ),
    servingSize: fd.servingSize,
    calories: typeof fd.calories === "number" ? fd.calories : undefined,
    allergens: Array.isArray(fd.allergens) ? fd.allergens : [],
    isPerishable: fd.isPerishable !== false,
    variants,
    defaultSku,
    totalStock: Number(
      raw?.totalStock ??
        variants.reduce((acc, v) => acc + Number(v?.stock || 0), 0),
    ),
    rating: Number(raw?.ratings?.average || 0),
    reviewCount: Number(raw?.ratings?.count || 0),
    kitchen,
    _raw: raw,
  };
}

export interface FoodProductQueryParams {
  search?: string;
  category?: string;
  categoryId?: string;
  dietaryType?: DietaryType;
  spiceLevel?: SpiceLevel;
  maxPrepTimeMinutes?: number;
  storeId?: string;
  minPrice?: number;
  maxPrice?: number;
  sortBy?: "prep_time" | "rating" | "price_low" | "price_high" | "trending" | "newest";
  page?: number;
  limit?: number;
}

export interface FoodKitchenQueryParams {
  search?: string;
  city?: string;
  cuisine?: string;
  isPureVeg?: boolean;
  isOpen?: boolean;
  lat?: number;
  lng?: number;
  sortBy?: "prepTime" | "nearest" | "name" | "newest";
  page?: number;
  limit?: number;
}

export async function getFoodProductsRequest(params: FoodProductQueryParams = {}) {
  const response = await axiosInstance.get("/products/public", {
    params: { ...params, vertical: "FOOD" },
  });
  return response.data;
}

export async function getFoodTrendingRequest(limit = 10): Promise<FoodDish[]> {
  const response = await axiosInstance.get("/products/trending", {
    params: { vertical: "FOOD", limit },
  });
  const rows = response.data?.data || [];
  return Array.isArray(rows) ? rows.map(toFoodDish) : [];
}

export async function getFoodDishByIdRequest(idOrSlug: string): Promise<FoodDish | null> {
  const response = await axiosInstance.get(`/products/${encodeURIComponent(idOrSlug)}`);
  const row = response.data?.data || response.data?.product || response.data;
  if (!row || (!row._id && !row.id)) return null;
  return toFoodDish(row);
}

export async function getSimilarFoodRequest(id: string, limit = 8): Promise<FoodDish[]> {
  const response = await axiosInstance.get(
    `/products/${encodeURIComponent(id)}/similar`,
    { params: { limit } },
  );
  const rows = response.data?.data || [];
  return Array.isArray(rows)
    ? rows.filter((p: any) => !p.vertical || p.vertical === "FOOD").map(toFoodDish)
    : [];
}

export async function getFoodKitchensRequest(params: FoodKitchenQueryParams = {}) {
  const response = await axiosInstance.get("/stores/public", {
    params: {
      ...params,
      type: "FOOD",
      ...(params.isPureVeg !== undefined ? { isPureVeg: String(params.isPureVeg) } : {}),
      ...(params.isOpen !== undefined ? { isOpen: String(params.isOpen) } : {}),
    },
  });
  return response.data;
}

export async function getFoodKitchenByIdRequest(id: string): Promise<FoodKitchen | null> {
  const response = await axiosInstance.get(`/stores/${encodeURIComponent(id)}`);
  return response.data?.data || null;
}

export async function getFoodCategoriesRequest(): Promise<FoodCategory[]> {
  const response = await axiosInstance.get("/categories/public", {
    params: { vertical: "FOOD" },
  });
  const rows = response.data?.data || [];
  return Array.isArray(rows) ? rows : [];
}
