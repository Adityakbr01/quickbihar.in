// ⭐ Set environment variables before any module loading
process.env.NODE_ENV = "test";
process.env.MONGODB_URI = "mongodb://localhost:27017/test";
process.env.ACCESS_TOKEN_SECRET = "test_access_secret_long_enough";
process.env.REFRESH_TOKEN_SECRET = "test_refresh_secret_long_enough";
process.env.IMAGEKIT_PUBLIC_KEY = "dummy_key";
process.env.IMAGEKIT_PRIVATE_KEY = "dummy_private_key";
process.env.IMAGEKIT_URL_ENDPOINT = "https://ik.imagekit.io/dummy";
process.env.RAZORPAY_KEY_ID = "dummy_razorpay_id";
process.env.RAZORPAY_KEY_SECRET = "dummy_razorpay_secret";
process.env.RAZORPAY_WEBHOOK_SECRET = "dummy_webhook_secret";
process.env.FIREBASE_PROJECT_ID = "dummy_project";
process.env.FIREBASE_CLIENT_EMAIL = "dummy@test.com";
process.env.FIREBASE_PRIVATE_KEY = "dummy_key";

import { describe, expect, mock, test, beforeEach } from "bun:test";

const store: Record<string, any> = {};
let seq = 0;

function baseDoc(overrides: Record<string, any> = {}) {
  const id = (seq++).toString(36);
  const now = new Date().toISOString();
  return {
    _id: id,
    title: overrides.title || `Category ${id}`,
    slug: overrides.slug || `category-${id}`,
    image: overrides.image || "https://example.com/cat.png",
    imagePublicId: "pub_" + id,
    priority: overrides.priority ?? 0,
    sortOrder: overrides.sortOrder ?? 0,
    redirectType: overrides.redirectType ?? "none",
    redirectId: overrides.redirectId ?? null,
    externalUrl: overrides.externalUrl ?? null,
    isActive: overrides.isActive ?? true,
    isFeatured: overrides.isFeatured ?? false,
    isVisibleOnHome: overrides.isVisibleOnHome ?? true,
    homePosition: overrides.homePosition ?? 0,
    vertical: overrides.vertical ?? "FOOD",
    seo: overrides.seo ?? { keywords: [] },
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

// Mock Category DAO (in-memory backing for service), avoiding Mongoose chaining.
mock.module("../config/db", () => ({ default: mock(() => Promise.resolve()) }));
mock.module("../config/imagekit.config", () => ({ imagekit: {} }));
mock.module("../utils/imagekit.util", () => ({
  uploadToImageKit: mock(async () => ({ url: "https://ik.imagekit.io/dummy/upload.png", fileId: "file_" + (seq++).toString(36) })),
  deleteFromImageKit: mock(async () => undefined),
}));

// Mock Category DAO module
mock.module("../modules/common/category/category.dao", () => ({
  create: mock(async (data: any) => {
    const doc = baseDoc(data);
    store[doc._id] = doc;
    return doc;
  }),
  findAll: mock(async (query: any = {}) => {
    let results = Object.values(store);
    if (query.search) {
      const re = new RegExp(String(query.search).trim(), "i");
      results = results.filter((d) => re.test(d.title) || re.test(d.slug) || re.test(d.description || ""));
    }
    if (query.status === "active") results = results.filter((d) => d.isActive);
    if (query.status === "inactive") results = results.filter((d) => !d.isActive);
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
    const skip = (page - 1) * limit;
    const sorted = [...results].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || (b.createdAt || 0) - (a.createdAt || 0));
    const paged = sorted.slice(skip, skip + limit);
    if (Object.keys(query || {}).length === 0) return paged;
    return { data: paged, total: results.length, page, limit, totalPages: Math.ceil(results.length / limit) };
  }),
  findActive: mock(async () => Object.values(store).filter((d) => d.isActive)),
  findById: mock(async (id: string) => {
    const doc = store[id];
    return doc ? { ...doc } : null;
  }),
  findBySlug: mock(async (slug: string) => {
    for (const doc of Object.values(store)) if (doc.slug === slug) return { ...doc };
    return null;
  }),
  findPublicBySlug: mock(async (slug: string) => {
    for (const doc of Object.values(store)) if (doc.slug === slug && doc.isActive) return { ...doc };
    return null;
  }),
  updateById: mock(async (id: string, data: any) => {
    const existing = store[id];
    if (!existing) return null;
    const updated = { ...existing, ...data, _id: id, updatedAt: new Date().toISOString() };
    store[id] = updated;
    return updated;
  }),
  deleteById: mock(async (id: string) => {
    const doc = store[id];
    if (!doc) return null;
    delete store[id];
    return doc;
  }),
}));

import * as CategoryService from "../modules/common/category/category.service";

describe("Category Service — priority/sortOrder/redirect persistence", () => {
  beforeEach(() => {
    for (const key of Object.keys(store)) delete store[key];
    seq = 0;
  });

  test("create category persists non-zero priority/sortOrder and redirect fields", async () => {
    const category = await CategoryService.createCategory({
      title: "Biryani",
      image: "https://example.com/biryani.png",
      imagePublicId: "pub_biryani",
      priority: 5,
      sortOrder: 2,
      redirectType: "external",
      externalUrl: "https://example.com/biryani-store",
      vertical: "FOOD",
    });

    expect(category.priority).toBe(5);
    expect(category.sortOrder).toBe(2);
    expect(category.redirectType).toBe("external");
    expect(category.externalUrl).toBe("https://example.com/biryani-store");
    expect(category.slug).toBe("biryani");
  });

  test("update category persists priority/sortOrder/redirect changes", async () => {
    const created = await CategoryService.createCategory({
      title: "Burgers",
      image: "https://example.com/burgers.png",
      imagePublicId: "pub_burgers",
      vertical: "FOOD",
    });

    const updated = await CategoryService.updateCategory(created._id, {
      priority: 9,
      sortOrder: 4,
      redirectType: "category",
      redirectId: "cat-123",
    });

    expect(updated.priority).toBe(9);
    expect(updated.sortOrder).toBe(4);
    expect(updated.redirectType).toBe("category");
    expect(updated.redirectId).toBe("cat-123");
  });

  test("getAllCategories admin returns priority/sortOrder/redirect fields", async () => {
    await CategoryService.createCategory({
      title: "Pizzas",
      image: "https://example.com/pizzas.png",
      imagePublicId: "pub_pizzas",
      priority: 3,
      sortOrder: 1,
      redirectType: "product",
      redirectId: "prod-99",
      vertical: "FOOD",
    });

    const result = await CategoryService.getAllCategories(true, {});
    const cats = Array.isArray(result) ? result : (result as any).data;
    const cat = cats.find((c: any) => c.title === "Pizzas");

    expect(cat.priority).toBe(3);
    expect(cat.sortOrder).toBe(1);
    expect(cat.redirectType).toBe("product");
    expect(cat.redirectId).toBe("prod-99");
  });

  test("create category defaults priority/sortOrder/redirect to 0/0/none when omitted", async () => {
    const category = await CategoryService.createCategory({
      title: "Default Cat",
      image: "https://example.com/default.png",
      imagePublicId: "pub_default",
      vertical: "FOOD",
    });

    expect(category.priority).toBe(0);
    expect(category.sortOrder).toBe(0);
    expect(category.redirectType).toBe("none");
    expect(category.redirectId).toBeNull();
    expect(category.externalUrl).toBeNull();
  });
});
