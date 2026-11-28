/**
 * Delivery (rider) service.
 *
 * Owns the rider-facing side of fulfillment: rider profiles, dashboards, earnings and payouts,
 * the offer accept/reject flow, and the live delivery status machine (assigned → picked up →
 * in transit → delivered) with OTP verification, earnings crediting, and realtime socket updates.
 * Matching itself is delegated to the matching service; persistence spans the DeliveryBoy, Order,
 * SubOrder and payout models.
 */

import { Types } from "mongoose";
import { SocketEvents } from "@/constants/socketEvents";
import { ApiError } from "@/utils/ApiError";
import { AdminPayout } from "@/modules/common/admin/admin.model";
import * as appConfigService from "@/modules/common/appConfig/appConfig.service";
import { DeliveryBoy } from "@/modules/common/deliveryBoy/delivery.model";
import { Order } from "@/modules/common/order/order.model";
import { SubOrder, SubOrderStatus } from "@/modules/common/order/subOrder.model";
import { DeliveryStatus, OrderStatus } from "@/modules/common/order/order.type";
import { orderService } from "@/modules/common/order/order.service";
import { socketService } from "@/modules/common/socket/socket.service";
import { User } from "@/modules/common/user/user.model";
import { MAX_RIDER_REJECTIONS_PER_SUB_ORDER, RiderOffer } from "@/modules/common/fulfillment/riderOffer.model";
import { SubOrderService } from "@/modules/common/order/subOrder.service";
import * as matchingService from "./matching.service";
import { buildSubOrderVerticalCondition } from "@/utils/verticalFilter";
import { riderCapacitySnapshot } from "./riderCapacity";
import {
    assertRiderCanAcceptOffers,
    riderApprovalSnapshot,
    riderApprovalSnapshotChanged,
    riderCanAcceptOffers,
    riderOfferBlockMessage,
    riderProfileMissingFields,
} from "./riderEligibility";

const ACTIVE_DELIVERY_STATUSES = [
    DeliveryStatus.ASSIGNED,
    DeliveryStatus.ACCEPTED,
    DeliveryStatus.ARRIVING_AT_STORE,
    DeliveryStatus.REACHED_STORE,
    DeliveryStatus.PICKUP_VERIFICATION_PENDING,
    DeliveryStatus.PICKED_UP,
    DeliveryStatus.IN_TRANSIT,
    DeliveryStatus.NEAR_CUSTOMER,
    DeliveryStatus.OUT_FOR_DELIVERY,
];

const transitionMap: Record<string, DeliveryStatus> = {
    [DeliveryStatus.ASSIGNED]: DeliveryStatus.ACCEPTED,
    [DeliveryStatus.ACCEPTED]: DeliveryStatus.PICKED_UP,
    [DeliveryStatus.PICKED_UP]: DeliveryStatus.OUT_FOR_DELIVERY,
    [DeliveryStatus.OUT_FOR_DELIVERY]: DeliveryStatus.DELIVERED,
};

const timestampFieldByStatus: Partial<Record<DeliveryStatus, string>> = {
    [DeliveryStatus.ACCEPTED]: "delivery.acceptedAt",
    [DeliveryStatus.PICKED_UP]: "delivery.pickedUpAt",
    [DeliveryStatus.OUT_FOR_DELIVERY]: "delivery.outForDeliveryAt",
    [DeliveryStatus.DELIVERED]: "delivery.deliveredAt",
};

const locationPayload = (location?: { latitude: number; longitude: number; heading?: number }) =>
    location
        ? {
            latitude: location.latitude,
            longitude: location.longitude,
            heading: location.heading || 0,
            updatedAt: new Date(),
        }
        : undefined;

const idString = (value: any): string => {
    if (!value) return "";
    if (typeof value === "string") return value;
    if (typeof value.toHexString === "function") return value.toHexString();
    if (value._id) return idString(value._id);
    return value.toString?.() || String(value);
};

const toObjectId = (value: any) => new Types.ObjectId(idString(value));

const coordinatesFromGeoJson = (currentLocation?: any) =>
    currentLocation
        ? {
            longitude: currentLocation.coordinates?.[0],
            latitude: currentLocation.coordinates?.[1],
        }
        : null;

