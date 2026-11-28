import {
    createStoreDAO,
    createStoreConfigDAO,
    updateStoreDAO,
    getStoreByIdDAO,
    getNearbyStoresDAO,
    getStoresBySellerDAO,
    getStoreConfigDAO,
    updateStoreConfigDAO
} from "./store.dao";
import type { CreateStoreInput, UpdateStoreInput } from "./store.types";
import { StoreType } from "./store.schema";
import { Seller } from "@/modules/common/seller/seller.model";
import { ApiError } from "@/utils/ApiError";
import { buildStoreSetupStatus, mergeStoreForSetup } from "./store.setup";
import { findServiceableStores, type ServiceabilityTarget } from "./serviceability.service";
import { Store } from "./store.model";
import { Product } from "@/modules/clothing/products/product.model";
import { coordinatesFromGeoJson, distanceKmBetween } from "@/utils/geo.util";


export const createStoreService = async (data: CreateStoreInput, sellerId: string) => {
    // 🛡️ Validate Seller Type
    const seller = await Seller.findOne({ userId: sellerId });
    if (!seller) {
        throw new ApiError(404, "Seller profile not found");
    }

    if (seller.status !== "APPROVED" || !seller.isVerified) {
        throw new ApiError(403, "Seller approval is required before creating a store.");
    }

    if (seller.sellerType !== data.type) {
        throw new ApiError(400, `You are registered as a ${seller.sellerType} seller. You cannot create a ${data.type} store.`);
    }

    // 🛡️ Validate Max Stores (1 per user)
    const existingStores = await getStoresBySellerDAO(sellerId);
    if (existingStores && existingStores.length > 0) {
        throw new ApiError(400, "You already have a store. A seller can only have one store at a time.");
    }

    const { config, ...storeData } = data;
    const setup = buildStoreSetupStatus(storeData);

    const store = await createStoreDAO({
        ...storeData,
        sellerId,
        currentLocation: {
            type: "Point",
            coordinates: [data.currentLocation.lng, data.currentLocation.lat],
        },
        isSetupComplete: setup.isComplete,
        setupCompletedAt: setup.isComplete ? new Date() : undefined,
        setupMissingFields: setup.missingFields,
    });


    if (data.config) {
        await createStoreConfigDAO(data.type as StoreType, {
            ...data.config,
            storeId: store._id,
        });
    }

    return store;
};


export const updateStoreService = async (id: string, data: UpdateStoreInput) => {
    const existingStore = await getStoreByIdDAO(id);
    if (!existingStore) {
        throw new ApiError(404, "Store not found");
    }

    const updateData: any = { ...data };

    if (data.currentLocation) {
        updateData.currentLocation = {
            type: "Point",
            coordinates: [data.currentLocation.lng, data.currentLocation.lat],
        };
    }

    delete updateData.config;
    const setup = buildStoreSetupStatus(mergeStoreForSetup(existingStore, updateData));
    updateData.isSetupComplete = setup.isComplete;
    updateData.setupMissingFields = setup.missingFields;
    updateData.setupCompletedAt = setup.isComplete ? (existingStore.setupCompletedAt || new Date()) : null;

    const store = await updateStoreDAO(id, updateData);

    if (store && data.config) {
        await updateStoreConfigDAO(store.type as StoreType, store._id as unknown as string, data.config);
    }

    return store;
};


export const toggleStoreStatusService = async (id: string, isOpen: boolean) => {
    return updateStoreDAO(id, { isOpen });
};

export const verifyStoreService = async (id: string, isVerified: boolean) => {
    return updateStoreDAO(id, { isVerified });
};


export const getNearbyStoresService = async (lng: number, lat: number, radiusKm: number, type?: StoreType, isOpen?: boolean) => {
    return getNearbyStoresDAO(lng, lat, radiusKm, type, isOpen);
};

/**
 * Hyperlocal serviceability check: returns whether any active storefront store can
 * deliver to the target (pincode and/or GPS), plus the matching stores sorted
 * nearest-first. Powers the storefront's "Service Unavailable" gate.
 */
export const checkServiceabilityService = async (target: ServiceabilityTarget) => {
    const matches = await findServiceableStores(target);
    const stores = matches.map(({ store, matchedBy, distanceKm }) => {
        const s = store as any;
        return {
            _id: s._id?.toString(),
            name: s.name,
            logoUrl: s.logoUrl,
            type: s.type,
            city: s.address?.city,
            pincode: s.address?.pincode,
            matchedBy,
            distanceKm: distanceKm != null ? Number(distanceKm.toFixed(2)) : null,
        };
    });
    return {
        serviceable: stores.length > 0,
        storeCount: stores.length,
        stores,
    };
};

