import { Order } from "./order.model";
import type { IOrder, OrderStatus } from "./order.type";

const orderPopulate = [
    { path: "userId", select: "fullName email phone" },
    { path: "delivery.partnerUserId", select: "fullName email phone" },
    { path: "items.productId", select: "title images thumbnail mainImage vertical module jeweleryDetails foodDetails slug" },
];

export class OrderDAO {
    async create(data: Partial<IOrder>) {
        return await Order.create(data);
    }

    async findById(id: string) {
        return await Order.findById(id).populate(orderPopulate);
    }

    async findByRazorpayOrderId(razorpayOrderId: string) {
        return await Order.findOne({ "paymentInfo.razorpayOrderId": razorpayOrderId });
    }

    async findByOrderId(orderId: string) {
        return await Order.findOne({ orderId }).populate(orderPopulate);
    }

    async updateStatus(id: string, status: OrderStatus, paymentId?: string, signature?: string) {
        const updateData: any = { status };
        if (paymentId) updateData["paymentInfo.razorpayPaymentId"] = paymentId;
        if (signature) updateData["paymentInfo.razorpaySignature"] = signature;

        return await Order.findByIdAndUpdate(id, updateData, { returnDocument: 'after' }).populate(orderPopulate);
    }

    async findByUserId(userId: string, query: any = {}) {
        const rawVertical = query.vertical || query.module;
        const filter: any = { userId };

        const orders = await Order.find(filter)
            .populate(orderPopulate)
            .sort({ createdAt: -1 });

        if (!rawVertical || !Array.isArray(orders)) {
            return orders;
        }

        const normalized = String(rawVertical).toUpperCase().trim();
        const target =
            normalized === "JEWELRY"
                ? "JEWELERY"
                : normalized === "FOOD"
                  ? "FOOD"
                  : normalized === "CLOTHING"
                    ? "CLOTHING"
                    : normalized;

        return orders.filter((order: any) => {
            const items = order.items || [];
            const hasJeweleryItem = items.some((it: any) => {
                const prod = it.productId;
                const jd = prod?.jeweleryDetails || it?.jeweleryDetails;
                const hasJdFields = Boolean(
                    jd && (jd.metalType || jd.purity || jd.gemstone || jd.weightGrams || jd.stoneWeightCt || jd.certNo)
                );
                return (
                    it.vertical === "JEWELERY" ||
                    prod?.vertical === "JEWELERY" ||
                    hasJdFields
                );
            });
            const hasFoodItem = items.some((it: any) => {
                const prod = it.productId;
                const fd = prod?.foodDetails || it?.foodDetails;
                const hasFdFields = Boolean(
                    fd && (fd.dietaryType || fd.spiceLevel || fd.prepTimeMinutes != null || fd.servingSize)
                );
                return (
                    it.vertical === "FOOD" ||
                    prod?.vertical === "FOOD" ||
                    hasFdFields
                );
            });

            if (target === "JEWELERY") {
                return order.vertical === "JEWELERY" || hasJeweleryItem;
            }
            if (target === "FOOD") {
                return order.vertical === "FOOD" || hasFoodItem;
            }
            if (target === "CLOTHING") {
                const isExplicitClothing = order.vertical === "CLOTHING";
                if (hasJeweleryItem || hasFoodItem || order.vertical === "JEWELERY" || order.vertical === "FOOD") {
                    return isExplicitClothing && items.some((it: any) => (it.vertical || it.productId?.vertical || "CLOTHING") === "CLOTHING");
                }
                return true;
            }
            return order.vertical === target;
        });
    }

    async findAll(query: any = {}) {
        const hasQuery = Object.keys(query || {}).length > 0;
        const page = Math.max(Number(query.page) || 1, 1);
        const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
        const skip = (page - 1) * limit;
        const filter: any = {};
        const andFilters: any[] = [];

        if (query.status && query.status !== "ALL") {
            filter.status = query.status;
        }

        if (query.deliveryStatus && query.deliveryStatus !== "ALL") {
            if (query.deliveryStatus === "UNASSIGNED") {
                andFilters.push({ $or: [
                    { "delivery.status": { $exists: false } },
                    { "delivery.status": "UNASSIGNED" },
                ] });
            } else {
                filter["delivery.status"] = query.deliveryStatus;
            }
        }

        if (query.deliveryPartnerId) {
            filter["delivery.partnerUserId"] = query.deliveryPartnerId;
        }

        if (query.search) {
            const searchRegex = new RegExp(String(query.search).trim(), "i");
            andFilters.push({ $or: [
                { orderId: searchRegex },
                { "shippingAddress.fullName": searchRegex },
                { "shippingAddress.phone": searchRegex },
                { couponCode: searchRegex },
            ] });
        }

        if (query.dateFrom || query.dateTo) {
            filter.createdAt = {};
            if (query.dateFrom) filter.createdAt.$gte = new Date(String(query.dateFrom));
            if (query.dateTo) filter.createdAt.$lte = new Date(String(query.dateTo));
        }

        const sortField = ["createdAt", "payableAmount", "status", "orderId"].includes(query.sortBy)
            ? query.sortBy
            : "createdAt";
        const sortOrder = query.sortOrder === "asc" ? 1 : -1;

        if (andFilters.length) filter.$and = andFilters;

        if (!hasQuery) {
            return await Order.find(filter)
                .populate(orderPopulate)
                .sort({ createdAt: -1 });
        }

        const [data, total] = await Promise.all([
            Order.find(filter)
                .populate(orderPopulate)
                .sort({ [sortField]: sortOrder })
                .skip(skip)
                .limit(limit),
            Order.countDocuments(filter),
        ]);

        return {
            data,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
        };

    }
    async update(id: string, data: Partial<IOrder>) {
        return await Order.findByIdAndUpdate(id, { $set: data }, { returnDocument: 'after' }).populate(orderPopulate);
    }
}

export const orderDAO = new OrderDAO();
