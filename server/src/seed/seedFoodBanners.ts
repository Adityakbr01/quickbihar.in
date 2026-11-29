/**
 * Food home_top banner seed — idempotent.
 *
 * Uploads 4 curated food banner images (generated with Gemini image generation)
 * to ImageKit under `banners/food` and upserts 4 distinct FOOD `home_top`
 * banners into MongoDB linked to real FOOD categories.
 *
 * Usage:
 *   bun run src/seed/seedFoodBanners.ts
 *   bun run src/seed/seedFoodBanners.ts --reupload
 */

import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import { ENV } from "@/config/env.config";
import { Banner } from "@/modules/common/banner/banner.model";
import { Category } from "@/modules/common/category/category.model";
import { deleteFromImageKit, uploadToImageKit } from "@/utils/imagekit.util";

interface FoodBannerSeedSpec {
  fileName: string;
  title: string;
  subtitle: string;
  categorySlug: string;
  priority: number;
}

const FOOD_BANNER_SPECS: FoodBannerSeedSpec[] = [
  {
    fileName: "biryani-banner.jpg",
    title: "Royal Dum Biryani",
    subtitle: "Saffron handi biryani, raita & salan — delivered hot",
    categorySlug: "biryani",
    priority: 40,
  },
  {
    fileName: "pizza-burger-banner.jpg",
    title: "Wood-Fired Pizzas & Burgers",
    subtitle: "Cheesy paneer tikka crust, crispy burgers & loaded fries",
    categorySlug: "pizzas",
    priority: 30,
  },
  {
    fileName: "momos-chinese-banner.jpg",
    title: "Hot Momos & Desi Chinese",
    subtitle: "Steamed & tandoori momos with fiery Schezwan noodles",
    categorySlug: "momos",
    priority: 20,
  },
  {
    fileName: "thali-desserts-banner.jpg",
    title: "North Indian Thalis & Mithai",
    subtitle: "Paneer butter masala, garlic naan & warm gulab jamun",
    categorySlug: "north-indian",
    priority: 10,
  },
];

const ASSETS_DIR = path.resolve(import.meta.dir, "assets", "food-banners");

async function main() {
  const forceReupload = process.argv.includes("--reupload");

  await mongoose.connect(ENV.MONGODB_URI);
  console.log("✅ Connected to MongoDB");

  const categories = await Category.find({ vertical: "FOOD" })
    .select("_id slug title")
    .lean();
  const categoryBySlug = new Map(
    categories.map((c) => [String(c.slug).toLowerCase(), c]),
  );

  for (const spec of FOOD_BANNER_SPECS) {
    const existing = await Banner.findOne({
      vertical: "FOOD",
      placement: "home_top",
      title: spec.title,
    });

    let image = existing?.image || "";
    let imagePublicId = existing?.imagePublicId || "";

    if (!image || !imagePublicId || forceReupload) {
      const filePath = path.join(ASSETS_DIR, spec.fileName);
      if (!fs.existsSync(filePath)) {
        throw new Error(`Missing banner image asset: ${filePath}`);
      }
      if (existing?.imagePublicId) {
        await deleteFromImageKit(existing.imagePublicId).catch(() => {});
      }
      const buffer = fs.readFileSync(filePath);
      const uploaded = await uploadToImageKit(
        buffer,
        spec.fileName,
        "banners/food",
      );
      image = uploaded.url;
      imagePublicId = uploaded.fileId;
      console.log(`📤 Uploaded ${spec.fileName} -> ${image}`);
    } else {
      console.log(`♻️ Reusing existing ImageKit asset for "${spec.title}"`);
    }

    const category = categoryBySlug.get(spec.categorySlug);
    const redirectType = category ? "category" : "collection";

    const doc = await Banner.findOneAndUpdate(
      {
        vertical: "FOOD",
        placement: "home_top",
        title: spec.title,
      },
      {
        $set: {
          title: spec.title,
          subtitle: spec.subtitle,
          image,
          imagePublicId,
          redirectType,
          ...(category ? { redirectId: category._id } : {}),
          placement: "home_top",
          vertical: "FOOD",
          priority: spec.priority,
          isActive: true,
          isAds: false,
          scope: "GLOBAL",
          approvalStatus: "APPROVED",
        },
      },
      { upsert: true, returnDocument: "after" },
    );

    console.log(
      `✔ Banner [${doc.priority}] "${doc.title}" -> ${category ? `${category.title} (${category._id})` : "collection"}`,
    );
  }

  const totalFoodTop = await Banner.countDocuments({
    vertical: "FOOD",
    placement: "home_top",
    isActive: true,
  });
  console.log(`\n🎉 Done! Active FOOD home_top banners: ${totalFoodTop}`);

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("❌ Food banner seed failed:", err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