export const getSellerStoresService = async (sellerId: string) => {
    console.log("sellerId", sellerId)
    return getStoresBySellerDAO(sellerId);
};

export const getPublicStoresService = async (query: any = {}) => {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
    const filter: any = { isActive: true, isVerified: true };

    if (query.type) {
        filter.type = query.type;
    }
    if (query.city && String(query.city).trim()) {
        filter["address.city"] = { $regex: new RegExp(String(query.city).trim(), "i") };
    }
    if (query.isPureVeg === "true" || query.isPureVeg === true) {
        filter["foodConfig.isPureVeg"] = true;
    }
    if (query.isOpen === "true") {
        filter.isOpen = true;
    } else if (query.isOpen === "false") {
        filter.isOpen = false;
    }
    if (query.cuisine && String(query.cuisine).trim()) {
        filter["foodConfig.cuisineTypes"] = { $regex: new RegExp(String(query.cuisine).trim(), "i") };
    }
    if (query.search && String(query.search).trim()) {
        const rx = new RegExp(String(query.search).trim(), "i");
        filter.$or = [
            { name: rx },
            { description: rx },
            { "address.city": rx },
            { "foodConfig.cuisineTypes": rx },
        ];
    }

    const stores = await Store.find(filter).sort({ isOpen: -1, createdAt: -1 }).lean();
    const storeIds = stores.map((s: any) => s._id);

    const productCounts = storeIds.length
        ? await Product.aggregate([
            {
                $match: {
                    storeId: { $in: storeIds },
                    isDeleted: false,
                    isActive: true,
                    $or: [{ approvalStatus: "APPROVED" }, { approvalStatus: { $exists: false } }],
                },
            },
            { $group: { _id: "$storeId", count: { $sum: 1 } } },
        ])
        : [];
    const countMap = new Map(productCounts.map((row: any) => [row._id.toString(), Number(row.count || 0)]));

    const userLat = query.lat != null ? Number(query.lat) : null;
    const userLng = query.lng != null ? Number(query.lng) : null;

    const userCoords =
        userLat != null && userLng != null && Number.isFinite(userLat) && Number.isFinite(userLng)
            ? { latitude: userLat, longitude: userLng }
            : null;

    const enriched = stores.map((store: any) => {
        const storeCoords = coordinatesFromGeoJson(store.currentLocation);
        const km = userCoords && storeCoords ? distanceKmBetween(userCoords, storeCoords) : null;
        const distanceKm = km != null ? Number(km.toFixed(2)) : null;
        return {
            ...store,
            productCount: countMap.get(store._id.toString()) || 0,
            distanceKm,
        };
    });

    if (query.sortBy === "prepTime") {
        enriched.sort(
            (a: any, b: any) =>
                Number(a.foodConfig?.avgPrepTimeMinutes || 999) - Number(b.foodConfig?.avgPrepTimeMinutes || 999),
        );
    } else if (query.sortBy === "name") {
        enriched.sort((a: any, b: any) => String(a.name || "").localeCompare(String(b.name || "")));
    } else if (query.sortBy === "nearest") {
        enriched.sort(
            (a: any, b: any) =>
                (a.distanceKm ?? Number.POSITIVE_INFINITY) - (b.distanceKm ?? Number.POSITIVE_INFINITY),
        );
    }

    const total = enriched.length;
    const skip = (page - 1) * limit;
    return {
        data: enriched.slice(skip, skip + limit),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
    };
};

export const getStoreDetailsService = async (id: string) => {
    const store = await getStoreByIdDAO(id);
    if (!store) return null;

    const countProductsSafely = async (): Promise<number> => {
        try {
            const db = (Product as any)?.db;
            if (db && typeof db.readyState === "number" && db.readyState !== 1) {
                return 0;
            }
            return await Product.countDocuments({
                storeId: store._id,
                isDeleted: false,
                isActive: true,
                $or: [{ approvalStatus: "APPROVED" }, { approvalStatus: { $exists: false } }],
            });
        } catch {
            return 0;
        }
    };

    const [config, productCount] = await Promise.all([
        getStoreConfigDAO(store.type as StoreType, store._id as unknown as string),
        countProductsSafely(),
    ]);

    return {
        ...(typeof (store as any).toObject === "function" ? (store as any).toObject() : store),
        config,
        productCount,
    };
};

