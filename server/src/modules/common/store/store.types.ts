import { z } from "zod";
import { Document, Types } from "mongoose";
import {
    createStoreSchema,
    updateStoreSchema,
    searchNearbyStoresSchema,
    checkServiceabilitySchema,
    StoreType
} from "./store.schema";

export type CreateStoreInput = z.infer<typeof createStoreSchema>;
export type UpdateStoreInput = z.infer<typeof updateStoreSchema>;
export type SearchNearbyStoresInput = z.infer<typeof searchNearbyStoresSchema>;
export type CheckServiceabilityInput = z.infer<typeof checkServiceabilitySchema>;



export interface IStore extends Document {
    sellerId: Types.ObjectId;
    name: string;
    description?: string;
    logoUrl?: string;
    bannerUrl?: string;
    storeImages: string[];
    storeVideo?: string;
    type: StoreType;
    address: {
        line1: string;
        city: string;
        state: string;
        pincode: string;
        country?: string;
        postalCode?: string;
    };
    contact?: {
        email?: string;
        phone?: string;
    };
    categoryConfig?: {
        primaryCategory?: string;
        subcategories?: string[];
        assignedByAdmin?: boolean;
    };
    deliveryConfig?: {
        deliveryAreas?: string[];
        shippingFee?: number;
        freeShippingThreshold?: number;
    };
    foodConfig?: {
        fssaiNumber?: string;
        avgPrepTimeMinutes?: number;
        isPureVeg?: boolean;
        cuisineTypes?: string[];
        packagingFee?: number;
    };
    jeweleryConfig?: {
        bisLicenseNumber?: string;
        hallmarkCertified?: boolean;
        insuredDelivery?: boolean;
    };
    seo?: {
        storeTitle?: string;
        metaTitle?: string;
        metaDescription?: string;
    };

    policyRefs?: {
        returnPolicy?: Types.ObjectId;
        refundPolicy?: Types.ObjectId;
        shippingPolicy?: Types.ObjectId;
        termsPolicy?: Types.ObjectId;
    };
    currentLocation: {
        type: "Point";
        coordinates: [number, number];
    };
    isOpen: boolean;
    isActive: boolean;
    isVerified: boolean;
    timings: {
        day: number;
        openTime: string;
        closeTime: string;
        isClosed?: boolean;
    }[];
    deliveryRadiusKm?: number;
    minOrderAmount?: number;
    deliveryFee?: number;
    isSetupComplete?: boolean;
    setupCompletedAt?: Date;
    setupMissingFields?: string[];
}

export interface IClothingStoreConfig extends Document {
    storeId: Types.ObjectId;
    availableBrands: string[];
    returnDays?: number;
    hasTrial?: boolean;
}
