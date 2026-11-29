import { Document } from "mongoose";

export interface ICategory extends Document {
    title: string;
    slug: string;
    image: string;
    imagePublicId: string;
    banner?: string;
    bannerPublicId?: string;
    description?: string;
    parentId?: string;
    priority: number;
    sortOrder?: number;
    isActive: boolean;
    isFeatured: boolean;
    isVisibleOnHome?: boolean;
    homePosition?: number;
    vertical?: "CLOTHING" | "JEWELERY" | "FOOD" | "GLOBAL";
    redirectType?: "none" | "category" | "product" | "collection" | "external";
    redirectId?: string;
    externalUrl?: string;
    seo?: {
        metaTitle?: string;
        metaDescription?: string;
        keywords?: string[];
    };
    createdAt: Date;
    updatedAt: Date;
}
