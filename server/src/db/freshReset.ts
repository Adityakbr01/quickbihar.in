/**
 * Full Fresh Database & Redis Reset Script.
 *
 * 1. Backs up all non-empty MongoDB collections to `server/backups/fresh-reset-<timestamp>/`.
 * 2. Empties every non-system MongoDB collection so no legacy catalog, order, or user data remains.
 * 3. Flushes Redis (`FLUSHDB`) so stale caches, sessions, and queues are cleared.
 * 4. Seeds ONLY:
 *    - RBAC Roles, Permissions, and Role-Permission links
 *    - Default AppConfig (including verticalSettings for CLOTHING, JEWELERY, FOOD)
 *    - 4 Baseline Policy templates (RETURN, REFUND, SHIPPING, TERMS)
 *    - 1 Admin user (`admin@quickbihar.in`)
 *    - 3 Approved Empty Seller accounts + Empty Store setups:
 *        - Food Seller (`food.seller@quickbihar.in`)
 *        - Clothing Seller (`clothing.seller@quickbihar.in`)
 *        - Jewelry Seller (`jewelery.seller@quickbihar.in`)
 *    - ZERO products, categories, banners, malls, size charts, coupons, orders, or riders.
 *
 * Run with: bun run reset:fresh
 */
import mongoose from "mongoose";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Redis } from "ioredis";
import { ENV } from "@/config/env.config";
import { User } from "@/modules/common/user/user.model";
import { Role, Permission, RolePermission } from "@/modules/common/rbac/rbac.model";
import { ROLES, PERMISSIONS } from "@/modules/common/rbac/rbac.constants";
import { ROLE_PERMISSION_MAP } from "@/modules/common/rbac/ROLE_PERMISSION_MAP";
import { AppConfig } from "@/modules/common/appConfig/appConfig.model";
import { RefundPolicy } from "@/modules/common/refundPolicy/refundPolicy.model";
import { Seller } from "@/modules/common/seller/seller.model";
import { Store } from "@/modules/common/store/store.model";
import { buildStoreSetupStatus } from "@/modules/common/store/store.setup";