const finiteLocation = (location?: any) => {
    const latitude = Number(location?.latitude);
    const longitude = Number(location?.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    return { latitude, longitude };
};

const distanceKmBetween = (from?: any, to?: any) => {
    const origin = finiteLocation(from);
    const destination = finiteLocation(to);
    if (!origin || !destination) return null;

    const radiusKm = 6371;
    const toRadians = (degrees: number) => degrees * (Math.PI / 180);
    const dLat = toRadians(destination.latitude - origin.latitude);
    const dLng = toRadians(destination.longitude - origin.longitude);
    const lat1 = toRadians(origin.latitude);
    const lat2 = toRadians(destination.latitude);
    const a = Math.sin(dLat / 2) ** 2
        + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    return radiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const populateOrder = (query: any) =>
    query
        .populate("userId", "fullName email phone")
        .populate("delivery.partnerUserId", "fullName email phone");

const normalizeStatus = (order: any) => order?.delivery?.status || DeliveryStatus.UNASSIGNED;

const dateRangeFilter = (field: string, query: any) => {
    const range: any = {};
    if (query.dateFrom) range.$gte = query.dateFrom;
    if (query.dateTo) {
        const end = new Date(query.dateTo);
        end.setHours(23, 59, 59, 999);
        range.$lte = end;
    }
    return Object.keys(range).length ? { [field]: range } : {};
};

const dateRange = (query: any) => {
    const range: any = {};
    if (query.dateFrom) range.$gte = query.dateFrom;
    if (query.dateTo) {
        const end = new Date(query.dateTo);
        end.setHours(23, 59, 59, 999);
        range.$lte = end;
    }
    return Object.keys(range).length ? range : null;
};

const deliveryHistoryDateFilter = (query: any) => {
    const range = dateRange(query);
    if (!range) return {};

    const fields = [
        "delivery.assignedAt",
        "updatedAt",
        "createdAt",
    ];

    return { $or: fields.map((field) => ({ [field as string]: range })) };
};

const walletOf = (profile: any) => profile?.wallet || {
    availableBalance: 0,
    pendingPayoutBalance: 0,
    lifetimeEarnings: 0,
    collectedCodLiability: 0,
};

const PROFILE_UPI_METHOD_ID = "PROFILE_UPI";
const PROFILE_BANK_METHOD_ID = "PROFILE_BANK";

const emptyDeliveryProfile = (user: any) => ({
    userId: user?._id || user,
    fullName: user?.fullName,
    email: user?.email,
    phone: user?.phone,
    status: "PENDING",
    isVerified: false,
    isOnline: false,
    wallet: walletOf(null),
});

const payoutMethodLabel = (method: any) => {
    if (method.type === "BANK") return method.bank?.bankName || method.label || "Bank account";
    if (method.type === "UPI") return method.upi?.upiId || method.label || "UPI";
    return method.label || method.type;
};

const serializePayoutMethod = (method: any) => ({
    _id: method._id?.toString(),
    type: method.type,
    label: method.label,
    status: method.status,
    isDefault: !!method.isDefault,
    bank: method.bank,
    upi: method.upi,
    rejectionReason: method.rejectionReason,
    verifiedAt: method.verifiedAt,
    createdAt: method.createdAt,
    displayName: payoutMethodLabel(method),
});

const profilePayoutMethodStatus = (profile: any) =>
    profile?.status === "APPROVED" && profile?.isVerified ? "VERIFIED" : "PENDING_VERIFICATION";

const serializeProfilePayoutMethods = (profile: any) => {
    const methods: any[] = [];
    const bankDetails = profile?.bankDetails || {};
    const status = profilePayoutMethodStatus(profile);
    if (bankDetails.upi) {
        methods.push({
            _id: PROFILE_UPI_METHOD_ID,
            type: "UPI",
            label: "Profile UPI",
            status,
            isDefault: false,
            upi: { upiId: bankDetails.upi },
            displayName: `Profile UPI - ${bankDetails.upi}`,
            source: "PROFILE",
        });
    }
    if (bankDetails.accountNumber && bankDetails.ifsc && bankDetails.bankName) {
        const last4 = String(bankDetails.accountNumber).slice(-4);
        methods.push({
            _id: PROFILE_BANK_METHOD_ID,
            type: "BANK",
            label: "Profile Bank",
            status,
            isDefault: false,
            bank: {
                accountHolderName: profile?.userId?.fullName,
                accountNumber: bankDetails.accountNumber,
                ifsc: bankDetails.ifsc,
                bankName: bankDetails.bankName,
            },
            displayName: `Profile Bank - A/C ${last4}`,
            source: "PROFILE",
        });
    }
    return methods;
};

const resolvePayoutMethod = (profile: any, payoutMethodId: string) => {
    if (payoutMethodId === PROFILE_UPI_METHOD_ID || payoutMethodId === PROFILE_BANK_METHOD_ID) {
        return serializeProfilePayoutMethods(profile).find((method) => method._id === payoutMethodId) || null;
    }
    return profile.payoutMethods?.id?.(payoutMethodId) || null;
};

const serializeDeliveryProfile = (profile: any) => {
    const missingFields = riderProfileMissingFields(profile);
    return {
        _id: profile._id?.toString(),
        userId: profile.userId,
        fullName: profile.userId?.fullName,
        email: profile.userId?.email,
        phone: profile.userId?.phone || profile.phone,
        status: profile.status,
        isVerified: !!profile.isVerified,
        isOnline: !!profile.isOnline,
        vehicleType: profile.vehicleType,
        vehicleNumber: profile.vehicleNumber,
        licenseNumber: profile.licenseNumber,
        supportedVerticals: Array.isArray(profile.supportedVerticals) && profile.supportedVerticals.length
            ? profile.supportedVerticals
            : ["CLOTHING", "JEWELERY", "FOOD"],
        equipment: {
            hasInsulatedBag: Boolean(profile.equipment?.hasInsulatedBag),
        },
        address: profile.address,
        bankDetails: profile.bankDetails,
        payoutMethods: (profile.payoutMethods || []).map(serializePayoutMethod),
        wallet: walletOf(profile),
        currentLocation: coordinatesFromGeoJson(profile.currentLocation),
        approvalMissingFields: missingFields,
        canAcceptOffers: riderCanAcceptOffers(profile),
        offerBlockReason: riderOfferBlockMessage(profile),
    };
};

const serializeOffer = (offer: any) => ({
    _id: offer._id?.toString(),
    offerId: offer.offerId,
    subOrderId: offer.subOrderId,
    status: offer.status,
    stage: offer.stage,
    radiusKm: offer.radiusKm,
    payoutAmount: offer.payoutAmount,
    distanceKm: offer.distanceKm,
    riderDistanceToStoreKm: offer.riderDistanceToStoreKm,
    expiresAt: offer.expiresAt,
    createdAt: offer.createdAt,
    metadata: offer.metadata || {},
    subOrder: offer.subOrderObjectId,
});

const mapSubOrderToRiderFormat = (subOrder: any) => {
    if (!subOrder) return null;
    const parentOrder = subOrder.parentOrderId || {};
    const storeObj = subOrder.storeId && typeof subOrder.storeId === "object" ? subOrder.storeId : null;
    const vertical = subOrder.vertical || storeObj?.type || parentOrder.vertical || "CLOTHING";
    return {
        _id: subOrder._id?.toString(),
        orderId: subOrder.subOrderId,
        vertical,
        storeName: storeObj?.name,
        storeType: storeObj?.type || vertical,
        userId: parentOrder.userId,
        shippingAddress: parentOrder.shippingAddress || {},
        items: subOrder.items || [],
        status: subOrder.status,
        payableAmount: subOrder.payableAmount,
        shippingFee: subOrder.shippingFee,
        packageDetails: {
            ...(subOrder.packageDetails || {}),
            isPerishable: Boolean(subOrder.packageDetails?.isPerishable || vertical === "FOOD"),
            isHighValue: Boolean(subOrder.packageDetails?.isHighValue || vertical === "JEWELERY"),
        },
        delivery: {
            status: subOrder.delivery?.status || subOrder.status,
            partnerUserId: subOrder.delivery?.riderId,
            payoutAmount: subOrder.delivery?.payoutAmount || 0,
            pickupOtp: subOrder.delivery?.pickupOtp,
            deliveryOtp: subOrder.delivery?.deliveryOtp,
            events: subOrder.delivery?.events || [],
            currentLocation: subOrder.delivery?.currentLocation,
            pickupPhoto: subOrder.delivery?.pickupPhoto,
            deliveryPhoto: subOrder.delivery?.deliveryPhoto,
            deliverySignature: subOrder.delivery?.deliverySignature,
        },
        createdAt: subOrder.createdAt,
        updatedAt: subOrder.updatedAt,
    };
};

/**
 * Lists delivery riders for the admin console, with optional availability and text-search filters.
 *
 * @param query - Filters: `available` (online only) and `search` (name/email/phone).
 * @returns Serialized rider rows for the admin riders table.
 */
export async function listAdminRiders(query: any = {}) {
    const filter: any = { status: "APPROVED", isVerified: true };
    if (query.available) filter.isOnline = true;

    const profiles = await DeliveryBoy.find(filter)
        .populate("userId", "fullName email phone roleId isBlocked isVerified")
        .sort({ isOnline: -1, updatedAt: -1 })
        .limit(200)
        .lean();

    const search = query.search?.toLowerCase();
    const orderLocation = finiteLocation({ latitude: query.latitude, longitude: query.longitude });

    const riders = profiles
        .filter((profile: any) => {
            const user = profile.userId;
            if (!user || user.isBlocked) return false;
            if (!search) return true;
            return [user.fullName, user.email, user.phone, profile.vehicleNumber, profile.licenseNumber]
                .filter(Boolean)
                .some((value) => String(value).toLowerCase().includes(search));
        })
        .map((profile: any) => {
            const currentLocation = coordinatesFromGeoJson(profile.currentLocation);
            const distanceKm = distanceKmBetween(orderLocation, currentLocation);
            return {
                _id: profile._id?.toString(),
                userId: profile.userId?._id?.toString(),
                fullName: profile.userId?.fullName,
                email: profile.userId?.email,
                phone: profile.userId?.phone,
                status: profile.status,
                isVerified: !!profile.isVerified,
                isOnline: !!profile.isOnline,
                vehicleType: profile.vehicleType,
                vehicleNumber: profile.vehicleNumber,
                licenseNumber: profile.licenseNumber,
                wallet: profile.wallet || { availableBalance: 0, pendingPayoutBalance: 0, lifetimeEarnings: 0 },
                currentLocation,
                ...(distanceKm !== null ? { distanceKm: Number(distanceKm.toFixed(2)) } : {}),
            };
        });

    if (orderLocation) {
        riders.sort((a: any, b: any) => {
            const aDistance = typeof a.distanceKm === "number" ? a.distanceKm : Number.POSITIVE_INFINITY;
            const bDistance = typeof b.distanceKm === "number" ? b.distanceKm : Number.POSITIVE_INFINITY;
            if (aDistance !== bDistance) return aDistance - bDistance;
            return Number(b.isOnline) - Number(a.isOnline);
        });
    }

    return riders;
}

/**
 * Admin review of a single rider KYC document. Updates only the targeted
 * document's status (and its rejection reason when rejected), leaving the rider's
 * other documents and overall approval untouched, then notifies the rider in
 * realtime so their app can prompt a re-upload of just the rejected document.
 *
 * @param riderProfileId - The DeliveryBoy profile id.
 * @param adminUserId - The reviewing admin's user id (recorded on the notification for audit).
 * @param data - The document key, decision, and optional rejection reason.
 */
export async function reviewRiderDocument(
    riderProfileId: string,
    adminUserId: string,
    data: { document: string; status: "APPROVED" | "REJECTED"; rejectionReason?: string },
) {
    const profile = await DeliveryBoy.findById(riderProfileId);
    if (!profile) throw new ApiError(404, "Rider profile not found");

    const basePath = `documents.${data.document}`;
    profile.set(`${basePath}.status`, data.status);
    profile.set(`${basePath}.rejectionReason`, data.status === "REJECTED" ? data.rejectionReason : null);
    await profile.save();

    // Notify the rider in realtime so their app can gate re-uploads to the rejected doc only.
    if (profile.userId) {
        socketService.emitToUser(profile.userId.toString(), "rider_document_reviewed", {
            document: data.document,
            status: data.status,
            rejectionReason: data.status === "REJECTED" ? data.rejectionReason ?? null : null,
            reviewedBy: adminUserId,
        });
    }

    return {
        riderId: profile._id?.toString(),
        document: data.document,
        status: data.status,
        reviewedDocument: profile.get(basePath),
    };
}

/**
 * Returns the authenticated rider's full delivery profile.
 *
 * @param userId - The rider's user id.
 * @returns The rider's delivery profile.
 */
export async function getMyProfile(userId: string) {
    const profile = await DeliveryBoy.findOne({ userId }).populate("userId", "fullName email phone").lean();
    if (!profile) {
        const user = await User.findById(userId).select("fullName email phone").lean();
        const emptyProfile = serializeDeliveryProfile(emptyDeliveryProfile(user));
        return {
            profile: emptyProfile,
            stats: {
                activeOrders: 0,
                completedOrders: 0,
            },
        };
    }

    const activeStatuses = ["READY_FOR_PICKUP", "RIDER_ASSIGNED", "RIDER_ARRIVING", "RIDER_REACHED_STORE", "PICKED_UP", "IN_TRANSIT", "NEAR_CUSTOMER"];
    const activeOrders = await SubOrder.countDocuments({
        "delivery.riderId": new Types.ObjectId(userId),
        status: { $in: activeStatuses },
    });
    const completedOrders = await SubOrder.countDocuments({
        "delivery.riderId": new Types.ObjectId(userId),
        status: "DELIVERED",
    });

    return {
        profile: serializeDeliveryProfile(profile),
        stats: {
            activeOrders,
            completedOrders,
        },
    };
}

/**
 * Returns the rider's dashboard snapshot (availability, wallet, active work, and headline stats).
 *
 * @param userId - The rider's user id.
 * @returns The dashboard summary payload.
 */
export async function getDashboard(userId: string) {
    const profile = await DeliveryBoy.findOne({ userId }).populate("userId", "fullName email phone").lean();
    if (!profile) {
        const user = await User.findById(userId).select("fullName email phone").lean();
        return {
            profile: serializeDeliveryProfile(emptyDeliveryProfile(user)),
            stats: {
                activeOrders: 0,
                todayDeliveries: 0,
                completedOrders: 0,
                pendingPayouts: 0,
                availableBalance: 0,
                pendingPayoutBalance: 0,
                lifetimeEarnings: 0,
            },
            activeOrders: [],
            recentOrders: [],
            recentPayouts: [],
        };
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const activeStatuses = ["READY_FOR_PICKUP", "RIDER_ASSIGNED", "RIDER_ARRIVING", "RIDER_REACHED_STORE", "PICKED_UP", "IN_TRANSIT", "NEAR_CUSTOMER"];

    const [
        activeOrdersDb,
        recentOrdersDb,
        todayDeliveries,
        completedOrders,
        pendingPayouts,
        recentPayouts,
    ] = await Promise.all([
        SubOrder.find({
            "delivery.riderId": new Types.ObjectId(userId),
            status: { $in: activeStatuses },
        }).populate("parentOrderId storeId").sort({ updatedAt: -1 }).limit(8).lean(),
        SubOrder.find({ "delivery.riderId": new Types.ObjectId(userId) }).populate("parentOrderId storeId").sort({ updatedAt: -1 }).limit(8).lean(),
        SubOrder.countDocuments({
            "delivery.riderId": new Types.ObjectId(userId),
            status: "DELIVERED",
            updatedAt: { $gte: todayStart },
        }),
        SubOrder.countDocuments({
            "delivery.riderId": new Types.ObjectId(userId),
            status: "DELIVERED",
        }),
        AdminPayout.countDocuments({
            partnerId: new Types.ObjectId(userId),
            partnerType: "DELIVERY",
            status: { $in: ["PENDING", "PROCESSING"] },
        }),
        AdminPayout.find({ partnerId: new Types.ObjectId(userId), partnerType: "DELIVERY" })
            .sort({ createdAt: -1 })
            .limit(5)
            .lean(),
    ]);

    const activeOrders = activeOrdersDb.map(mapSubOrderToRiderFormat).filter(Boolean);
    const recentOrders = recentOrdersDb.map(mapSubOrderToRiderFormat).filter(Boolean);

    return {
        profile: serializeDeliveryProfile(profile),
        stats: {
            activeOrders: activeOrders.length,
            todayDeliveries,
            completedOrders,
            pendingPayouts,
            availableBalance: walletOf(profile).availableBalance || 0,
            pendingPayoutBalance: walletOf(profile).pendingPayoutBalance || 0,
            lifetimeEarnings: walletOf(profile).lifetimeEarnings || 0,
        },
        activeOrders,
        recentOrders,
        recentPayouts,
    };
}

/**
 * Returns the rider's completed delivery history, paginated and filtered by the query.
 *
 * @param userId - The rider's user id.
 * @param query - Pagination/date filters.
 * @returns Paginated delivery history.
 */
export async function listHistory(userId: string, query: any = {}) {
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
    const filter: any = {
        "delivery.riderId": new Types.ObjectId(userId),
        status: { $in: ["DELIVERED", "COMPLETED", "CANCELLED", "REJECTED", "RIDER_CANCELLED", "DELIVERY_FAILED", "CUSTOMER_UNREACHABLE", "RETURNED"] },
    };

    if (query.status) {
        filter.status = query.status;
    }

    const subVerticalCond = await buildSubOrderVerticalCondition(query.vertical);
    if (subVerticalCond) {
        filter.$and = [...(filter.$and || []), subVerticalCond];
    }

    Object.assign(filter, deliveryHistoryDateFilter(query));

    const [dataDb, total] = await Promise.all([
        SubOrder.find(filter)
            .populate("parentOrderId storeId")
            .sort({ updatedAt: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean(),
        SubOrder.countDocuments(filter),
    ]);

    const data = dataDb.map(mapSubOrderToRiderFormat).filter(Boolean);

    return {
        data,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
    };
}

/**
 * Returns the rider's earnings breakdown for the requested period.
 *
 * @param userId - The rider's user id.
 * @param query - Period/range filters.
 * @returns Earnings summary and line items.
 */
export async function getEarnings(userId: string, query: any = {}) {
    const filter: any = {
        "delivery.riderId": new Types.ObjectId(userId),
        status: "DELIVERED",
    };

    Object.assign(filter, dateRangeFilter("updatedAt", query));

    const [profile, subOrders] = await Promise.all([
        DeliveryBoy.findOne({ userId }).lean(),
        SubOrder.find(filter).populate("parentOrderId").sort({ updatedAt: -1 }).limit(200).lean(),
    ]);

    if (!profile) {
        return {
            wallet: walletOf(null),
            totalCredited: 0,
            ledger: [],
        };
    }

    const ledger = subOrders.map((subOrder: any) => ({
        _id: subOrder._id?.toString(),
        orderId: subOrder.subOrderId,
        amount: Number(subOrder.delivery?.payoutAmount || 0),
        creditedAt: subOrder.updatedAt,
        deliveredAt: subOrder.updatedAt,
        customerName: subOrder.parentOrderId?.shippingAddress?.fullName || "Customer",
        status: subOrder.status,
    }));

    return {
        wallet: walletOf(profile),
        totalCredited: ledger.reduce((sum: number, item: any) => sum + item.amount, 0),
        ledger,
    };
}

/**
 * Lists the rider's payout requests and their current statuses.
 *
 * @param userId - The rider's user id.
 * @returns The rider's payout requests.
 */
export async function listPayouts(userId: string) {
    const profile = await DeliveryBoy.findOne({ userId }).populate("userId", "fullName email phone").lean();
    if (!profile) {
        return {
            wallet: walletOf(null),
            payoutMethods: [],
            payouts: [],
        };
    }

    const payouts = await AdminPayout.find({ partnerId: userId, partnerType: "DELIVERY" })
        .populate("processedBy", "fullName email")
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();

    return {
        wallet: walletOf(profile),
        payoutMethods: [
            ...serializeProfilePayoutMethods(profile),
            ...(profile.payoutMethods || []).map(serializePayoutMethod),
        ],
        payouts,
    };
}

/**
 * Adds a payout method (e.g. bank account / UPI) for the rider.
 *
 * @param userId - The rider's user id.
 * @param data - Validated payout-method details.
 * @returns The created payout method.
 */
export async function addPayoutMethod(userId: string, data: any) {
    const profile: any = await DeliveryBoy.findOne({ userId, status: "APPROVED", isVerified: true });
    if (!profile) throw new ApiError(403, "Approved delivery profile required");

    const hasDefault = (profile.payoutMethods || []).some((method: any) => method.isDefault);
    profile.payoutMethods.push({
        ...data,
        status: "PENDING_VERIFICATION",
        isDefault: !hasDefault,
        createdAt: new Date(),
    });
    await profile.save();

    const method = profile.payoutMethods[profile.payoutMethods.length - 1];
    return serializePayoutMethod(method);
}

/**
 * Marks one of the rider's payout methods as the default.
 *
 * @param userId - The rider's user id.
 * @param methodId - Id of the payout method to make default.
 * @returns The updated payout-method set.
 */
export async function setDefaultPayoutMethod(userId: string, methodId: string) {
    const profile: any = await DeliveryBoy.findOne({ userId });
    if (!profile) throw new ApiError(404, "Delivery profile not found");

    const method = profile.payoutMethods.id(methodId);
    if (!method) throw new ApiError(404, "Payout method not found");
    if (method.status !== "VERIFIED") {
        throw new ApiError(400, "Only verified payout methods can be set as default");
    }

    profile.payoutMethods.forEach((item: any) => {
        item.isDefault = item._id.toString() === methodId;
    });
    await profile.save();

    return profile.payoutMethods.map(serializePayoutMethod);
}

/**
 * Creates a payout (withdrawal) request against the rider's available wallet balance.
 *
 * @param userId - The rider's user id.
 * @param data - Validated payout-request payload (amount, method).
 * @returns The created payout request.
 */
export async function createPayoutRequest(userId: string, data: any) {
    const profile: any = await DeliveryBoy.findOne({ userId, status: "APPROVED", isVerified: true }).populate("userId", "fullName email phone");
    if (!profile) throw new ApiError(403, "Approved delivery profile required");

    const method = resolvePayoutMethod(profile, data.payoutMethodId);
    if (!method || method.status !== "VERIFIED") {
        throw new ApiError(400, "A verified payout method is required before requesting payout");
    }

    const wallet = walletOf(profile);
    if ((wallet.availableBalance || 0) < data.amount) {
        throw new ApiError(400, "Insufficient available balance for this payout request");
    }

    wallet.availableBalance -= data.amount;
    wallet.pendingPayoutBalance = (wallet.pendingPayoutBalance || 0) + data.amount;
    profile.wallet = wallet;

    const payout = await AdminPayout.create({
        partnerId: new Types.ObjectId(userId),
        partnerType: "DELIVERY",
        amount: data.amount,
        status: "PENDING",
        method: method.displayName || payoutMethodLabel(method),
        ...(Types.ObjectId.isValid(method._id) ? { payoutMethodId: method._id } : {}),
        note: data.note,
        requestedBy: new Types.ObjectId(userId),
    });

    await profile.save();
    return await payout.populate("partnerId", "fullName email");
}

/**
 * Updates the rider's editable profile fields.
 *
 * @param userId - The rider's user id.
 * @param data - Validated profile fields to update.
 * @returns The updated rider profile.
 */
export async function updateProfile(userId: string, data: any) {
    let profile: any = await DeliveryBoy.findOne({ userId }).populate("userId", "fullName email phone");
    const user = profile?.userId || await User.findById(userId).select("fullName email phone").lean();
    if (!profile) {
        profile = new DeliveryBoy({
            userId: toObjectId(userId),
            status: "PENDING",
            isVerified: false,
            isOnline: false,
        });
    }

    const beforeSnapshot = riderApprovalSnapshot({ ...(profile.toObject?.() || profile), userId: user });
    const setData: any = {};
    for (const key of ["vehicleType", "vehicleNumber", "licenseNumber", "address", "bankDetails", "supportedVerticals", "equipment"]) {
        if (data[key] !== undefined) setData[key] = data[key];
    }

    if (data.phone !== undefined) {
        await User.updateOne({ _id: userId }, { $set: { phone: data.phone } });
    }

    if (Object.keys(setData).length) {
        profile.set(setData);
    }

    const afterForApproval = {
        ...(profile.toObject?.() || profile),
        userId: {
            ...(user || {}),
            phone: data.phone !== undefined ? data.phone : user?.phone,
        },
    };
    const missingFields = riderProfileMissingFields(afterForApproval);
    const sensitiveChanged = riderApprovalSnapshotChanged(beforeSnapshot, riderApprovalSnapshot(afterForApproval));
    const wasApproved = profile.status === "APPROVED" && !!profile.isVerified;
    if (!wasApproved || sensitiveChanged || missingFields.length) {
        profile.status = "PENDING";
        profile.isVerified = false;
        profile.isOnline = false;
    }

    await profile.save();

    const updated = await DeliveryBoy.findOne({ userId }).populate("userId", "fullName email phone").lean();
    return serializeDeliveryProfile(updated);
}

/**
 * Updates the rider's online/availability state.
 *
 * @param userId - The rider's user id.
 * @param data - Validated availability payload.
 * @returns The updated rider profile.
 */
export async function updateAvailability(userId: string, data: any) {
    const currentProfile = await DeliveryBoy.findOne({ userId }).populate("userId", "fullName email phone");
    if (data.isOnline) {
        assertRiderCanAcceptOffers(currentProfile);
    }
    if (!currentProfile) throw new ApiError(404, "Delivery profile not found");

    const setData: any = { isOnline: data.isOnline };
    if (data.location) {
        setData.currentLocation = {
            type: "Point",
            coordinates: [data.location.longitude, data.location.latitude],
        };
    }

    const profile = await DeliveryBoy.findOneAndUpdate(
        { userId },
        { $set: setData },
        { returnDocument: "after" },
    ).populate("userId", "fullName email phone");

    if (!profile) throw new ApiError(404, "Delivery profile not found");
    if (data.isOnline && data.location) {
        matchingService.processMatchingPool().catch((error) => {
            console.error("[DeliveryService] Failed to refresh rider matching pool:", error);
        });
    }
    return profile;
}

/**
 * Lists the rider's assigned and active delivery orders, filtered by the query.
 *
 * @param userId - The rider's user id.
 * @param query - List filters (status, pagination).
 * @returns The rider's delivery orders.
 */
export async function listMyOrders(userId: string, query: any = {}) {
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
    const filter: any = { "delivery.riderId": new Types.ObjectId(userId) };

    const activeStatuses = ["READY_FOR_PICKUP", "RIDER_ASSIGNED", "RIDER_ARRIVING", "RIDER_REACHED_STORE", "PICKED_UP", "IN_TRANSIT", "NEAR_CUSTOMER"];
    if (query.status) {
        filter.status = query.status;
    } else {
        filter.status = { $in: activeStatuses };
    }

    const subVerticalCond = await buildSubOrderVerticalCondition(query.vertical);
    if (subVerticalCond) {
        filter.$and = [...(filter.$and || []), subVerticalCond];
    }

    const [dataDb, total] = await Promise.all([
        SubOrder.find(filter)
            .populate("parentOrderId storeId")
            .sort({ updatedAt: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean(),
        SubOrder.countDocuments(filter),
    ]);

    const data = dataDb.map(mapSubOrderToRiderFormat).filter(Boolean);

    return {
        data,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
    };
}

/**
 * Lists the open rider offers currently available to the rider.
 *
 * @param userId - The rider's user id.
 * @returns Serialized open offers.
 */
export async function listOffers(userId: string) {
    const riderObjectId = new Types.ObjectId(idString(userId));
    const profile = await DeliveryBoy.findOne({ userId: riderObjectId })
        .populate("userId", "fullName email phone")
        .lean();

    if (!riderCanAcceptOffers(profile) || !profile?.isOnline || !profile?.currentLocation?.coordinates?.length) {
        await RiderOffer.updateMany(
            { riderId: riderObjectId, status: "OPEN" },
            {
                $set: {
                    status: "CANCELLED",
                    respondedAt: new Date(),
                    metadata: {
                        reason: "rider_profile_not_eligible",
                        message: riderOfferBlockMessage(profile),
                    },
                },
            },
        );
        return [];
    }

    if (profile) {
        await matchingService.processMatchingPool().catch((error) => {
            console.error("[DeliveryService] Failed to refresh rider offers:", error);
        });
    }

    await RiderOffer.updateMany(
        { riderId: riderObjectId, status: "OPEN", expiresAt: { $lte: new Date() } },
        { $set: { status: "EXPIRED", respondedAt: new Date() } },
    );

    const capacity = await riderCapacitySnapshot(userId);
    if (!capacity.canAccept) {
        await RiderOffer.updateMany(
            { riderId: riderObjectId, status: "OPEN" },
            {
                $set: {
                    status: "CANCELLED",
                    respondedAt: new Date(),
                    metadata: {
                        reason: "rider_acceptance_capacity_reached",
                        acceptedCountInWindow: capacity.acceptedCount,
                        maxAcceptedOrders: capacity.maxAcceptedOrders,
                        acceptanceWindowHours: capacity.windowHours,
                    },
                },
            },
        );
        return [];
    }

    const blockedSubOrders = await RiderOffer.aggregate([
        {
            $match: {
                riderId: riderObjectId,
                status: "REJECTED",
            },
        },
        {
            $group: {
                _id: "$subOrderObjectId",
                rejectionCount: { $sum: 1 },
            },
        },
        {
            $match: {
                rejectionCount: { $gte: MAX_RIDER_REJECTIONS_PER_SUB_ORDER },
            },
        },
    ]);

    if (blockedSubOrders.length) {
        await RiderOffer.updateMany(
            {
                riderId: riderObjectId,
                subOrderObjectId: { $in: blockedSubOrders.map((item) => item._id) },
                status: "OPEN",
            },
            {
                $set: {
                    status: "CANCELLED",
                    respondedAt: new Date(),
                    metadata: {
                        reason: "max_rejections_reached",
                        maxRejections: MAX_RIDER_REJECTIONS_PER_SUB_ORDER,
                        suppressedForSubOrder: true,
                    },
                },
            },
        );
    }

    const offers = await RiderOffer.find({
        riderId: riderObjectId,
        status: "OPEN",
        expiresAt: { $gt: new Date() },
    })
        .populate({
            path: "subOrderObjectId",
            populate: [
                { path: "storeId" },
                { path: "parentOrderId", select: "orderId shippingAddress payableAmount" },
            ],
        })
        .sort({ expiresAt: 1 })
        .limit(50)
        .lean();

    return offers.map(serializeOffer);
}

/**
 * Accepts an open rider offer after verifying the rider is eligible to take work.
 *
 * @param userId - The rider's user id.
 * @param offerId - Id of the offer to accept.
 * @param requestInfo - Optional request metadata (IP, device) for auditing.
 * @returns The accepted-offer result.
 */
export async function acceptOffer(userId: string, offerId: string, requestInfo?: any) {
    const profile = await DeliveryBoy.findOne({ userId: new Types.ObjectId(idString(userId)) })
        .populate("userId", "fullName email phone")
        .lean();
    assertRiderCanAcceptOffers(profile);
    return await SubOrderService.riderAcceptOffer(idString(userId), offerId, requestInfo);
}

/**
 * Rejects an open rider offer, recording the reason for matching decisions.
 *
 * @param userId - The rider's user id.
 * @param offerId - Id of the offer to reject.
 * @param reason - Optional rejection reason.
 * @param requestInfo - Optional request metadata (IP, device) for auditing.
 * @returns The rejected-offer result.
 */
export async function rejectOffer(userId: string, offerId: string, reason?: string, requestInfo?: any) {
    return await SubOrderService.riderRejectOffer(idString(userId), offerId, reason, requestInfo);
}

/**
 * Returns a single delivery order (by ObjectId or order code) assigned to the rider.
 *
 * @param userId - The rider's user id.
 * @param id - Order ObjectId or order code.
 * @returns The rider-formatted delivery order.
 */
export async function getMyOrder(userId: string, id: string) {
    const subOrder = await SubOrder.findOne({
        $or: [
            ...(Types.ObjectId.isValid(id) ? [{ _id: new Types.ObjectId(id) }] : []),
            { subOrderId: id }
        ],
        "delivery.riderId": new Types.ObjectId(userId)
    }).populate("parentOrderId storeId").lean();

    if (!subOrder) throw new ApiError(404, "Sub-order not found for this delivery partner");
    return mapSubOrderToRiderFormat(subOrder);
}

/**
 * Advances a delivery through its status machine: validates the transition, enforces the delivery OTP on completion, credits rider earnings on delivery, and emits realtime updates.
 *
 * @param userId - The rider's user id.
 * @param id - Order ObjectId or order code.
 * @param data - Transition payload (`action`, optional `otp`, `note`, `location`).
 * @returns The updated, populated order.
 */
export async function updateOrderStatus(userId: string, id: string, data: any) {
    const riderUserId = idString(userId);
    const order = await findOrderForDeliveryUser(userId, id);
    const currentStatus = normalizeStatus(order);
    const targetStatus = data.action as DeliveryStatus;

    if (transitionMap[currentStatus] !== targetStatus) {
        throw new ApiError(400, `Cannot move delivery from ${currentStatus} to ${targetStatus}`);
    }

    const location = locationPayload(data.location);

    if (targetStatus === DeliveryStatus.DELIVERED) {
        const expectedOtp = order.delivery?.otp?.code;
        if (!expectedOtp || expectedOtp !== data.otp) {
            throw new ApiError(400, "Valid delivery OTP is required");
        }

        await orderService.adminUpdateOrderStatus(
            order._id.toString(),
            OrderStatus.DELIVERED,
            undefined,
            { allowUnverifiedDeliveryOtp: true },
        );
    }

    const setData: any = {
        "delivery.status": targetStatus,
        [timestampFieldByStatus[targetStatus] || "delivery.updatedAt"]: new Date(),
    };

    if (targetStatus === DeliveryStatus.DELIVERED) {
        setData["delivery.otp.verifiedAt"] = new Date();
    }

    if (location) {
        setData["delivery.currentLocation"] = location;
        await DeliveryBoy.updateOne(
            { userId: riderUserId },
            { $set: { currentLocation: { type: "Point", coordinates: [location.longitude, location.latitude] } } },
        );
    }

    const event = {
        status: targetStatus,
        action: targetStatus,
        note: data.note,
        actorId: toObjectId(userId),
        at: new Date(),
        location,
    };

    const updated = await populateOrder(Order.findByIdAndUpdate(
        order._id,
        {
            $set: {
                ...setData,
                ...(targetStatus === DeliveryStatus.PICKED_UP || targetStatus === DeliveryStatus.OUT_FOR_DELIVERY
                    ? { status: OrderStatus.SHIPPED }
                    : {}),
            },
            $push: { "delivery.events": event },
        },
        { returnDocument: "after" },
    ));

    if (!updated) throw new ApiError(404, "Order not found");

    if (targetStatus === DeliveryStatus.DELIVERED) {
        await creditDeliveryEarnings(updated);
    }

    emitDeliveryUpdate(updated, targetStatus, data.note);
    return updated;
}

/**
 * Updates the rider's live location for an active delivery and broadcasts it to the order room.
 *
 * @param userId - The rider's user id.
 * @param id - Order ObjectId or order code.
 * @param locationData - Latitude/longitude (and optional heading).
 * @returns The updated, populated order.
 */
export async function updateOrderLocation(userId: string, id: string, locationData: any) {
    const riderUserId = idString(userId);
    const order = await findOrderForDeliveryUser(userId, id);
    if (!ACTIVE_DELIVERY_STATUSES.includes(normalizeStatus(order))) {
        throw new ApiError(400, "Location can only be updated for active delivery orders");
    }

    const location = locationPayload(locationData);
    await DeliveryBoy.updateOne(
        { userId: riderUserId },
        { $set: { currentLocation: { type: "Point", coordinates: [location!.longitude, location!.latitude] } } },
    );

    const updated = await populateOrder(Order.findByIdAndUpdate(
        order._id,
        { $set: { "delivery.currentLocation": location } },
        { returnDocument: "after" },
    ));

    if (!updated) throw new ApiError(404, "Order not found");
    socketService.emitToOrderRoom(updated.orderId, SocketEvents.DELIVERY_LOCATION_UPDATED, {
        orderId: updated.orderId,
        latitude: location!.latitude,
        longitude: location!.longitude,
        heading: location!.heading || 0,
        timestamp: new Date().toISOString(),
    });
    return updated;
}

/**
 * Asserts the user is the assigned rider for the given order, throwing if not.
 *
 * @param userId - The rider's user id.
 * @param orderId - Order ObjectId or order code.
 * @returns `true` when the rider is assigned to the order.
 */
export async function assertAssignedDeliveryUser(userId: string, orderId: string) {
    await findOrderForDeliveryUser(userId, orderId);
    return true;
}

async function findOrderForDeliveryUser(userId: string, id: string) {
    const riderUserId = idString(userId);
    let order: any = null;
    if (Types.ObjectId.isValid(id)) {
        order = await populateOrder(Order.findById(id));
    }
    if (!order) {
        order = await populateOrder(Order.findOne({ orderId: id }));
    }
    if (!order) throw new ApiError(404, "Order not found");
    const assignedUserId = idString(order.delivery?.partnerUserId);
    if (assignedUserId === riderUserId) {
        return order;
    }

    const possibleProfileIds = [idString(order.delivery?.partnerProfileId), assignedUserId].filter(Boolean);
    if (possibleProfileIds.length) {
        const riderProfile = await DeliveryBoy.findOne({
            userId: riderUserId,
            _id: { $in: possibleProfileIds },
        }).lean();

        if (riderProfile) {
            await Order.updateOne(
                { _id: order._id },
                {
                    $set: {
                        "delivery.partnerUserId": toObjectId(riderUserId),
                        "delivery.partnerProfileId": riderProfile._id,
                    },
                },
            );
            order.delivery.partnerUserId = riderUserId;
            order.delivery.partnerProfileId = riderProfile._id;
            return order;
        }
    }

    throw new ApiError(403, "This order is not assigned to you");
}

async function creditDeliveryEarnings(order: any) {
    if (order.delivery?.payoutCreditedAt || !order.delivery?.partnerUserId) return;

    const config = await appConfigService.getConfig();
    const configPayout = config?.delivery?.riderPayoutAmount;
    const payoutAmount = Number(order.delivery?.payoutAmount || configPayout || order.shippingFee || 0);
    if (payoutAmount <= 0) return;

    await DeliveryBoy.updateOne(
        { userId: idString(order.delivery.partnerUserId) },
        {
            $inc: {
                "wallet.availableBalance": payoutAmount,
                "wallet.lifetimeEarnings": payoutAmount,
            },
        },
    );

    await Order.updateOne(
        { _id: order._id, "delivery.payoutCreditedAt": { $exists: false } },
        {
            $set: {
                "delivery.payoutAmount": payoutAmount,
                "delivery.payoutCreditedAt": new Date(),
            },
        },
    );
}

function emitDeliveryUpdate(order: any, status: DeliveryStatus, note?: string) {
    socketService.emitToUser(order.userId?._id?.toString() || order.userId?.toString(), SocketEvents.ORDER_STATUS_UPDATE, {
        orderId: order.orderId,
        status: order.status,
        deliveryStatus: status,
        message: note || `Delivery status updated to ${status}`,
    });

    socketService.emitToUser(order.delivery?.partnerUserId?._id?.toString() || order.delivery?.partnerUserId?.toString(), SocketEvents.ORDER_STATUS_UPDATE, {
        orderId: order.orderId,
        status: order.status,
        deliveryStatus: status,
    });

    socketService.emitToOrderRoom(order.orderId, SocketEvents.ORDER_STATUS_UPDATE, {
        orderId: order.orderId,
        status: order.status,
        deliveryStatus: status,
    });
}
