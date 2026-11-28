export interface IVariant {
    size: string;
    color: string;
    price?: number;
    stock: number;
    sku: string;
}

export interface IProduct {
    title: string;
    slug: string;
    description?: string;
    shortDescription?: string;

    brand?: string;

    category: string;
    subCategory?: string;
    gender?: string;

    price: number;
    originalPrice?: number;
    discountPercentage?: number;

    currency: string;
 
     isGstApplicable: boolean;
     gstPercentage: number;
 
     images: { url: string; fileId: string }[];

    sellerId: string; // reference to user

    variants: IVariant[];
    totalStock: number;

    ratings: {
        average: number;
        count: number;
    };

    sizeChartId?: string; // reference to size chart

    details?: {
        fit?: string;
        pattern?: string;
        material?: string;
        collar?: string;
        sleeve?: string;
        washCare?: string;
        sku?: string;
    };

    tags?: string[];
    foodDetails?: {
        dietaryType?: "VEG" | "NON_VEG" | "EGG" | "VEGAN";
        spiceLevel?: "NONE" | "MILD" | "MEDIUM" | "SPICY";
        prepTimeMinutes?: number;
        servingSize?: string;
        calories?: number;
        allergens?: string[];
        isPerishable?: boolean;
        shelfLifeHours?: number;
        fssaiLicenseNo?: string;
    };

    seo?: {
        metaTitle?: string;
        metaDescription?: string;
        keywords?: string[];
    };

    isFeatured?: boolean;
    isTrending?: boolean;
    isNewArrival?: boolean;

    deliveryInfo?: {
        isExpressAvailable: boolean;
        isCodAvailable: boolean;
        estimatedDays: number;
        returnPolicy?: string;
    };

    compliance?: {
        manufacturerDetail?: string;
        packerDetail?: string;
        countryOfOrigin: string;
    };

    logistics?: {
        pickupLocation?: string;
        warehouseName?: string;
        latitude?: number;
        longitude?: number;
    };

    policyRefs?: {
        returnPolicy?: string;
        refundPolicy?: string;
        shippingPolicy?: string;
        termsPolicy?: string;
    };

    isActive: boolean;
    isDeleted: boolean;
 
     refundPolicy?: string;
 
     createdAt: Date;
    updatedAt: Date;
}
