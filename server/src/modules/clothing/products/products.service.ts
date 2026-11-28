/**
 * Product Business Logic Service.
 *
 * Implements the core business rules for managing fashion catalog products.
 * Handles validation, slug generation, image uploading via ImageKit, stock mutation,
 * and category-matching guards. All persistence is delegated to ProductDAO.
 */

import * as ProductDAO from "./product.dao";
import { createProductSchema, updateProductSchema, type CreateProductBody, type UpdateProductBody } from "./product.validation";
import { ApiError } from "@/utils/ApiError";
import { ZodError } from "zod";
import { uploadToImageKit, deleteFromImageKit } from "@/utils/imagekit.util";
import { Category } from "@/modules/common/category/category.model";
import { RefundPolicy } from "@/modules/common/refundPolicy/refundPolicy.model";
import { RoleEnum } from "@/modules/common/rbac/rbac.types";
import { Seller } from "@/modules/common/seller/seller.model";
import { SizeChart } from "@/modules/clothing/sizeChart/sizeChart.model";
import { Store } from "@/modules/common/store/store.model";
import { buildStoreSetupStatus } from "@/modules/common/store/store.setup";
import { findServiceableStores, type ServiceabilityTarget } from "@/modules/common/store/serviceability.service";

/* ── Internal helpers ── */

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const normalize = (value?: string) => (value || "").toLowerCase().trim();

function slugify(value: string): string {
    return value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

function parseJsonValue(value: unknown) {
    if (typeof value !== "string") return value;
    try {
        return JSON.parse(value);
    } catch {
        return value;
    }
}

function parseExistingImages(value: unknown) {
    const parsed = parseJsonValue(value);
    if (!Array.isArray(parsed)) return [];
    return parsed
        .map((image: any) => ({
            url: typeof image?.url === "string" ? image.url : "",
            fileId: typeof image?.fileId === "string" ? image.fileId : "",
        }))
        .filter((image) => image.url && image.fileId);
}

function cleanPolicyRefs(refs: any = {}) {
    const next: Record<string, string> = {};
    ["returnPolicy", "refundPolicy", "shippingPolicy", "termsPolicy"].forEach((key) => {
        if (typeof refs?.[key] === "string" && refs[key].trim()) next[key] = refs[key].trim();
    });
    return Object.keys(next).length ? next : undefined;
}

function generateSlug(title: string): string {
    return title
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, "")
        .replace(/[\s_-]+/g, "-")
        .replace(/^-+|-+$/g, "") + "-" + Math.random().toString(36).substring(2, 7);
}

function roleName(role: any): string {
    return role?.name || role || "";
}

function isAdminRole(role: any): boolean {
    const name = roleName(role);
    return name === RoleEnum.ADMIN || name === RoleEnum.SUPER_ADMIN;
}

function isSellerRole(role: any): boolean {
    const name = roleName(role);
    return name === RoleEnum.SELLER || name === "seller";
}

function isApprovedForPublic(product: any): boolean {
    return product?.isActive && (!product.approvalStatus || product.approvalStatus === "APPROVED");
}

/**
 * Storefront navigates with the canonical slug (`slug || _id`), so
 * `GET /:id`, `GET /:id/similar` and review endpoints receive slugs.
 * Resolve either form to the product doc — ObjectId first, slug fallback —
 * instead of letting Mongoose throw a CastError (500).
 */
function isObjectIdLike(value: string): boolean {
    return /^[0-9a-fA-F]{24}$/.test(value);
}

async function resolveProduct(idOrSlug: string) {
    const raw = String(idOrSlug || "").trim();
    if (!raw) return null;
    if (isObjectIdLike(raw)) {
        const byId = await ProductDAO.findById(raw);
        if (byId) return byId;
    }
    return await ProductDAO.findBySlug(raw);
}

/**
 * Owner id of a product doc — findById/findBySlug populate `sellerId`, so
 * unwrap {_id} first (populated.toString() is "[object Object]" and would
 * wrongly deny sellers their own products).
 */
function ownerIdOf(product: any): string {
    const s = product?.sellerId;
    if (!s) return "";
    if (typeof s === "string") return s;
    if (typeof s === "object" && (s as any)._id) return (s as any)._id.toString();
    return s.toString();
}

