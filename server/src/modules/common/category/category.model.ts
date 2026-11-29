import mongoose, { Schema } from "mongoose";
import type { ICategory } from "./category.type";

const categorySchema = new Schema<ICategory>(
    {
        title: {
            type: String,
            required: [true, "Category title is required"],
            trim: true,
            unique: true,
        },
        slug: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
        },
        image: {
            type: String,
            required: [true, "Category image is required"],
        },
        imagePublicId: {
            type: String,
            required: [true, "Image public ID is required"],
        },
        banner: {
            type: String,
        },
        bannerPublicId: {
            type: String,
        },
        description: {
            type: String,
        },
        parentId: {
            type: Schema.Types.ObjectId,
            ref: "Category",
            index: true,
        },
        priority: {
            type: Number,
            default: 0,
        },
        sortOrder: {
            type: Number,
            default: 0,
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        isFeatured: {
            type: Boolean,
            default: false,
        },
        isVisibleOnHome: {
            type: Boolean,
            default: true,
            index: true,
        },
        homePosition: {
            type: Number,
            default: 0,
            index: true,
        },
        vertical: {
            type: String,
            enum: ["CLOTHING", "JEWELERY", "FOOD", "GLOBAL"],
            default: "CLOTHING",
            index: true,
        },
        redirectType: {
            type: String,
            enum: ["none", "category", "product", "collection", "external"],
            default: "none",
        },
        redirectId: {
            type: String,
        },
        externalUrl: {
            type: String,
        },
        seo: {
            metaTitle: String,
            metaDescription: String,
            keywords: [String],
        },
    },
    { timestamps: true }
);

export const Category = mongoose.model<ICategory>("Category", categorySchema);