async function runFreshReset() {
  const uri: string = (ENV as any).MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is missing in server environment");
  }

  console.log("=================================================");
  console.log("🧹 STARTING FULL FRESH DATABASE & REDIS RESET");
  console.log("=================================================");

  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  if (!db) throw new Error("Database connection not established");
  console.log(`✅ Connected to MongoDB [${db.databaseName}]`);

  // 1. BACKUP & WIPE ALL NON-SYSTEM COLLECTIONS
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupDir = join(process.cwd(), "backups", `fresh-reset-${stamp}`);
  mkdirSync(backupDir, { recursive: true });

  const cols = await db.listCollections().toArray();
  let wipedCount = 0;
  for (const c of cols) {
    if (c.name.startsWith("system.")) continue;
    const docs = await db.collection(c.name).find({}).toArray();
    if (docs.length > 0) {
      writeFileSync(join(backupDir, `${c.name}.json`), JSON.stringify(docs, null, 1));
    }
    const res = await db.collection(c.name).deleteMany({});
    wipedCount += res.deletedCount || 0;
    console.log(`  - ${c.name}: backed up ${docs.length}, deleted ${res.deletedCount}`);
  }
  console.log(`✅ All collections cleared (${wipedCount} total documents removed). Backup: ${backupDir}`);

  // 2. FLUSH REDIS
  const redis = new Redis(ENV.REDIS_URL, { maxRetriesPerRequest: 1 });
  try {
    await redis.flushdb();
    const dbSize = await redis.dbsize();
    console.log(`✅ Redis flushed cleanly (DBSIZE=${dbSize})`);
  } catch (err) {
    console.warn("⚠️ Redis flush failed (continuing):", (err as Error)?.message || err);
  } finally {
    redis.disconnect();
  }

  // 3. SEED RBAC ROLES & PERMISSIONS
  const roleDocs = Object.values(ROLES).map((roleName) => ({
    name: roleName,
    isActive: true,
    description: `System role for ${roleName}`,
  }));
  await Role.insertMany(roleDocs);

  const permDocs = Object.values(PERMISSIONS).map((p) => ({
    code: p.code,
    module: p.module,
    description: p.description,
    domain: (p as any).domain || "GLOBAL",
  }));
  await Permission.insertMany(permDocs);

  const allRoles = await Role.find().lean();
  const allPerms = await Permission.find().lean();
  const roleMap = new Map(allRoles.map((r) => [r.name, r._id]));
  const permMap = new Map(allPerms.map((p) => [p.code, p._id]));

  const rolePermDocs: Array<{ roleId: any; permissionId: any }> = [];
  const seenCombos = new Set<string>();
  for (const [roleName, permissionsList] of Object.entries(ROLE_PERMISSION_MAP)) {
    const roleId = roleMap.get(roleName);
    if (!roleId) continue;
    for (const permCode of permissionsList) {
      const permId = permMap.get(permCode);
      if (!permId) continue;
      const key = `${roleId}_${permId}`;
      if (!seenCombos.has(key)) {
        seenCombos.add(key);
        rolePermDocs.push({ roleId, permissionId: permId });
      }
    }
  }
  if (rolePermDocs.length > 0) {
    await RolePermission.insertMany(rolePermDocs);
  }
  console.log(`✅ RBAC initialized: ${allRoles.length} roles, ${allPerms.length} permissions, ${rolePermDocs.length} links.`);

  // 4. APP CONFIG
  await AppConfig.create({
    store: {
      storeName: "QuickBihar",
      appTitle: "QuickBihar - Fashion, Jewelry & Food in Bihar",
    },
    policies: {
      privacyPolicy: "QuickBihar respects your privacy. All your data is encrypted and secure.",
      termsAndConditions: "Standard terms and conditions for QuickBihar marketplace and delivery across Bihar.",
      returnPolicy: "7 Days Easy Return for Clothing & Jewelry. Fresh Food orders are non-returnable.",
      shippingPolicy: "Fast local delivery across Bihar.",
    },
    contact: {
      email: "support@quickbihar.in",
      phone: "+91 9876543210",
      whatsapp: "+91 9876543210",
      address: "Buxar, Bihar - 802101",
    },
    seo: {
      metaTitle: "QuickBihar - Fashion, Jewelry & Food Delivery in Bihar",
      metaDescription: "Shop clothing, BIS-hallmarked jewelry, and order fresh food online across Bihar.",
      keywords: ["quickbihar", "bihar", "buxar", "clothing", "jewelry", "food delivery"],
    },
    shipping: {
      freeShippingThreshold: 999,
      shippingFee: 40,
    },
    marketplace: {
      commissionPercent: ENV.MARKETPLACE_COMMISSION_PERCENT || 10,
    },
    verticalSettings: {
      CLOTHING: { enabled: true, mallsEnabled: true, sizeChartsEnabled: true },
      JEWELERY: { enabled: true, mallsEnabled: true, sizeChartsEnabled: false },
      FOOD: { enabled: true, mallsEnabled: false, sizeChartsEnabled: false },
    },
    delivery: {
      defaultRadiusKm: 10,
      minOrderAmount: 0,
      estimatedMinutes: 35,
      riderPayoutAmount: 40,
      riderPayoutRules: {
        upto3Km: ENV.RIDER_PAYOUT_UPTO_3_KM || 30,
        upto5Km: ENV.RIDER_PAYOUT_UPTO_5_KM || 45,
        upto8Km: ENV.RIDER_PAYOUT_UPTO_8_KM || 65,
        extraPerKmAfter8: ENV.RIDER_PAYOUT_EXTRA_PER_KM_AFTER_8 || 10,
        rainBonus: ENV.RIDER_PAYOUT_RAIN_BONUS || 20,
        peakBonus: ENV.RIDER_PAYOUT_PEAK_BONUS || 15,
        festivalBonus: ENV.RIDER_PAYOUT_FESTIVAL_BONUS || 25,
        nightBonus: ENV.RIDER_PAYOUT_NIGHT_BONUS || 20,
      },
      bonusRules: {
        rainBonus: ENV.RIDER_PAYOUT_RAIN_BONUS || 20,
        peakBonus: ENV.RIDER_PAYOUT_PEAK_BONUS || 15,
        festivalBonus: ENV.RIDER_PAYOUT_FESTIVAL_BONUS || 25,
        nightBonus: ENV.RIDER_PAYOUT_NIGHT_BONUS || 20,
        rainMode: "AUTO",
        peakMode: "AUTO",
        festivalMode: "AUTO",
        nightMode: "AUTO",
        peakWindows: [{ start: "18:00", end: "21:00" }],
        festivalWindows: [],
        nightStart: "22:00",
        nightEnd: "06:00",
      },
    },
  });
  console.log("✅ AppConfig created with multi-vertical settings.");

  // 5. FOUR BASELINE POLICIES (No products, no categories, no banners)
  const [returnPolicy, refundPolicy, shippingPolicy, termsPolicy] = await RefundPolicy.insertMany([
    {
      name: "7-Day Easy Return",
      policyType: "RETURN",
      category: "General",
      description: "Return within 7 days in original condition with tags (not applicable to fresh food).",
      returnWindowDays: 7,
      refundProcessingDays: 5,
      conditions: ["Item must be unused with original packaging/tags."],
      refundType: "Original Payment Method",
      returnShipping: "Customer",
      isReturnable: true,
      isExchangeAvailable: true,
      isActive: true,
    },
    {
      name: "Full Refund (Original Payment)",
      policyType: "REFUND",
      category: "General",
      description: "Full refund to original payment method after validation.",
      refundProcessingDays: 5,
      conditions: ["Eligible after order cancellation or verified return."],
      isActive: true,
    },
    {
      name: "Standard Delivery Policy",
      policyType: "SHIPPING",
      category: "General",
      description: "Hyperlocal delivery across Bihar.",
      conditions: ["Express & scheduled local delivery across serviceable pincodes."],
      isActive: true,
    },
    {
      name: "Standard Terms of Service",
      policyType: "TERMS",
      category: "General",
      description: "Terms and conditions for purchases on QuickBihar.",
      conditions: ["Orders can be cancelled before dispatch."],
      isActive: true,
    },
  ]);
  const defaultPolicyRefs = {
    returnPolicy: returnPolicy._id,
    refundPolicy: refundPolicy._id,
    shippingPolicy: shippingPolicy._id,
    termsPolicy: termsPolicy._id,
  };
  console.log("✅ 4 baseline policy templates created.");

  // 6. ADMIN USER
  const adminRoleId = roleMap.get(ROLES.ADMIN);
  if (!adminRoleId) throw new Error("ADMIN role not found");
  const adminEmail = ENV.ADMIN_EMAIL || "admin@quickbihar.in";
  const adminPassword = ENV.ADMIN_PASSWORD || "admin123";
  const adminUser = await User.create({
    username: "admin",
    email: adminEmail,
    password: adminPassword,
    fullName: "QuickBihar Administrator",
    phone: "9876543210",
    roleId: adminRoleId,
    isVerified: true,
    isBlocked: false,
  });
  console.log(`✅ Admin created: ${adminEmail} / ${adminPassword} (${adminUser._id})`);

  // 7. THREE EMPTY APPROVED SELLERS (FOOD, CLOTHING, JEWELERY)
  const sellerRoleId = roleMap.get(ROLES.SELLER);
  if (!sellerRoleId) throw new Error("SELLER role not found");

  const sellerSeeds = [
    {
      username: "food_seller",
      email: "food.seller@quickbihar.in",
      password: "Seller@123",
      fullName: "QuickBihar Food Partner",
      phone: "9876500001",
      businessName: "QuickBihar Kitchen",
      sellerType: "FOOD" as const,
      foodConfig: {
        fssaiNumber: "",
        avgPrepTimeMinutes: 25,
        isPureVeg: false,
        cuisineTypes: [],
        packagingFee: 0,
      },
    },
    {
      username: "clothing_seller",
      email: "clothing.seller@quickbihar.in",
      password: "Seller@123",
      fullName: "QuickBihar Clothing Partner",
      phone: "9876500002",
      businessName: "QuickBihar Apparel",
      sellerType: "CLOTHING" as const,
    },
    {
      username: "jewelery_seller",
      email: "jewelery.seller@quickbihar.in",
      password: "Seller@123",
      fullName: "QuickBihar Jewelry Partner",
      phone: "9876500003",
      businessName: "QuickBihar Jewels",
      sellerType: "JEWELERY" as const,
      jeweleryConfig: {
        bisLicenseNumber: "",
        hallmarkCertified: true,
        insuredDelivery: true,
      },
    },
  ];

  for (const seed of sellerSeeds) {
    const user = await User.create({
      username: seed.username,
      email: seed.email,
      password: seed.password,
      fullName: seed.fullName,
      phone: seed.phone,
      roleId: sellerRoleId,
      isVerified: true,
      isBlocked: false,
    });

    await Seller.create({
      userId: user._id,
      businessName: seed.businessName,
      sellerType: seed.sellerType,
      status: "APPROVED",
      isVerified: true,
      address: {
        address: "Main Road, Buxar",
        city: "Buxar",
        state: "Bihar",
        pincode: "802101",
      },
      currentLocation: {
        type: "Point",
        coordinates: [83.9777, 25.5647],
      },
    });

    const baseStorePayload = {
      sellerId: user._id,
      name: seed.businessName,
      type: seed.sellerType,
      description: `${seed.businessName} on QuickBihar`,
      address: {
        line1: "Main Road, Buxar",
        city: "Buxar",
        state: "Bihar",
        pincode: "802101",
        postalCode: "802101",
        country: "India",
      },
      contact: {
        email: seed.email,
        phone: seed.phone,
      },
      deliveryConfig: {
        deliveryAreas: ["Buxar"],
        shippingFee: 0,
        freeShippingThreshold: 0,
      },
      ...(seed.foodConfig ? { foodConfig: seed.foodConfig } : {}),
      ...(seed.jeweleryConfig ? { jeweleryConfig: seed.jeweleryConfig } : {}),
      seo: {
        storeTitle: seed.businessName,
        metaTitle: seed.businessName,
        metaDescription: `${seed.businessName} on QuickBihar`,
      },
      policyRefs: defaultPolicyRefs,
      currentLocation: {
        type: "Point",
        coordinates: [83.9777, 25.5647],
      },
      deliveryRadiusKm: 10,
      minOrderAmount: 0,
      deliveryFee: 0,
      isOpen: true,
      isActive: true,
      isVerified: true,
    };
    const setup = buildStoreSetupStatus(baseStorePayload);
    await Store.create({
      ...baseStorePayload,
      isSetupComplete: setup.isComplete,
      setupMissingFields: setup.missingFields,
      setupCompletedAt: setup.isComplete ? new Date() : undefined,
    });

    console.log(`✅ Empty ${seed.sellerType} seller & store created: ${seed.email} / ${seed.password}`);
  }

  console.log("=================================================");
  console.log("🎉 FRESH RESET COMPLETE (1 Admin + 3 Empty Sellers)");
  console.log("=================================================");
}

runFreshReset()
  .catch((err) => {
    console.error("❌ Fresh reset failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });
