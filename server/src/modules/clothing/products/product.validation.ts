import { z } from "zod";

export const createProductObjectSchema = z.object({
    sellerId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid seller id").optional(),
    title: z.string().trim().min(1, "Title is required"),
    description: z.string().optional(),
    shortDescription: z.string().optional(),
    brand: z.string().optional(),
    category: z.string().trim().min(1, "Category is required"),
    subCategory: z.string().trim().optional(),
    gender: z.string().trim().optional(),
    price: z.coerce.number().min(0, "Price must be positive"),
    originalPrice: z.coerce.number().min(0, "Original Price must be positive"),
    discountPercentage: z.coerce.number().optional(),
    currency: z.string().default("INR"),
 
     isGstApplicable: z.preprocess((val) => val === "true" || val === true, z.boolean()).default(false),
     gstPercentage: z.coerce.number().default(0),
     
     vertical: z.enum(["CLOTHING", "JEWELERY", "FOOD"]).optional().default("CLOTHING"),
     
     // Support for both JSON string (multipart) and object
    variants: z.preprocess(
        (val) => typeof val === "string" ? JSON.parse(val) : val,
        z.array(z.object({
            size: z.string().optional(),
            color: z.string().optional(),
            price: z.coerce.number().min(0, "Variant price must be positive").optional(),
            stock: z.coerce.number().int().min(0, "Stock cannot be negative"),
            sku: z.string().optional()
        })).min(1, "At least one variant is required")
    ),

    sizeChartId: z.string().optional(),

    details: z.preprocess(
        (val) => typeof val === "string" ? JSON.parse(val) : val,
        z.object({
             fit: z.string().optional(),
             pattern: z.string().optional(),
             material: z.string().optional(),
             collar: z.string().optional(),
             sleeve: z.string().optional(),
             washCare: z.string().optional(),
             sku: z.string().optional(),
         })
     ).optional(),

    jeweleryDetails: z.preprocess(
        (val) => typeof val === "string" ? JSON.parse(val) : val,
        z.object({
            metalType: z.string().trim().optional(),
            purity: z.enum(["24K", "22K", "18K", "14K", "925 Silver", "Platinum", "Other"]).optional(),
            hallmark: z.preprocess((val) => val === "true" || val === true, z.boolean()).optional(),
            bisMark: z.string().trim().optional(),
            gemstone: z.string().trim().optional(),
            stoneWeightCt: z.coerce.number().min(0).optional(),
            weightGrams: z.coerce.number().min(0).optional(),
            makingCharge: z.coerce.number().min(0).optional(),
            wastagePct: z.coerce.number().min(0).max(100).optional(),
            certNo: z.string().trim().optional(),
            certUrl: z.string().url("Invalid certificate URL").optional().or(z.literal("")),
        })
    ).optional(),

    foodDetails: z.preprocess(
        (val) => typeof val === "string" ? JSON.parse(val) : val,
        z.object({
            dietaryType: z.enum(["VEG", "NON_VEG", "EGG", "VEGAN"]).optional(),
            spiceLevel: z.enum(["NONE", "MILD", "MEDIUM", "SPICY"]).optional(),
            prepTimeMinutes: z.coerce.number().min(0).optional(),
            servingSize: z.string().trim().optional(),
            calories: z.coerce.number().min(0).optional(),
            allergens: z.array(z.string()).optional(),
            isPerishable: z.preprocess((val) => val === "true" || val === true, z.boolean()).optional(),
            shelfLifeHours: z.coerce.number().min(0).optional(),
            fssaiLicenseNo: z.string().trim().optional(),
        })
    ).optional(),
 
     tags: z.preprocess(
         (val) => typeof val === "string" ? JSON.parse(val) : val,
         z.array(z.string())
     ).optional(),

     seo: z.preprocess(
         (val) => typeof val === "string" ? JSON.parse(val) : val,
         z.object({
             metaTitle: z.string().optional(),
             metaDescription: z.string().optional(),
             keywords: z.array(z.string()).optional(),
         })
     ).optional(),
 
     isFeatured: z.preprocess((val) => val === "true" || val === true, z.boolean()).default(false),
     isTrending: z.preprocess((val) => val === "true" || val === true, z.boolean()).default(false),
     isNewArrival: z.preprocess((val) => val === "true" || val === true, z.boolean()).default(false),
 
     deliveryInfo: z.preprocess(
         (val) => typeof val === "string" ? JSON.parse(val) : val,
         z.object({
             isExpressAvailable: z.preprocess((val) => val === "true" || val === true, z.boolean()).default(false),
             isCodAvailable: z.preprocess((val) => val === "true" || val === true, z.boolean()).default(true),
             estimatedDays: z.coerce.number().default(3),
             returnPolicy: z.string().optional().default("7 days easy return"),
         })
     ).optional(),
 
     compliance: z.preprocess(
         (val) => typeof val === "string" ? JSON.parse(val) : val,
         z.object({
             manufacturerDetail: z.string().optional(),
             packerDetail: z.string().optional(),
             countryOfOrigin: z.string().default("India"),
         })
     ).optional(),
 
     logistics: z.preprocess(
         (val) => typeof val === "string" ? JSON.parse(val) : val,
         z.object({
             pickupLocation: z.string().optional(),
             warehouseName: z.string().optional(),
             latitude: z.coerce.number().optional(),
             longitude: z.coerce.number().optional(),
         })
     ).optional(),

     policyRefs: z.preprocess(
         (val) => typeof val === "string" ? JSON.parse(val) : val,
         z.object({
             returnPolicy: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid policy ID").optional().nullable(),
             refundPolicy: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid policy ID").optional().nullable(),
             shippingPolicy: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid policy ID").optional().nullable(),
             termsPolicy: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid policy ID").optional().nullable(),
         })
     ).optional(),
 
     isActive: z.preprocess((val) => val === "true" || val === true, z.boolean()).default(true),
 
     refundPolicy: z.string().optional(),
});

export const createProductSchema = createProductObjectSchema.superRefine((val, ctx) => {
    if (val.vertical === "JEWELERY") {
        const jd: any = val.jeweleryDetails;
        if (!jd || typeof jd !== "object") {
            ctx.addIssue({ code: "custom", path: ["jeweleryDetails"], message: "jeweleryDetails is required for JEWELERY products" });
            return;
        }
        if (!jd.metalType) ctx.addIssue({ code: "custom", path: ["jeweleryDetails", "metalType"], message: "metalType is required for JEWELERY products" });
        if (!jd.purity) ctx.addIssue({ code: "custom", path: ["jeweleryDetails", "purity"], message: "purity is required for JEWELERY products" });
        if (jd.weightGrams == null) ctx.addIssue({ code: "custom", path: ["jeweleryDetails", "weightGrams"], message: "weightGrams is required for JEWELERY products" });
    }
    if (val.vertical === "FOOD") {
        const fd: any = val.foodDetails;
        if (!fd || typeof fd !== "object" || !fd.dietaryType) {
            ctx.addIssue({ code: "custom", path: ["foodDetails", "dietaryType"], message: "dietaryType is required for FOOD products" });
        }
    }
});

export const updateProductSchema = createProductObjectSchema.partial();

export type CreateProductBody = z.infer<typeof createProductSchema>;
export type UpdateProductBody = z.infer<typeof updateProductSchema>;