function inferVertical(category?: string, subCategory?: string, vertical?: string): "CLOTHING" | "JEWELERY" | "FOOD" {
    if (vertical && ["CLOTHING", "JEWELERY", "FOOD"].includes(vertical)) return vertical as any;
    const text = `${category || ""} ${subCategory || ""}`.toLowerCase();
    if (/jewel|necklace|ring|earring|pendant|bangle/i.test(text)) return "JEWELERY";
    if (/food|grocery|beverage|snack|meal|restaurant|bakery|cafe/i.test(text)) return "FOOD";
    return "CLOTHING";
}

function assertImageCount(total: number) {
    if (total < 1) throw new ApiError(400, "At least one product image is required.");
    if (total > 5) throw new ApiError(400, "A product can have a maximum of 5 images.");
}

async function assertSizeChartAllowed(sizeChartId: string | undefined, _sellerId: string) {
    if (!sizeChartId) return;
    const chart = await SizeChart.findOne({
        _id: sizeChartId,
        isActive: true,
        $or: [
            { scope: "GLOBAL", approvalStatus: "APPROVED" },
            { scope: "GLOBAL", approvalStatus: { $exists: false } },
        ],
    }).lean();
    if (!chart) throw new ApiError(400, "Selected size chart is not available for this seller.");
}

async function assertRefundPolicyActive(refundPolicyId: string | undefined) {
    if (!refundPolicyId) return;
    const policy = await RefundPolicy.findOne({ _id: refundPolicyId, isActive: true }).lean();
    if (!policy) throw new ApiError(400, "Selected refund policy is not active.");
}

async function assertPolicyRefsActive(policyRefs?: Record<string, string>) {
    if (!policyRefs) return;
    const expectedTypes: Record<string, string> = {
        returnPolicy: "RETURN",
        refundPolicy: "REFUND",
        shippingPolicy: "SHIPPING",
        termsPolicy: "TERMS",
    };

    await Promise.all(Object.entries(policyRefs).map(async ([key, id]) => {
        const policy = await RefundPolicy.findOne({
            _id: id,
            isActive: true,
            $or: [
                { policyType: expectedTypes[key] },
                { policyType: { $exists: false } },
                { policyType: "" }
            ]
        }).lean();
        if (!policy) throw new ApiError(400, `Selected ${key} is not an active admin policy.`);
    }));
}

async function assertCategoryAssigned(category: string, subCategory?: string) {
    const categorySlug = slugify(category);
    const categoryDoc = await Category.findOne({
        isActive: true,
        $or: [
            { title: { $regex: new RegExp(`^${escapeRegex(category)}$`, "i") } },
            { slug: categorySlug },
        ],
    }).lean();

    if (!categoryDoc) {
        throw new ApiError(400, "Product category must be active and assigned by admin before product creation.");
    }

    if (subCategory) {
        const subCategorySlug = slugify(subCategory);
        const subCategoryDoc = await Category.findOne({
            isActive: true,
            parentId: categoryDoc._id.toString(),
            $or: [
                { title: { $regex: new RegExp(`^${escapeRegex(subCategory)}$`, "i") } },
                { slug: subCategorySlug },
            ],
        }).lean();

        if (!subCategoryDoc) {
            throw new ApiError(400, `Selected subcategory "${subCategory}" must be an active subcategory of "${categoryDoc.title}".`);
        }
    }

    return {
        categoryDoc,
        requestedValues: [category, subCategory, categoryDoc.title, categoryDoc.slug].filter(Boolean) as string[],
    };
}

async function assertSellerProductGate(userId: string, category: string, subCategory?: string) {
    const [seller, store] = await Promise.all([
        Seller.findOne({ userId }).lean(),
        Store.findOne({ sellerId: userId }).sort({ createdAt: -1 }).lean(),
    ]);

    if (!seller) throw new ApiError(404, "Seller profile not found");
    if (seller.status !== "APPROVED" || !seller.isVerified) {
        throw new ApiError(403, "Seller approval is required before creating products.");
    }

    if (!store) {
        throw new ApiError(400, "Store configuration is required before creating products.");
    }

    const setup = buildStoreSetupStatus(store);
    if (!setup.isComplete) {
        throw new ApiError(400, "Store configuration must be completed before creating products.", setup.missingFields as any);
    }

    if (!store.isActive) {
        throw new ApiError(400, "Store must be active before creating products.");
    }

    await assertCategoryAssigned(category, subCategory);

    return { seller, store };
}

/* ── Exported service functions ── */

/**
 * Create a product by checking seller gates, validating references, and uploading images.
 */
export async function createProduct(data: any, files: any[], requesterId: string, role: string) {
    try {
        const validatedData = createProductSchema.parse(data);
        const ownerId = isAdminRole(role) ? validatedData.sellerId : requesterId;

        if (!ownerId) {
            throw new ApiError(400, "Seller id is required when an admin creates a product.");
        }

        const { store } = await assertSellerProductGate(ownerId, validatedData.category, validatedData.subCategory);
        assertImageCount(files.length);
        const targetVertical = inferVertical(validatedData.category, validatedData.subCategory, validatedData.vertical);
        const policyRefs = cleanPolicyRefs(validatedData.policyRefs);
        await Promise.all([
            targetVertical === "CLOTHING"
                ? assertSizeChartAllowed(validatedData.sizeChartId, ownerId)
                : Promise.resolve(),
            assertRefundPolicyActive(validatedData.refundPolicy),
            assertPolicyRefsActive(policyRefs),
        ]);
        const slug = generateSlug(validatedData.title);
        const { sellerId: _ignoredSellerId, ...productPayload } = validatedData;
        if (productPayload.details) {
            delete productPayload.details.sku;
        }
        productPayload.policyRefs = policyRefs;
        if (policyRefs?.refundPolicy) {
            productPayload.refundPolicy = policyRefs.refundPolicy;
        }

        // Upload images to ImageKit
        const imageUploadPromises = files.map(file =>
            uploadToImageKit(file.buffer, file.originalname, "products")
        );
        const uploadResults = await Promise.all(imageUploadPromises);

        const images = uploadResults.map(res => ({
            url: res.url,
            fileId: res.fileId
        }));

        const vertical = targetVertical;

        const product = await ProductDAO.create({
            ...productPayload,
            vertical,
            slug,
            images,
            sellerId: ownerId,
            storeId: store._id,
            scope: isSellerRole(role) ? "SELLER" : "GLOBAL",
        });

        return product;
    } catch (error) {
        if (error instanceof ZodError) {
            throw new ApiError(400, "Validation Error", error.issues as any);
        }
        throw error;
    }
}

/**
 * Query products with pagination support.
 *
 * Page is floored at 1; limit is clamped to 1..50 (SEO/crawler abuse guard, plan §26 A5).
 * Returns additive `page/limit/totalPages` alongside legacy `data/total` (backwards compatible).
 *
 * A `categoryId` query param is resolved to the category title plus all active
 * child-category titles and forwarded as `categoryNames`, because products
 * store category/subCategory as plain strings — an id alone matches nothing.
 */
export async function getProducts(query: any = {}) {
    const page = Math.max(1, parseInt(query.page as string) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(query.limit as string) || 10));
    const skip = (page - 1) * limit;

    const resolved = await resolveCategoryNames(query);
    return await ProductDAO.findAll({ ...query, ...resolved }, { skip, limit, page });
}

/**
 * Expand a `categoryId` into matchable names (own title + active children titles).
 * Never throws — an unknown/invalid id simply contributes no names and the
 * remaining name filters still apply.
 */
async function resolveCategoryNames(query: any): Promise<{ categoryNames?: string[] }> {
    const rawId = typeof query.categoryId === "string" ? query.categoryId.trim() : "";
    if (!rawId || !/^[0-9a-fA-F]{24}$/.test(rawId)) return {};
    try {
        const doc = await Category.findOne({ _id: rawId, isActive: true }).lean();
        if (!doc) return {};
        const names = new Set<string>();
        if ((doc as any).title) names.add((doc as any).title);
        const children = await Category.find({ parentId: (doc as any)._id, isActive: true })
            .select("title")
            .lean();
        for (const child of children) {
            if ((child as any).title) names.add((child as any).title);
        }
        return names.size ? { categoryNames: [...names] } : {};
    } catch {
        return {};
    }
}

/**
 * Fetch top trending/selling products (limit clamped 1..50, plan §26 A5).
 */
export async function getTrendingProducts(query: any = {}) {
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 10));
    const category = typeof query.category === "string" ? query.category : undefined;
    const vertical = typeof query.vertical === "string" ? query.vertical : "CLOTHING";
    return await ProductDAO.getTopSellingProducts(limit, category, vertical);
}

/**
 * Hyperlocal, local-first product discovery: returns public products only from stores
 * that can deliver to the user's address (pincode and/or GPS), so shoppers never see
 * items that cannot be delivered to them.
 *
 * Serviceable stores come back nearest-first; each product is annotated with its
 * `storeDistanceKm`. Pass `sortBy=nearest` to order products by store proximity;
 * otherwise the standard product sort (trending/rating/newest/price) applies.
 *
 * @param query - Discovery query. Must carry a `pincode` or `lat`+`lng`.
 */
export async function getLocalProducts(query: any = {}) {
    const hasTarget = (query.pincode && String(query.pincode).trim())
        || (query.lat != null && query.lng != null);
    if (!hasTarget) {
        throw new ApiError(400, "Provide a pincode or GPS coordinates (lat & lng) to load local products");
    }

    const target: ServiceabilityTarget = {
        pincode: query.pincode ?? null,
        latitude: query.lat != null ? Number(query.lat) : null,
        longitude: query.lng != null ? Number(query.lng) : null,
    };

    const matches = await findServiceableStores(target);
    if (matches.length === 0) {
        return { serviceable: false, storeCount: 0, total: 0, products: [] };
    }

    const distanceByStoreId = new Map<string, number | null>();
    const storeIds: string[] = [];
    for (const match of matches) {
        const id = (match.store as any)._id?.toString();
        if (!id) continue;
        storeIds.push(id);
        distanceByStoreId.set(id, match.distanceKm);
    }

    const { data, total } = await getProducts({
        ...query,
        isActive: true,
        publicOnly: true,
        storeIds,
    });

    let products = (data as any[]).map((doc) => {
        const obj = typeof doc?.toObject === "function" ? doc.toObject() : doc;
        const storeId = obj.storeId?.toString();
        return { ...obj, storeDistanceKm: storeId ? distanceByStoreId.get(storeId) ?? null : null };
    });

    if (query.sortBy === "nearest") {
        products = products.sort(
            (a, b) => (a.storeDistanceKm ?? Number.POSITIVE_INFINITY) - (b.storeDistanceKm ?? Number.POSITIVE_INFINITY),
        );
    }

    return { serviceable: true, storeCount: storeIds.length, total, products };
}

/**
 * Retrieve products created by a specific seller.
 */
export async function getSellerProducts(sellerId: string, query: any = {}) {
    return await ProductDAO.findBySellerId(sellerId, query);
}

/**
 * Fetch a specific product by its slug (only if active/approved).
 */
export async function getProductBySlug(slug: string) {
    const product = await ProductDAO.findBySlug(slug);
    if (!product) throw new ApiError(404, "Product not found");
    if (!isApprovedForPublic(product)) throw new ApiError(404, "Product not found");
    return product;
}

/**
 * Fetch a specific product by its ID or slug (only if active/approved).
 * The storefront navigates with the canonical slug, so both forms resolve.
 */
export async function getProductById(idOrSlug: string) {
    const product = await resolveProduct(idOrSlug);
    if (!product) throw new ApiError(404, "Product not found");
    if (!isApprovedForPublic(product)) throw new ApiError(404, "Product not found");
    return product;
}

/**
 * Validate, process image additions/removals, and update a product.
 */
export async function updateProduct(id: string, data: any, sellerId: string, role: string, files: any[] = []) {
    try {
        const product = await ProductDAO.findById(id);
        if (!product) throw new ApiError(404, "Product not found");

        if (isSellerRole(role) && ownerIdOf(product) !== sellerId.toString()) {
            throw new ApiError(403, "You do not have permission to edit this product");
        }

        const validatedData = updateProductSchema.parse(data);
        if (isSellerRole(role) || validatedData.category || validatedData.subCategory) {
            await assertSellerProductGate(
                ownerIdOf(product),
                validatedData.category || product.category || "",
                validatedData.subCategory || product.subCategory || undefined,
            );
        }
        const targetVertical = inferVertical(
            (validatedData.category || product.category) as string,
            ((validatedData.subCategory || product.subCategory) ?? undefined) as string | undefined,
            ((validatedData.vertical || product.vertical) ?? undefined) as string | undefined,
        );
        const policyRefs = cleanPolicyRefs(validatedData.policyRefs);
        await Promise.all([
            targetVertical === "CLOTHING"
                ? assertSizeChartAllowed(validatedData.sizeChartId, ownerIdOf(product))
                : Promise.resolve(),
            assertRefundPolicyActive(validatedData.refundPolicy),
            assertPolicyRefsActive(policyRefs),
        ]);
        let updatePayload: any = { ...validatedData };
        delete updatePayload.sellerId;
        if (updatePayload.details) {
            delete updatePayload.details.sku;
        }
        if (Object.prototype.hasOwnProperty.call(validatedData, "policyRefs")) {
            updatePayload.policyRefs = policyRefs || {};
            if (policyRefs?.refundPolicy) {
                updatePayload.refundPolicy = policyRefs.refundPolicy;
            }
        }

        if (validatedData.title) {
            updatePayload.slug = generateSlug(validatedData.title);
        }

        if (validatedData.category || validatedData.subCategory || validatedData.vertical) {
            updatePayload.vertical = inferVertical(
                (validatedData.category || product.category) as string,
                ((validatedData.subCategory || product.subCategory) ?? undefined) as string | undefined,
                ((validatedData.vertical || product.vertical) ?? undefined) as string | undefined,
            );
        }

        const hasExistingImagesPayload = Object.prototype.hasOwnProperty.call(data, "existingImages");
        const retainedImages = hasExistingImagesPayload
            ? parseExistingImages(data.existingImages)
            : (product.images || []);
        assertImageCount(retainedImages.length + (files?.length || 0));

        if (files && files.length > 0) {
            const imageUploadPromises = files.map(file =>
                uploadToImageKit(file.buffer, file.originalname, "products")
            );
            const uploadResults = await Promise.all(imageUploadPromises);

            const newImages = uploadResults.map(res => ({
                url: res.url,
                fileId: res.fileId
            }));

            updatePayload.images = [...retainedImages, ...newImages];
        } else if (hasExistingImagesPayload) {
            updatePayload.images = retainedImages;
        }

        if (hasExistingImagesPayload) {
            const retainedFileIds = new Set(retainedImages.map((image) => image.fileId));
            await Promise.all(
                (product.images || [])
                    .filter((image: any) => image.fileId && !retainedFileIds.has(image.fileId))
                    .map((image: any) => deleteFromImageKit(image.fileId).catch(() => undefined)),
            );
        }

        const updatedProduct = await ProductDAO.updateById(id, updatePayload);
        if (!updatedProduct) throw new ApiError(404, "Product update failed");

        return updatedProduct;
    } catch (error) {
        if (error instanceof ZodError) {
            throw new ApiError(400, "Validation Error", error.issues as any);
        }
        throw error;
    }
}

/**
 * Soft delete a product after ensuring permission.
 */
export async function deleteProduct(id: string, sellerId: string, role: string) {
    const product = await ProductDAO.findById(id);
    if (!product) throw new ApiError(404, "Product not found");

    if (isSellerRole(role) && ownerIdOf(product) !== sellerId.toString()) {
        throw new ApiError(403, "You do not have permission to delete this product");
    }

    const result = await ProductDAO.softDeleteById(id);
    if (!result) throw new ApiError(500, "Failed to delete product");

    return { success: true };
}

/**
 * Find similar products using source product specs.
 * Accepts a product id or slug (storefront navigates with the slug).
 */
export async function getSimilarProducts(idOrSlug: string, limit = 10) {
    const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));
    const product = await resolveProduct(idOrSlug);
    if (!product) throw new ApiError(404, "Product not found");

    const productId = (product as any)._id?.toString() || idOrSlug;
    const similar = await ProductDAO.findSimilar(
        productId,
        {
            category: product.category || undefined,
            tags: product.tags,
            brand: product.brand || undefined,
            vertical: (product as any).vertical || undefined,
        },
        safeLimit
    );

    return similar;
}
