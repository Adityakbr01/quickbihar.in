import { Types } from "mongoose";
import { ENV } from "@/config/env.config";
import { ApiError } from "@/utils/ApiError";
import { deleteFromImageKit } from "@/utils/imagekit.util";
import { MailService } from "@/utils/mail.service";
import { Banner } from "@/modules/common/banner/banner.model";
import { Coupon } from "@/modules/common/coupon/coupon.model";
import { DeliveryBoy } from "@/modules/common/deliveryBoy/delivery.model";
import { Mall } from "@/modules/common/mall/mall.model";
import * as mallService from "@/modules/common/mall/mall.service";
import * as appConfigService from "@/modules/common/appConfig/appConfig.service";
import { Order } from "@/modules/common/order/order.model";
import { SubOrder } from "@/modules/common/order/subOrder.model";
import { Product } from "@/modules/clothing/products/product.model";
import { RefundPolicy } from "@/modules/common/refundPolicy/refundPolicy.model";
import { Role } from "@/modules/common/rbac/rbac.model";
import * as rbacService from "@/modules/common/rbac/rbac.service";
import { RoleEnum } from "@/modules/common/rbac/rbac.types";
import { Seller } from "@/modules/common/seller/seller.model";
import { CodSettlement } from "@/modules/common/fulfillment/codSettlement.model";
import {
  InventoryMovement,
  SellerCategoryRequest,
  SellerEarning,
} from "@/modules/common/seller/sellerPanel.model";
import { SizeChart } from "@/modules/clothing/sizeChart/sizeChart.model";
import { Store } from "@/modules/common/store/store.model";
import {
  buildStoreSetupStatus,
  mergeStoreForSetup,
} from "@/modules/common/store/store.setup";
import { User } from "@/modules/common/user/user.model";
import {
  ActivityLog,
  AdminSystemConfig,
  Announcement,
  AuditLog,
  BackupJob,
  BlogPost,
  CMSPage,
  FAQ,
  FlashSale,
  ShippingProvider,
  Warehouse,
} from "./adminFull.model";
import { AdminPayout } from "./admin.model";
import {
  userProjection,
  asObjectId,
  plainDoc,
  idString,
  paginatedFind,
  buildTextFilter,
  dateFilter,
  dateRangeForField,
  uniqueSlugFor,
  uniqueUsername,
  assertEmailAvailable,
  cleanPolicyRefs,
  mergeWriteOnlySecrets,
  maskSystemConfig,
  serializeUser,
  slugify,
  walletOf,
  reserveWalletForCreatedPayout,
  applyPayoutStatusWalletTransition,
  roleNameOf,
  payoutSummaryFromRows,
  serializePayoutTransaction,
  platformGrossExpression,
  platformNetExpression,
  transactionDate,
  deliveredSubOrderStatuses,
  cancelledSubOrderStatuses,
  notificationForSubmission,
  defaultBackupCollections,
  allowedBackupCollections,
  submissionModels,
  managementCatalog,
  mask,
  isMasked,
  usernameFrom,
  listOptions,
  listSort,
  serializeSellerStore,
} from "./admin.utils";
import {
  buildOrderVerticalCondition,
  buildProductVerticalCondition,
  buildScopedVerticalCondition,
  buildSellerVerticalCondition,
} from "@/utils/verticalFilter";

/* ── Internal helpers (was private static) ── */

async function ensurePartnerProfile(
  userId: string,
  role: string,
  data: any = {},
) {
  if (role === RoleEnum.SELLER) {
    await Seller.findOneAndUpdate(
      { userId: asObjectId(userId) },
      {
        $setOnInsert: {
          userId: asObjectId(userId),
          businessName: data.businessName || data.fullName || "Seller",
          sellerType: "CLOTHING",
          status: "PENDING",
          isVerified: false,
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    );
  }

  if (role === RoleEnum.DELIVERY) {
    await DeliveryBoy.findOneAndUpdate(
      { userId: asObjectId(userId) },
      {
        $setOnInsert: {
          userId: asObjectId(userId),
          status: "PENDING",
          isVerified: false,
          wallet: {
            availableBalance: 0,
            pendingPayoutBalance: 0,
            lifetimeEarnings: 0,
            collectedCodLiability: 0,
          },
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    );
  }
}

async function getPartnerInsights(
  type: "SELLER" | "DELIVERY",
  userId: string,
  query: any = {},
  partner: any,
) {
  const userObjectId = asObjectId(userId);
  const subOrderMatch: any = {
    ...(type === "SELLER"
      ? { sellerId: userObjectId }
      : { "delivery.riderId": userObjectId }),
    ...dateRangeForField("createdAt", query),
  };
  const partnerEarningsExpression =
    type === "SELLER" ? "$sellerNet" : "$delivery.payoutAmount";

  const [
    totals,
    statusBreakdown,
    daily,
    payouts,
    transactions,
    sellerExtras,
    riderExtras,
  ] = await Promise.all([
    SubOrder.aggregate([
      { $match: subOrderMatch },
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          deliveredOrders: {
            $sum: {
              $cond: [{ $in: ["$status", deliveredSubOrderStatuses] }, 1, 0],
            },
          },
          cancelledOrders: {
            $sum: {
              $cond: [{ $in: ["$status", cancelledSubOrderStatuses] }, 1, 0],
            },
          },
          grossAmount: { $sum: "$payableAmount" },
          partnerEarnings: { $sum: partnerEarningsExpression },
          riderPayoutAmount: { $sum: "$delivery.payoutAmount" },
          distanceKm: { $sum: "$delivery.distanceKm" },
        },
      },
    ]),
    SubOrder.aggregate([
      { $match: subOrderMatch },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
          grossAmount: { $sum: "$payableAmount" },
          partnerEarnings: { $sum: partnerEarningsExpression },
        },
      },
      { $sort: { count: -1 } },
    ]),
    SubOrder.aggregate([
      { $match: subOrderMatch },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          orders: { $sum: 1 },
          deliveredOrders: {
            $sum: {
              $cond: [{ $in: ["$status", deliveredSubOrderStatuses] }, 1, 0],
            },
          },
          grossAmount: { $sum: "$payableAmount" },
          partnerEarnings: { $sum: partnerEarningsExpression },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 90 },
    ]),
    AdminPayout.find({ partnerId: userObjectId, partnerType: type })
      .populate("processedBy", "fullName email")
      .sort({ createdAt: -1 })
      .limit(200)
      .lean(),
    getPartnerTransactions(type, userObjectId, query),
    type === "SELLER"
      ? getSellerInsightExtras(userObjectId, subOrderMatch)
      : Promise.resolve(null),
    type === "DELIVERY"
      ? getRiderInsightExtras(userObjectId, subOrderMatch, query)
      : Promise.resolve(null),
  ]);

  const profile =
    type === "SELLER" ? partner.sellerProfile : partner.deliveryProfile;
  const wallet = profile?.wallet || {};
  const payoutSummary = payoutSummaryFromRows(payouts);
  const total = totals[0] || {};

  return {
    partner,
    summary: {
      totalOrders: total.totalOrders || 0,
      deliveredOrders: total.deliveredOrders || 0,
      cancelledOrders: total.cancelledOrders || 0,
      grossAmount: total.grossAmount || 0,
      partnerEarnings: total.partnerEarnings || 0,
      riderPayoutAmount: total.riderPayoutAmount || 0,
      distanceKm: total.distanceKm || 0,
      availableBalance: wallet.availableBalance || 0,
      pendingPayoutBalance: wallet.pendingPayoutBalance || 0,
      lifetimeEarnings: wallet.lifetimeEarnings || 0,
      collectedCodLiability: wallet.collectedCodLiability || 0,
      paidPayoutAmount: payoutSummary.paidAmount,
      pendingPayoutAmount: payoutSummary.pendingAmount,
      paidPayoutCount: payoutSummary.paidCount,
      pendingPayoutCount: payoutSummary.pendingCount,
      failedPayoutCount: payoutSummary.failedCount,
      transactionCount: transactions.length,
    },
    statusBreakdown,
    daily,
    transactions,
    ...(sellerExtras || {}),
    ...(riderExtras || {}),
  };
}

async function getPartnerTransactions(
  type: "SELLER" | "DELIVERY",
  userObjectId: Types.ObjectId,
  query: any = {},
) {
  const payoutFilter = {
    partnerId: userObjectId,
    partnerType: type,
    ...dateRangeForField("createdAt", query),
  };
  const payoutPromise = AdminPayout.find(payoutFilter)
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  if (type === "SELLER") {
    const [earnings, payouts] = await Promise.all([
      SellerEarning.find({
        sellerId: userObjectId,
        ...dateRangeForField("createdAt", query),
      })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      payoutPromise,
    ]);

    return [
      ...earnings.map((earning: any) => ({
        _id: idString(earning._id),
        type: "EARNING",
        label: "Seller earning",
        amount: Number(earning.netAmount || 0),
        grossAmount: Number(earning.grossAmount || 0),
        commissionAmount: Number(earning.commissionAmount || 0),
        status: earning.status,
        referenceId: earning.subOrderId || earning.orderId,
        note: earning.settlementNote,
        createdAt: earning.creditedAt || earning.createdAt,
      })),
      ...payouts.map(serializePayoutTransaction),
    ]
      .sort((a, b) => transactionDate(b) - transactionDate(a))
      .slice(0, 200);
  }

  const [deliveredOrders, payouts, settlements] = await Promise.all([
    SubOrder.find({
      "delivery.riderId": userObjectId,
      status: { $in: deliveredSubOrderStatuses },
      ...dateRangeForField("updatedAt", query),
    })
      .select(
        "subOrderId delivery.payoutAmount delivery.distanceKm status updatedAt packageDetails.isCod payableAmount",
      )
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean(),
    payoutPromise,
    CodSettlement.find({
      riderId: userObjectId,
      ...dateRangeForField("createdAt", query),
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean(),
  ]);

  return [
    ...deliveredOrders.map((subOrder: any) => ({
      _id: idString(subOrder._id),
      type: "EARNING",
      label: "Rider delivery earning",
      amount: Number(subOrder.delivery?.payoutAmount || 0),
      grossAmount: Number(subOrder.payableAmount || 0),
      status: subOrder.status,
      referenceId: subOrder.subOrderId,
      note: subOrder.packageDetails?.isCod
        ? "COD delivery"
        : "Prepaid delivery",
      createdAt: subOrder.updatedAt,
    })),
    ...payouts.map(serializePayoutTransaction),
    ...settlements.map((settlement: any) => ({
      _id: idString(settlement._id),
      type: "COD_SETTLEMENT",
      label: "COD cash settlement",
      amount: Number(settlement.amount || 0),
      status: settlement.status,
      referenceId: settlement.referenceId,
      note: settlement.note,
      createdAt: settlement.depositedAt || settlement.createdAt,
    })),
  ]
    .sort((a, b) => transactionDate(b) - transactionDate(a))
    .slice(0, 200);
}

async function getSellerInsightExtras(
  userObjectId: Types.ObjectId,
  subOrderMatch: any,
) {
  const [productPerformance, inventoryRows] = await Promise.all([
    SubOrder.aggregate([
      { $match: subOrderMatch },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.productId",
          title: { $first: "$items.title" },
          sku: { $first: "$items.sku" },
          quantity: { $sum: "$items.quantity" },
          revenue: {
            $sum: {
              $ifNull: [
                "$items.sellerSubtotal",
                { $multiply: ["$items.price", "$items.quantity"] },
              ],
            },
          },
        },
      },
      { $sort: { revenue: -1 } },
      { $limit: 20 },
    ]),
    Product.aggregate([
      { $match: { sellerId: userObjectId, isDeleted: { $ne: true } } },
      {
        $group: {
          _id: null,
          totalProducts: { $sum: 1 },
          activeProducts: { $sum: { $cond: ["$isActive", 1, 0] } },
          totalStock: { $sum: "$totalStock" },
          lowStockProducts: {
            $sum: { $cond: [{ $lte: ["$totalStock", 10] }, 1, 0] },
          },
          outOfStockProducts: {
            $sum: { $cond: [{ $eq: ["$totalStock", 0] }, 1, 0] },
          },
        },
      },
    ]),
  ]);

  return {
    productPerformance,
    inventory: inventoryRows[0] || {
      totalProducts: 0,
      activeProducts: 0,
      totalStock: 0,
      lowStockProducts: 0,
      outOfStockProducts: 0,
    },
  };
}

async function getRiderInsightExtras(
  userObjectId: Types.ObjectId,
  subOrderMatch: any,
  query: any = {},
) {
  const [deliveryRows, codSettlements] = await Promise.all([
    SubOrder.aggregate([
      { $match: subOrderMatch },
      {
        $group: {
          _id: null,
          totalPayout: { $sum: "$delivery.payoutAmount" },
          totalDistanceKm: { $sum: "$delivery.distanceKm" },
          rainBonus: { $sum: "$delivery.bonuses.rain" },
          peakBonus: { $sum: "$delivery.bonuses.peak" },
          festivalBonus: { $sum: "$delivery.bonuses.festival" },
          nightBonus: { $sum: "$delivery.bonuses.night" },
          codCollected: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $in: ["$status", deliveredSubOrderStatuses] },
                    { $eq: ["$packageDetails.isCod", true] },
                  ],
                },
                "$payableAmount",
                0,
              ],
            },
          },
        },
      },
    ]),
    CodSettlement.find({
      riderId: userObjectId,
      ...dateRangeForField("createdAt", query),
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
  ]);

  return {
    riderPerformance: deliveryRows[0] || {
      totalPayout: 0,
      totalDistanceKm: 0,
      rainBonus: 0,
      peakBonus: 0,
      festivalBonus: 0,
      nightBonus: 0,
      codCollected: 0,
    },
    codSettlements,
  };
}

/* ── Exported functions (was public static) ── */

export function getManagementCatalog() {
  return managementCatalog.map((group) => {
    const active = group.features.filter(
      (feature) => feature.status === "ACTIVE",
    ).length;
    const partial = group.features.filter(
      (feature) => feature.status === "PARTIAL",
    ).length;
    const planned = group.features.filter(
      (feature) => feature.status === "PLANNED",
    ).length;

    return {
      ...group,
      summary: {
        total: group.features.length,
        active,
        partial,
        planned,
      },
    };
  });
}

export async function recordAdminMutation(
  adminId: string,
  action: string,
  resourceType: string,
  resourceId?: string,
  data: {
    before?: any;
    after?: any;
    metadata?: any;
    message?: string;
    severity?: "INFO" | "WARNING" | "ERROR";
  } = {},
) {
  await Promise.all([
    AuditLog.create({
      actorId: adminId ? asObjectId(adminId) : undefined,
      action,
      resourceType,
      resourceId,
      before: data.before,
      after: data.after,
      metadata: data.metadata || {},
    }),
    ActivityLog.create({
      actorId: adminId ? asObjectId(adminId) : undefined,
      action,
      resourceType,
      resourceId,
      message: data.message || `${action} ${resourceType}`,
      severity: data.severity || "INFO",
      metadata: data.metadata || {},
    }),
  ]);
}

export async function listCMSPages(query: any = {}) {
  const filter = {
    ...buildTextFilter(query, ["title", "content", "excerpt"]),
    ...dateFilter(query),
    ...(query.status && query.status !== "ALL" ? { status: query.status } : {}),
  };
  return await paginatedFind(CMSPage, filter, query);
}

export async function createCMSPage(adminId: string, data: any) {
  const page = await CMSPage.create({
    ...data,
    slug: await uniqueSlugFor(CMSPage, data.title, data.slug),
    publishedAt: data.status === "PUBLISHED" ? new Date() : undefined,
    createdBy: asObjectId(adminId),
    updatedBy: asObjectId(adminId),
  });
  await recordAdminMutation(adminId, "CREATE", "CMSPage", page._id.toString(), {
    after: plainDoc(page),
  });
  return page;
}

export async function updateCMSPage(
  adminId: string,
  pageId: string,
  data: any,
) {
  const page = await CMSPage.findById(pageId);
  if (!page) throw new ApiError(404, "CMS page not found");
  const before = plainDoc(page);

  Object.assign(page, data);
  if (data.title || data.slug)
    page.slug = await uniqueSlugFor(
      CMSPage,
      data.title || page.title,
      data.slug,
      pageId,
    );
  if (data.status === "PUBLISHED" && !page.publishedAt)
    page.publishedAt = new Date();
  page.updatedBy = asObjectId(adminId);
  await page.save();

  await recordAdminMutation(adminId, "UPDATE", "CMSPage", page._id.toString(), {
    before,
    after: plainDoc(page),
  });
  return page;
}

export async function deleteCMSPage(adminId: string, pageId: string) {
  const page = await CMSPage.findByIdAndDelete(pageId);
  if (!page) throw new ApiError(404, "CMS page not found");
  await recordAdminMutation(adminId, "DELETE", "CMSPage", page._id.toString(), {
    before: plainDoc(page),
    severity: "WARNING",
  });
  return page;
}

export async function listFAQs(query: any = {}) {
  const filter = {
    ...buildTextFilter(query, ["question", "answer", "category"]),
    ...dateFilter(query),
    ...(query.status && query.status !== "ALL" ? { status: query.status } : {}),
  };
  return await paginatedFind(FAQ, filter, query);
}

export async function createFAQ(adminId: string, data: any) {
  const faq = await FAQ.create({
    ...data,
    createdBy: asObjectId(adminId),
    updatedBy: asObjectId(adminId),
  });
  await recordAdminMutation(adminId, "CREATE", "FAQ", faq._id.toString(), {
    after: plainDoc(faq),
  });
  return faq;
}

export async function updateFAQ(adminId: string, faqId: string, data: any) {
  const faq = await FAQ.findById(faqId);
  if (!faq) throw new ApiError(404, "FAQ not found");
  const before = plainDoc(faq);
  Object.assign(faq, data, { updatedBy: asObjectId(adminId) });
  await faq.save();
  await recordAdminMutation(adminId, "UPDATE", "FAQ", faq._id.toString(), {
    before,
    after: plainDoc(faq),
  });
  return faq;
}

export async function deleteFAQ(adminId: string, faqId: string) {
  const faq = await FAQ.findByIdAndDelete(faqId);
  if (!faq) throw new ApiError(404, "FAQ not found");
  await recordAdminMutation(adminId, "DELETE", "FAQ", faq._id.toString(), {
    before: plainDoc(faq),
    severity: "WARNING",
  });
  return faq;
}

export async function listBlogPosts(query: any = {}) {
  const filter = {
    ...buildTextFilter(query, ["title", "content", "excerpt", "tags"]),
    ...dateFilter(query),
    ...(query.status && query.status !== "ALL" ? { status: query.status } : {}),
  };
  return await paginatedFind(BlogPost, filter, query, {
    path: "authorId",
    select: "fullName email",
  });
}

export async function createBlogPost(adminId: string, data: any) {
  const post = await BlogPost.create({
    ...data,
    slug: await uniqueSlugFor(BlogPost, data.title, data.slug),
    publishedAt: data.status === "PUBLISHED" ? new Date() : undefined,
    authorId: asObjectId(adminId),
    updatedBy: asObjectId(adminId),
  });
  await recordAdminMutation(
    adminId,
    "CREATE",
    "BlogPost",
    post._id.toString(),
    { after: plainDoc(post) },
  );
  return post;
}

export async function updateBlogPost(
  adminId: string,
  postId: string,
  data: any,
) {
  const post = await BlogPost.findById(postId);
  if (!post) throw new ApiError(404, "Blog post not found");
  const before = plainDoc(post);
  Object.assign(post, data);
  if (data.title || data.slug)
    post.slug = await uniqueSlugFor(
      BlogPost,
      data.title || post.title,
      data.slug,
      postId,
    );
  if (data.status === "PUBLISHED" && !post.publishedAt)
    post.publishedAt = new Date();
  post.updatedBy = asObjectId(adminId);
  await post.save();
  await recordAdminMutation(
    adminId,
    "UPDATE",
    "BlogPost",
    post._id.toString(),
    { before, after: plainDoc(post) },
  );
  return post;
}

export async function deleteBlogPost(adminId: string, postId: string) {
  const post = await BlogPost.findByIdAndDelete(postId);
  if (!post) throw new ApiError(404, "Blog post not found");
  await recordAdminMutation(
    adminId,
    "DELETE",
    "BlogPost",
    post._id.toString(),
    { before: plainDoc(post), severity: "WARNING" },
  );
  return post;
}

export async function listAnnouncements(query: any = {}) {
  const filter = {
    ...buildTextFilter(query, ["title", "message"]),
    ...dateFilter(query),
    ...(query.status && query.status !== "ALL" ? { status: query.status } : {}),
  };
  return await paginatedFind(Announcement, filter, query);
}

export async function createAnnouncement(adminId: string, data: any) {
  const announcement = await Announcement.create({
    ...data,
    sentAt: data.status === "SENT" ? new Date() : undefined,
    createdBy: asObjectId(adminId),
    updatedBy: asObjectId(adminId),
  });
  await recordAdminMutation(
    adminId,
    "CREATE",
    "Announcement",
    announcement._id.toString(),
    { after: plainDoc(announcement) },
  );
  return announcement;
}

export async function updateAnnouncement(
  adminId: string,
  announcementId: string,
  data: any,
) {
  const announcement = await Announcement.findById(announcementId);
  if (!announcement) throw new ApiError(404, "Announcement not found");
  const before = plainDoc(announcement);
  Object.assign(announcement, data);
  if (data.status === "SENT" && !announcement.sentAt)
    announcement.sentAt = new Date();
  announcement.updatedBy = asObjectId(adminId);
  await announcement.save();
  await recordAdminMutation(
    adminId,
    "UPDATE",
    "Announcement",
    announcement._id.toString(),
    { before, after: plainDoc(announcement) },
  );
  return announcement;
}

export async function deleteAnnouncement(
  adminId: string,
  announcementId: string,
) {
  const announcement = await Announcement.findByIdAndDelete(announcementId);
  if (!announcement) throw new ApiError(404, "Announcement not found");
  await recordAdminMutation(
    adminId,
    "DELETE",
    "Announcement",
    announcement._id.toString(),
    { before: plainDoc(announcement), severity: "WARNING" },
  );
  return announcement;
}

export async function listFlashSales(query: any = {}) {
  const filter = {
    ...buildTextFilter(query, ["name", "description"]),
    ...dateFilter(query),
    ...(query.status && query.status !== "ALL" ? { status: query.status } : {}),
  };
  return await paginatedFind(FlashSale, filter, query, {
    path: "productIds",
    select: "title price totalStock isActive",
  });
}

export async function createFlashSale(adminId: string, data: any) {
  const sale = await FlashSale.create({
    ...data,
    slug: await uniqueSlugFor(FlashSale, data.name, data.slug),
    productIds: (data.productIds || []).map(asObjectId),
    createdBy: asObjectId(adminId),
    updatedBy: asObjectId(adminId),
  });
  await recordAdminMutation(
    adminId,
    "CREATE",
    "FlashSale",
    sale._id.toString(),
    { after: plainDoc(sale) },
  );
  return sale;
}

export async function updateFlashSale(
  adminId: string,
  saleId: string,
  data: any,
) {
  const sale = await FlashSale.findById(saleId);
  if (!sale) throw new ApiError(404, "Flash sale not found");
  const before = plainDoc(sale);
  Object.assign(sale, {
    ...data,
    productIds: data.productIds
      ? data.productIds.map(asObjectId)
      : sale.productIds,
  });
  if (data.name || data.slug)
    sale.slug = await uniqueSlugFor(
      FlashSale,
      data.name || sale.name,
      data.slug,
      saleId,
    );
  sale.updatedBy = asObjectId(adminId);
  await sale.save();
  await recordAdminMutation(
    adminId,
    "UPDATE",
    "FlashSale",
    sale._id.toString(),
    { before, after: plainDoc(sale) },
  );
  return sale;
}

export async function deleteFlashSale(adminId: string, saleId: string) {
  const sale = await FlashSale.findByIdAndDelete(saleId);
  if (!sale) throw new ApiError(404, "Flash sale not found");
  await recordAdminMutation(
    adminId,
    "DELETE",
    "FlashSale",
    sale._id.toString(),
    { before: plainDoc(sale), severity: "WARNING" },
  );
  return sale;
}

export async function setProductFeature(
  adminId: string,
  productId: string,
  data: any,
) {
  const before = await Product.findById(productId).lean();
  if (!before) throw new ApiError(404, "Product not found");

  const product = await Product.findByIdAndUpdate(
    productId,
    { $set: data },
    { returnDocument: "after" },
  ).lean();

  await recordAdminMutation(
    adminId,
    "UPDATE_FEATURED_PRODUCT",
    "Product",
    productId,
    { before, after: product },
  );
  return product;
}

export async function listWarehouses(query: any = {}) {
  const filter = {
    ...buildTextFilter(query, ["name", "code", "serviceAreas"]),
    ...dateFilter(query),
    ...(query.status === "active" ? { isActive: true } : {}),
    ...(query.status === "inactive" ? { isActive: false } : {}),
  };
  return await paginatedFind(Warehouse, filter, query);
}

export async function listSellerSizeCharts(_sellerId: string) {
  return await SizeChart.find({
    isActive: true,
    $or: [
      { scope: "GLOBAL", approvalStatus: "APPROVED" },
      { scope: "GLOBAL", approvalStatus: { $exists: false } },
    ],
  })
    .sort({ name: 1, category: 1 })
    .lean();
}

export async function createWarehouse(adminId: string, data: any) {
  const warehouse = await Warehouse.create({
    ...data,
    code: data.code.toUpperCase(),
    createdBy: asObjectId(adminId),
    updatedBy: asObjectId(adminId),
  });
  await recordAdminMutation(
    adminId,
    "CREATE",
    "Warehouse",
    warehouse._id.toString(),
    { after: plainDoc(warehouse) },
  );
  return warehouse;
}

export async function updateWarehouse(
  adminId: string,
  warehouseId: string,
  data: any,
) {
  const warehouse = await Warehouse.findById(warehouseId);
  if (!warehouse) throw new ApiError(404, "Warehouse not found");
  const before = plainDoc(warehouse);
  Object.assign(warehouse, {
    ...data,
    code: data.code ? data.code.toUpperCase() : warehouse.code,
    updatedBy: asObjectId(adminId),
  });
  await warehouse.save();
  await recordAdminMutation(
    adminId,
    "UPDATE",
    "Warehouse",
    warehouse._id.toString(),
    { before, after: plainDoc(warehouse) },
  );
  return warehouse;
}

export async function deleteWarehouse(adminId: string, warehouseId: string) {
  const warehouse = await Warehouse.findByIdAndUpdate(
    warehouseId,
    { $set: { isActive: false, updatedBy: asObjectId(adminId) } },
    { returnDocument: "after" },
  );
  if (!warehouse) throw new ApiError(404, "Warehouse not found");
  await recordAdminMutation(
    adminId,
    "DEACTIVATE",
    "Warehouse",
    warehouse._id.toString(),
    { after: plainDoc(warehouse), severity: "WARNING" },
  );
  return warehouse;
}

export async function listShippingProviders(query: any = {}) {
  const filter = {
    ...buildTextFilter(query, ["name", "code", "serviceAreas"]),
    ...dateFilter(query),
    ...(query.status === "active" ? { isActive: true } : {}),
    ...(query.status === "inactive" ? { isActive: false } : {}),
  };
  return await paginatedFind(ShippingProvider, filter, query);
}

export async function createShippingProvider(adminId: string, data: any) {
  const provider = await ShippingProvider.create({
    ...data,
    code: data.code.toUpperCase(),
    createdBy: asObjectId(adminId),
    updatedBy: asObjectId(adminId),
  });
  await recordAdminMutation(
    adminId,
    "CREATE",
    "ShippingProvider",
    provider._id.toString(),
    { after: plainDoc(provider) },
  );
  return provider;
}

export async function updateShippingProvider(
  adminId: string,
  providerId: string,
  data: any,
) {
  const provider = await ShippingProvider.findById(providerId);
  if (!provider) throw new ApiError(404, "Shipping provider not found");
  const before = plainDoc(provider);
  Object.assign(provider, {
    ...data,
    code: data.code ? data.code.toUpperCase() : provider.code,
    updatedBy: asObjectId(adminId),
  });
  await provider.save();
  await recordAdminMutation(
    adminId,
    "UPDATE",
    "ShippingProvider",
    provider._id.toString(),
    { before, after: plainDoc(provider) },
  );
  return provider;
}

export async function deleteShippingProvider(
  adminId: string,
  providerId: string,
) {
  const provider = await ShippingProvider.findByIdAndUpdate(
    providerId,
    { $set: { isActive: false, updatedBy: asObjectId(adminId) } },
    { returnDocument: "after" },
  );
  if (!provider) throw new ApiError(404, "Shipping provider not found");
  await recordAdminMutation(
    adminId,
    "DEACTIVATE",
    "ShippingProvider",
    provider._id.toString(),
    { after: plainDoc(provider), severity: "WARNING" },
  );
  return provider;
}

export async function listInventory(query: any = {}) {
  const filter: any = {
    isDeleted: { $ne: true },
    ...dateFilter(query),
  };

  if (query.search) {
    const searchRegex = new RegExp(String(query.search), "i");
    filter.$or = [
      { title: searchRegex },
      { brand: searchRegex },
      { category: searchRegex },
      { "details.sku": searchRegex },
      { "variants.sku": searchRegex },
    ];
  }

  if (query.status === "low-stock") filter.totalStock = { $lte: 10 };
  if (query.status === "out-of-stock") filter.totalStock = 0;
  if (query.status === "active") filter.isActive = true;
  if (query.status === "inactive") filter.isActive = false;

  const result = await paginatedFind(Product, filter, query, [
    { path: "sellerId", select: "fullName email" },
    { path: "storeId", select: "name" },
  ]);

  const movements = await InventoryMovement.find()
    .sort({ createdAt: -1 })
    .limit(20)
    .populate("productId", "title")
    .populate("sellerId", "fullName email")
    .lean();

  return {
    ...result,
    lowStockCount: await Product.countDocuments({
      totalStock: { $lte: 10 },
      isDeleted: { $ne: true },
    }),
    outOfStockCount: await Product.countDocuments({
      totalStock: 0,
      isDeleted: { $ne: true },
    }),
    movements,
  };
}

export async function updateInventoryStock(adminId: string, data: any) {
  const product: any = await Product.findById(data.productId);
  if (!product) throw new ApiError(404, "Product not found");
  const variant = product.variants.find((item: any) => item.sku === data.sku);
  if (!variant) throw new ApiError(404, "Variant not found");

  const previousStock = variant.stock || 0;
  const newStock = data.stock;
  variant.stock = newStock;
  product.totalStock = product.variants.reduce(
    (sum: number, item: any) => sum + (item.stock || 0),
    0,
  );
  product.markModified("variants");
  await product.save();

  const movement = await InventoryMovement.create({
    sellerId: product.sellerId,
    storeId: product.storeId,
    productId: product._id,
    sku: data.sku,
    variantLabel: [variant.size, variant.color].filter(Boolean).join(" / "),
    movementType:
      newStock > previousStock
        ? "IN"
        : newStock < previousStock
          ? "OUT"
          : "ADJUSTMENT",
    quantity: newStock - previousStock,
    previousStock,
    newStock,
    reason: data.reason || "Admin stock adjustment",
    referenceType: "ADMIN",
    referenceId: adminId,
    createdBy: asObjectId(adminId),
  });

  await recordAdminMutation(
    adminId,
    "UPDATE_STOCK",
    "Product",
    product._id.toString(),
    {
      metadata: { sku: data.sku, previousStock, newStock },
      after: plainDoc(product),
    },
  );

  return { product, movement };
}

export async function getReports(query: any = {}) {
  const orderMatch: any = {};
  if (query.dateFrom || query.dateTo)
    Object.assign(orderMatch, dateFilter(query));

  const revenueStatuses = [
    "PAID",
    "CONFIRMED",
    "PROCESSING",
    "SHIPPED",
    "DELIVERED",
  ];
  const [
    revenueSummary,
    ordersByStatus,
    dailyRevenue,
    productPerformance,
    customerSummary,
    inventorySummary,
  ] = await Promise.all([
    Order.aggregate([
      { $match: { ...orderMatch, status: { $in: revenueStatuses } } },
      {
        $group: {
          _id: null,
          orderCount: { $sum: 1 },
          revenue: { $sum: "$payableAmount" },
          sales: { $sum: "$totalAmount" },
          tax: { $sum: "$totalTax" },
          shipping: { $sum: "$shippingFee" },
          discounts: { $sum: "$discountAmount" },
        },
      },
    ]),
    Order.aggregate([
      { $match: orderMatch },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
          revenue: { $sum: "$payableAmount" },
        },
      },
      { $sort: { count: -1 } },
    ]),
    Order.aggregate([
      { $match: { ...orderMatch, status: { $in: revenueStatuses } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          revenue: { $sum: "$payableAmount" },
          orders: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 60 },
    ]),
    Order.aggregate([
      { $match: { ...orderMatch, status: { $in: revenueStatuses } } },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.productId",
          title: { $first: "$items.title" },
          sku: { $first: "$items.sku" },
          quantity: { $sum: "$items.quantity" },
          revenue: {
            $sum: { $multiply: ["$items.quantity", "$items.price"] },
          },
        },
      },
      { $sort: { revenue: -1 } },
      { $limit: 10 },
    ]),
    Order.aggregate([
      { $match: orderMatch },
      {
        $group: {
          _id: "$userId",
          orders: { $sum: 1 },
          revenue: { $sum: "$payableAmount" },
          lastOrderAt: { $max: "$createdAt" },
        },
      },
      { $sort: { revenue: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "customer",
        },
      },
      { $unwind: { path: "$customer", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          orders: 1,
          revenue: 1,
          lastOrderAt: 1,
          fullName: "$customer.fullName",
          email: "$customer.email",
          phone: "$customer.phone",
        },
      },
    ]),
    Product.aggregate([
      { $match: { isDeleted: { $ne: true } } },
      {
        $group: {
          _id: null,
          totalProducts: { $sum: 1 },
          activeProducts: { $sum: { $cond: ["$isActive", 1, 0] } },
          totalStock: { $sum: "$totalStock" },
          lowStockProducts: {
            $sum: { $cond: [{ $lte: ["$totalStock", 10] }, 1, 0] },
          },
          outOfStockProducts: {
            $sum: { $cond: [{ $eq: ["$totalStock", 0] }, 1, 0] },
          },
        },
      },
    ]),
  ]);

  const totalCustomers = await User.countDocuments();
  const newCustomers = await User.countDocuments(dateFilter(query));

  return {
    summary: {
      revenue: revenueSummary[0]?.revenue || 0,
      sales: revenueSummary[0]?.sales || 0,
      orderCount: revenueSummary[0]?.orderCount || 0,
      tax: revenueSummary[0]?.tax || 0,
      shipping: revenueSummary[0]?.shipping || 0,
      discounts: revenueSummary[0]?.discounts || 0,
      totalCustomers,
      newCustomers,
      ...(inventorySummary[0] || {
        totalProducts: 0,
        activeProducts: 0,
        totalStock: 0,
        lowStockProducts: 0,
        outOfStockProducts: 0,
      }),
    },
    ordersByStatus,
    dailyRevenue,
    productPerformance,
    customerSummary,
  };
}

export async function listActivityLogs(query: any = {}) {
  const filter = {
    ...buildTextFilter(query, ["action", "resourceType", "message"]),
    ...dateFilter(query),
    ...(query.status && query.status !== "ALL"
      ? { severity: query.status }
      : {}),
  };
  return await paginatedFind(ActivityLog, filter, query, {
    path: "actorId",
    select: "fullName email",
  });
}

export async function listAuditLogs(query: any = {}) {
  const filter = {
    ...buildTextFilter(query, ["action", "resourceType", "resourceId"]),
    ...dateFilter(query),
    ...(query.status && query.status !== "ALL"
      ? { resourceType: query.status }
      : {}),
  };
  return await paginatedFind(AuditLog, filter, query, {
    path: "actorId",
    select: "fullName email",
  });
}

export async function getSystemConfig() {
  const config = await AdminSystemConfig.findOne()
    .sort({ createdAt: -1 })
    .lean();
  return maskSystemConfig(config || {});
}

export async function updateSystemConfig(adminId: string, data: any) {
  const existing = await AdminSystemConfig.findOne().sort({ createdAt: -1 });
  const existingConfig = plainDoc(existing) || {};
  const next = {
    api: data.api
      ? mergeWriteOnlySecrets(data.api, existingConfig.api)
      : existingConfig.api,
    payment: data.payment
      ? mergeWriteOnlySecrets(data.payment, existingConfig.payment)
      : existingConfig.payment,
    smtp: data.smtp
      ? mergeWriteOnlySecrets(data.smtp, existingConfig.smtp)
      : existingConfig.smtp,
    backup: data.backup ?? existingConfig.backup,
    updatedBy: asObjectId(adminId),
  };

  const config = existing
    ? await AdminSystemConfig.findByIdAndUpdate(
        existing._id,
        { $set: next },
        { returnDocument: "after" },
      )
    : await AdminSystemConfig.create(next);

  await recordAdminMutation(
    adminId,
    "UPDATE",
    "AdminSystemConfig",
    config?._id?.toString(),
    {
      metadata: { updatedKeys: Object.keys(data) },
    },
  );

  return maskSystemConfig(plainDoc(config));
}

export async function listBackups(query: any = {}) {
  return await paginatedFind(
    BackupJob,
    {
      ...dateFilter(query),
      ...(query.status ? { status: query.status } : {}),
    },
    query,
    { path: "createdBy restoredBy", select: "fullName email" },
  );
}

export async function createBackup(adminId: string, data: any = {}) {
  const collections = (
    data.collections?.length ? data.collections : defaultBackupCollections
  ).filter((item: string) => Boolean(allowedBackupCollections[item]));

  if (!collections.length)
    throw new ApiError(400, "No valid backup collections selected");

  const job = await BackupJob.create({
    name: data.name || `Admin backup ${new Date().toISOString()}`,
    status: "PENDING",
    collections,
    createdBy: asObjectId(adminId),
  });

  try {
    const snapshot: Record<string, any[]> = {};
    for (const collection of collections) {
      snapshot[collection] = await allowedBackupCollections[collection]
        .find()
        .lean();
    }

    job.snapshot = snapshot;
    job.status = "COMPLETED";
    await job.save();
    await recordAdminMutation(
      adminId,
      "CREATE_BACKUP",
      "BackupJob",
      job._id.toString(),
      {
        metadata: { collections },
      },
    );
    return job;
  } catch (error: any) {
    job.status = "FAILED";
    job.error = error?.message || "Backup failed";
    await job.save();
    throw error;
  }
}

export async function dryRunRestore(backupId: string) {
  const job = await BackupJob.findById(backupId).lean();
  if (!job) throw new ApiError(404, "Backup job not found");
  if (job.status !== "COMPLETED" && job.status !== "RESTORED")
    throw new ApiError(400, "Backup is not restorable");

  const result = Object.fromEntries(
    (job.collections || []).map((collection: string) => [
      collection,
      {
        incoming: Array.isArray(job.snapshot?.[collection])
          ? job.snapshot[collection].length
          : 0,
        restorable: Boolean(allowedBackupCollections[collection]),
      },
    ]),
  );

  await BackupJob.findByIdAndUpdate(backupId, {
    $set: { dryRunResult: result },
  });
  return { backupId, result };
}

export async function restoreBackup(adminId: string, backupId: string) {
  const job: any = await BackupJob.findById(backupId);
  if (!job) throw new ApiError(404, "Backup job not found");
  if (job.status !== "COMPLETED" && job.status !== "RESTORED")
    throw new ApiError(400, "Backup is not restorable");

  const restoreResult: Record<string, number> = {};
  for (const collection of job.collections || []) {
    const model = allowedBackupCollections[collection];
    const snapshot = job.snapshot?.[collection];
    if (!model || !Array.isArray(snapshot)) continue;
    await model.deleteMany({});
    if (snapshot.length) await model.insertMany(snapshot, { ordered: false });
    restoreResult[collection] = snapshot.length;
  }

  job.status = "RESTORED";
  job.restoredBy = asObjectId(adminId);
  job.restoredAt = new Date();
  job.dryRunResult = restoreResult;
  await job.save();

  await recordAdminMutation(
    adminId,
    "RESTORE_BACKUP",
    "BackupJob",
    job._id.toString(),
    {
      metadata: { restoreResult },
      severity: "WARNING",
    },
  );

  return { backup: job, restoreResult };
}

export async function getDashboard(vertical?: string) {
  const revenueStatuses = [
    "PAID",
    "CONFIRMED",
    "PROCESSING",
    "SHIPPED",
    "DELIVERED",
  ];
  const recentFrom = new Date();
  recentFrom.setDate(recentFrom.getDate() - 29);

  const productVerticalFilter = buildProductVerticalCondition(vertical) || {};
  const orderVerticalFilter = buildOrderVerticalCondition(vertical) || {};
  const sellerVerticalFilter = buildSellerVerticalCondition(vertical) || {};
  const scopedVerticalFilter = buildScopedVerticalCondition(vertical) || {};

  const [
    totalUsers,
    blockedUsers,
    verifiedUsers,
    sellers,
    deliveryBoys,
    pendingSellers,
    pendingDelivery,
    pendingPayouts,
    payoutAgg,
    malls,
    activeMalls,
    mallLinkedSellers,
    pendingMallRequests,
    pendingMallCreations,
    pendingPayoutMethods,
    totalOrders,
    pendingOrders,
    deliveredOrders,
    revenueAgg,
    platformAgg,
    dailyRevenue,
    ordersByStatus,
    totalProducts,
    lowStockProducts,
    pendingSellerProducts,
    pendingSellerCoupons,
    pendingSellerBanners,
    pendingSellerSizeCharts,
    pendingSellerCategoryRequests,
    activeFlashSales,
    sentAnnouncements,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ isBlocked: true }),
    User.countDocuments({ isVerified: true }),
    Seller.countDocuments(sellerVerticalFilter),
    DeliveryBoy.countDocuments(),
    Seller.countDocuments({ ...sellerVerticalFilter, status: "PENDING" }),
    DeliveryBoy.countDocuments({ status: "PENDING" }),
    AdminPayout.countDocuments({
      status: { $in: ["PENDING", "PROCESSING"] },
    }),
    AdminPayout.aggregate([
      { $match: { status: "PAID" } },
      { $group: { _id: null, totalPaid: { $sum: "$amount" } } },
    ]),
    Mall.countDocuments(),
    Mall.countDocuments({ isActive: true }),
    Seller.countDocuments({ ...sellerVerticalFilter, mallId: { $exists: true, $ne: null } }),
    Seller.countDocuments({ ...sellerVerticalFilter, "mallRequest.status": "PENDING" }),
    Mall.countDocuments({ status: "PENDING" }),
    Seller.countDocuments({ ...sellerVerticalFilter, "payoutMethods.status": "PENDING_VERIFICATION" }),
    Order.countDocuments(orderVerticalFilter),
    Order.countDocuments({
      ...orderVerticalFilter,
      status: { $in: ["PENDING_PAYMENT", "PAID", "CONFIRMED", "PROCESSING"] },
    }),
    Order.countDocuments({ ...orderVerticalFilter, status: "DELIVERED" }),
    Order.aggregate([
      { $match: { ...orderVerticalFilter, status: { $in: revenueStatuses } } },
      {
        $group: {
          _id: null,
          revenue: { $sum: "$payableAmount" },
          sales: { $sum: "$totalAmount" },
        },
      },
    ]),
    Order.aggregate([
      { $match: { ...orderVerticalFilter, status: { $in: revenueStatuses } } },
      {
        $group: {
          _id: null,
          platformEarnings: { $sum: platformGrossExpression() },
          platformNetEarnings: { $sum: platformNetExpression() },
          platformCommission: { $sum: "$platformCommissionTotal" },
          deliveryRevenue: {
            $sum: {
              $add: [
                { $ifNull: ["$shippingFee", 0] },
                { $ifNull: ["$dynamicDeliverySurcharge", 0] },
              ],
            },
          },
          riderPayoutEstimate: { $sum: "$riderPayoutEstimateTotal" },
        },
      },
    ]),
    Order.aggregate([
      {
        $match: {
          ...orderVerticalFilter,
          status: { $in: revenueStatuses },
          createdAt: { $gte: recentFrom },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          orders: { $sum: 1 },
          revenue: { $sum: "$payableAmount" },
          platformEarnings: { $sum: platformGrossExpression() },
          platformNetEarnings: { $sum: platformNetExpression() },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Order.aggregate([
      { $match: orderVerticalFilter },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
          revenue: { $sum: "$payableAmount" },
          platformEarnings: { $sum: platformGrossExpression() },
        },
      },
      { $sort: { count: -1 } },
    ]),
    Product.countDocuments({ ...productVerticalFilter, isDeleted: { $ne: true } }),
    Product.countDocuments({
      ...productVerticalFilter,
      totalStock: { $lte: 10 },
      isDeleted: { $ne: true },
    }),
    Product.countDocuments({
      ...productVerticalFilter,
      scope: "SELLER",
      approvalStatus: "PENDING_REVIEW",
    }),
    Coupon.countDocuments({
      ...scopedVerticalFilter,
      scope: "SELLER",
      approvalStatus: "PENDING_REVIEW",
    }),
    Banner.countDocuments({
      ...scopedVerticalFilter,
      scope: "SELLER",
      approvalStatus: "PENDING_REVIEW",
    }),
    SizeChart.countDocuments({
      ...scopedVerticalFilter,
      scope: "SELLER",
      approvalStatus: "PENDING_REVIEW",
    }),
    SellerCategoryRequest.countDocuments({ status: "PENDING" }),
    FlashSale.countDocuments({
      isActive: true,
      status: { $in: ["ACTIVE", "SCHEDULED"] },
      endsAt: { $gte: new Date() },
    }),
    Announcement.countDocuments({ status: "SENT" }),
  ]);

  const [recentPayouts, rawTopMalls, appConfig] = await Promise.all([
    AdminPayout.find()
      .populate("partnerId", "fullName email")
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    mallService.getTopMalls(10),
    appConfigService.getConfig().catch(() => null),
  ]);

  const verticalKey =
    vertical === "CLOTHING" || vertical === "JEWELERY" || vertical === "FOOD"
      ? vertical
      : null;
  const verticalConfig = verticalKey ? (appConfig as any)?.verticalSettings?.[verticalKey] : null;
  const defaultMallsEnabled = verticalKey !== "FOOD";
  const mallsEnabledForVertical =
    verticalConfig?.mallsEnabled !== undefined ? Boolean(verticalConfig.mallsEnabled) : defaultMallsEnabled;

  const topMalls = mallsEnabledForVertical ? rawTopMalls : [];

  return {
    stats: {
      totalUsers,
      blockedUsers,
      verifiedUsers,
      sellers,
      deliveryBoys,
      pendingPartners: pendingSellers + pendingDelivery,
      pendingPayouts,
      totalPaid: payoutAgg[0]?.totalPaid || 0,
      malls: mallsEnabledForVertical ? malls : 0,
      activeMalls: mallsEnabledForVertical ? activeMalls : 0,
      mallLinkedSellers: mallsEnabledForVertical ? mallLinkedSellers : 0,
      pendingMallRequests: mallsEnabledForVertical ? pendingMallRequests : 0,
      pendingMallCreations: mallsEnabledForVertical ? pendingMallCreations : 0,
      pendingPayoutMethods,
      totalOrders,
      pendingOrders,
      deliveredOrders,
      revenue: revenueAgg[0]?.revenue || 0,
      totalSales: revenueAgg[0]?.sales || 0,
      platformEarnings: platformAgg[0]?.platformEarnings || 0,
      platformNetEarnings: platformAgg[0]?.platformNetEarnings || 0,
      platformCommission: platformAgg[0]?.platformCommission || 0,
      deliveryRevenue: platformAgg[0]?.deliveryRevenue || 0,
      riderPayoutEstimate: platformAgg[0]?.riderPayoutEstimate || 0,
      totalProducts,
      lowStockProducts,
      pendingReviews:
        pendingSellerProducts +
        pendingSellerCoupons +
        pendingSellerBanners +
        pendingSellerSizeCharts +
        pendingSellerCategoryRequests,
      activeFlashSales,
      sentAnnouncements,
    },
    dailyRevenue,
    ordersByStatus,
    recentPayouts,
    topMalls,
  };
}

export async function listPeople(query: any) {
  const filter: any = {};
  const partnerStatuses = ["PENDING", "APPROVED", "REJECTED"];

  if (query.search) {
    const searchRegex = new RegExp(query.search, "i");
    filter.$or = [
      { fullName: searchRegex },
      { email: searchRegex },
      { username: searchRegex },
      { phone: searchRegex },
    ];
  }

  if (query.status === "active") {
    filter.isBlocked = { $ne: true };
    filter.deletedAt = { $exists: false };
  }
  if (query.status === "blocked") filter.isBlocked = true;
  if (query.status === "verified") filter.isVerified = true;
  if (query.status === "unverified") filter.isVerified = { $ne: true };
  if (query.status === "deleted") filter.deletedAt = { $exists: true };
  if (partnerStatuses.includes(query.status)) {
    const profileQueries: Promise<any[]>[] = [];
    if (!query.role || query.role === RoleEnum.SELLER) {
      profileQueries.push(
        Seller.find({ status: query.status }).select("userId").lean(),
      );
    }
    if (!query.role || query.role === RoleEnum.DELIVERY) {
      profileQueries.push(
        DeliveryBoy.find({ status: query.status }).select("userId").lean(),
      );
    }

    const profiles = (await Promise.all(profileQueries)).flat();
    filter._id = {
      $in: profiles.map((profile: any) => profile.userId).filter(Boolean),
    };
  }

  const sellerVerticalFilter =
    !query.role || query.role === RoleEnum.SELLER
      ? buildSellerVerticalCondition(query.vertical)
      : null;
  if (sellerVerticalFilter) {
    const matchingSellers = await Seller.find(sellerVerticalFilter).select("userId").lean();
    const verticalIds = matchingSellers.map((s: any) => s.userId).filter(Boolean);
    if (filter._id?.$in) {
      const allowed = new Set(verticalIds.map((id: any) => id.toString()));
      filter._id = { $in: filter._id.$in.filter((id: any) => allowed.has(id.toString())) };
    } else {
      filter._id = { $in: verticalIds };
    }
  }

  if (query.role) {
    const role = await Role.findOne({ name: query.role }).lean();
    if (!role) return [];
    filter.roleId = role._id;
  }

  const users = await User.find(filter)
    .select(userProjection)
    .populate("roleId")
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();

  const userIds = users.map((user: any) => user._id);
  const [sellerProfiles, deliveryProfiles, sellerStores] = await Promise.all([
    Seller.find({ userId: { $in: userIds } })
      .populate("mallId", "name slug address.city isActive")
      .populate("mallRequest.mallId", "name slug address.city isActive")
      .lean(),
    DeliveryBoy.find({ userId: { $in: userIds } }).lean(),
    Store.find({ sellerId: { $in: userIds } })
      .select(
        "sellerId name description logoUrl bannerUrl isActive isVerified isSetupComplete setupMissingFields address contact categoryConfig deliveryConfig policyRefs createdAt",
      )
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const sellersByUser = new Map(
    sellerProfiles.map((profile: any) => [profile.userId.toString(), profile]),
  );
  const deliveryByUser = new Map(
    deliveryProfiles.map((profile: any) => [
      profile.userId.toString(),
      profile,
    ]),
  );
  const storesBySeller = new Map();
  sellerStores.forEach((store: any) => {
    const sellerId = store.sellerId?.toString();
    if (sellerId && !storesBySeller.has(sellerId))
      storesBySeller.set(sellerId, store);
  });

  return users.map((user: any) =>
    serializeUser(
      user,
      sellersByUser.get(user._id.toString()),
      deliveryByUser.get(user._id.toString()),
      storesBySeller.get(user._id.toString()),
    ),
  );
}

export async function getUser(userId: string) {
  const user = await User.findById(userId)
    .select(userProjection)
    .populate("roleId")
    .lean();
  if (!user) throw new ApiError(404, "User not found");

  const [seller, delivery, store] = await Promise.all([
    Seller.findOne({ userId })
      .populate("mallId", "name slug address.city isActive")
      .populate("mallRequest.mallId", "name slug address.city isActive")
      .lean(),
    DeliveryBoy.findOne({ userId }).lean(),
    Store.findOne({ sellerId: userId })
      .select(
        "sellerId name description logoUrl bannerUrl isActive isVerified isSetupComplete setupMissingFields address contact categoryConfig deliveryConfig policyRefs createdAt",
      )
      .lean(),
  ]);

  return serializeUser(user, seller, delivery, store);
}

export async function createUser(adminId: string, data: any) {
  await assertEmailAvailable(data.email);
  const role = await rbacService.getRoleByName(data.role);
  const username = await uniqueUsername(
    data.username || data.email.split("@")[0],
  );
  const user = await User.create({
    fullName: data.fullName,
    email: data.email.toLowerCase(),
    username,
    phone: data.phone,
    password: data.password,
    roleId: role._id,
    isVerified: data.isVerified ?? true,
    isBlocked: data.isBlocked ?? false,
  });

  await ensurePartnerProfile(user._id.toString(), data.role, data);
  await recordAdminMutation(
    adminId,
    "CREATE_USER",
    "User",
    user._id.toString(),
    {
      after: { ...plainDoc(user), password: undefined },
      metadata: { role: data.role },
    },
  );

  return await getUser(user._id.toString());
}

export async function updateUser(adminId: string, userId: string, data: any) {
  const user: any = await User.findById(userId).populate("roleId");
  if (!user) throw new ApiError(404, "User not found");
  const before = await getUser(userId).catch(() => null);
  const currentRole = roleNameOf(user.roleId);

  if (adminId?.toString() === userId?.toString()) {
    if (data.isBlocked === true)
      throw new ApiError(400, "You cannot block your own admin account");
    if (
      data.role &&
      ![RoleEnum.ADMIN, RoleEnum.SUPER_ADMIN].includes(data.role)
    ) {
      throw new ApiError(400, "You cannot remove your own admin role");
    }
  }

  if (data.email !== undefined) {
    await assertEmailAvailable(data.email, userId);
    user.email = data.email.toLowerCase();
  }
  if (data.username !== undefined) {
    user.username = await uniqueUsername(data.username, userId);
  }
  if (data.fullName !== undefined) user.fullName = data.fullName;
  if (data.phone !== undefined) user.phone = data.phone;
  if (data.isVerified !== undefined) user.isVerified = data.isVerified;
  if (data.isBlocked !== undefined) user.isBlocked = data.isBlocked;
  if (data.password) user.password = data.password;

  let nextRole = currentRole;
  if (data.role && data.role !== currentRole) {
    const role = await rbacService.getRoleByName(data.role);
    user.roleId = role._id;
    nextRole = data.role;
  }

  if (data.isBlocked === false && user.deletedAt) {
    user.deletedAt = undefined;
    user.deletedBy = undefined;
    user.deletionReason = undefined;
  }

  await user.save();
  await ensurePartnerProfile(user._id.toString(), nextRole, data);
  const after = await getUser(userId);
  await recordAdminMutation(adminId, "UPDATE_USER", "User", userId, {
    before,
    after,
    metadata: { previousRole: currentRole, role: nextRole },
  });
  return after;
}

export async function deleteUser(
  adminId: string,
  userId: string,
  reason?: string,
) {
  if (adminId?.toString() === userId?.toString()) {
    throw new ApiError(400, "You cannot delete your own admin account");
  }

  const user: any = await User.findById(userId).populate("roleId");
  if (!user) throw new ApiError(404, "User not found");
  const before = await getUser(userId).catch(() => null);

  user.isBlocked = true;
  user.refreshToken = undefined;
  user.deletedAt = new Date();
  user.deletedBy = asObjectId(adminId);
  user.deletionReason = reason;
  await user.save();

  const after = await getUser(userId);
  await recordAdminMutation(adminId, "SOFT_DELETE_USER", "User", userId, {
    before,
    after,
    severity: "WARNING",
    metadata: { reason },
  });
  return after;
}

export async function listPolicies(query: any = {}) {
  const filter: any = {};
  if (query.type) filter.policyType = query.type;
  if (query.status === "active") filter.isActive = true;
  if (query.status === "inactive") filter.isActive = false;
  if (query.search) {
    const searchRegex = new RegExp(String(query.search), "i");
    filter.$or = [
      { name: searchRegex },
      { category: searchRegex },
      { description: searchRegex },
    ];
  }
  return await paginatedFind(RefundPolicy, filter, query);
}

export async function createPolicy(adminId: string, data: any) {
  const policy = await RefundPolicy.create({
    ...data,
    category: data.category || data.policyType,
    isActive: data.isActive ?? true,
  });
  await recordAdminMutation(
    adminId,
    "CREATE",
    "Policy",
    policy._id.toString(),
    { after: plainDoc(policy) },
  );
  return policy;
}

export async function updatePolicy(
  adminId: string,
  policyId: string,
  data: any,
) {
  const before = await RefundPolicy.findById(policyId).lean();
  const policy = await RefundPolicy.findByIdAndUpdate(policyId, data, {
    returnDocument: "after",
  });
  if (!policy) throw new ApiError(404, "Policy not found");
  await recordAdminMutation(
    adminId,
    "UPDATE",
    "Policy",
    policy._id.toString(),
    { before, after: plainDoc(policy) },
  );
  return policy;
}

export async function deletePolicy(adminId: string, policyId: string) {
  const before = await RefundPolicy.findById(policyId).lean();
  const policy = await RefundPolicy.findByIdAndUpdate(
    policyId,
    { isActive: false },
    { returnDocument: "after" },
  );
  if (!policy) throw new ApiError(404, "Policy not found");
  await recordAdminMutation(
    adminId,
    "DEACTIVATE",
    "Policy",
    policy._id.toString(),
    { before, after: plainDoc(policy), severity: "WARNING" },
  );
  return policy;
}

export async function listSellers(query: any = {}) {
  return await listPeople({ ...query, role: RoleEnum.SELLER });
}

export async function getSeller(userId: string) {
  const user = await User.findById(userId)
    .select(userProjection)
    .populate("roleId")
    .lean();
  if (!user) throw new ApiError(404, "Seller user not found");
  const [seller, store] = await Promise.all([
    Seller.findOne({ userId })
      .populate("mallId", "name slug address.city isActive")
      .populate("mallRequest.mallId", "name slug address.city isActive")
      .lean(),
    Store.findOne({ sellerId: userId }).lean(),
  ]);
  if (!seller) throw new ApiError(404, "Seller profile not found");
  return serializeUser(user, seller, undefined, store);
}

export async function listRiders(query: any = {}) {
  return await listPeople({ ...query, role: RoleEnum.DELIVERY });
}

export async function getRider(userId: string) {
  const user = await User.findById(userId)
    .select(userProjection)
    .populate("roleId")
    .lean();
  if (!user) throw new ApiError(404, "Rider user not found");
  const rider = await DeliveryBoy.findOne({ userId }).lean();
  if (!rider) throw new ApiError(404, "Rider profile not found");
  return serializeUser(user, undefined, rider);
}

export async function getSellerInsights(userId: string, query: any = {}) {
  const partner = await getSeller(userId);
  return await getPartnerInsights("SELLER", userId, query, partner);
}

export async function getRiderInsights(userId: string, query: any = {}) {
  const partner = await getRider(userId);
  return await getPartnerInsights("DELIVERY", userId, query, partner);
}

export async function createSeller(adminId: string, data: any) {
  const sellerRole = await rbacService.getRoleByName(RoleEnum.SELLER);
  const username = (data.username || data.email.split("@")[0])
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_");
  let user = await User.findOne({ email: data.email.toLowerCase() });

  if (user) {
    user.fullName = data.fullName;
    user.username = data.username || user.username;
    user.phone = data.phone ?? user.phone;
    user.isVerified = data.isVerified ?? true;
    user.isBlocked = data.isBlocked ?? false;
    user.roleId = sellerRole._id;
    if (data.password) user.password = data.password;
    await user.save();
  } else {
    user = await User.create({
      fullName: data.fullName,
      email: data.email.toLowerCase(),
      username,
      phone: data.phone,
      password: data.password || Math.random().toString(36).slice(2, 12),
      roleId: sellerRole._id,
      isVerified: data.isVerified ?? true,
      isBlocked: data.isBlocked ?? false,
    });
  }
  await rbacService.assignUserToRole(
    user._id.toString(),
    sellerRole._id.toString(),
  );

  const sellerPayload = data.seller || {};
  const seller = await Seller.findOneAndUpdate(
    { userId: user._id },
    {
      $set: {
        businessName:
          sellerPayload.businessName || data.store?.name || data.fullName,
        sellerType: sellerPayload.sellerType || "CLOTHING",
        gstNumber: sellerPayload.gstNumber,
        status: sellerPayload.status || "APPROVED",
        isVerified: sellerPayload.isVerified ?? true,
        mallId: sellerPayload.mallId
          ? asObjectId(sellerPayload.mallId)
          : undefined,
        mallUnit: sellerPayload.mallUnit,
        mallFloor: sellerPayload.mallFloor,
        address: sellerPayload.address,
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  );

  let store = null;
  if (data.store?.name) {
    const mergedStore = mergeStoreForSetup(null, {
      ...data.store,
      type: data.store.type || sellerPayload.sellerType || "CLOTHING",
      sellerId: user._id,
      isActive: data.store.isActive ?? true,
      isVerified: data.store.isVerified ?? true,
      categoryConfig: {
        ...(data.store.categoryConfig || {}),
        assignedByAdmin: true,
      },
      policyRefs: cleanPolicyRefs(data.store.policyRefs),
    });
    const setup = buildStoreSetupStatus(mergedStore);
    store = await Store.findOneAndUpdate(
      { sellerId: user._id },
      {
        $set: {
          ...mergedStore,
          isSetupComplete: setup.isComplete,
          setupMissingFields: setup.missingFields,
          setupCompletedAt: setup.isComplete ? new Date() : undefined,
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    );
  }

  await recordAdminMutation(
    adminId,
    "CREATE_SELLER",
    "Seller",
    seller._id.toString(),
    {
      after: {
        user: plainDoc(user),
        seller: plainDoc(seller),
        store: plainDoc(store),
      },
    },
  );
  return await getSeller(user._id.toString());
}

export async function updateSeller(adminId: string, userId: string, data: any) {
  const user = await User.findById(userId);
  if (!user) throw new ApiError(404, "Seller user not found");
  const before = await getSeller(userId).catch(() => null);

  if (data.fullName !== undefined) user.fullName = data.fullName;
  if (data.email !== undefined) user.email = data.email.toLowerCase();
  if (data.username !== undefined) user.username = data.username;
  if (data.phone !== undefined) user.phone = data.phone;
  if (data.isVerified !== undefined) user.isVerified = data.isVerified;
  if (data.isBlocked !== undefined) user.isBlocked = data.isBlocked;
  if (data.password) user.password = data.password;
  await user.save();

  if (data.seller) {
    const sellerPayload = { ...data.seller };
    if (sellerPayload.mallId)
      sellerPayload.mallId = asObjectId(sellerPayload.mallId);
    if (sellerPayload.mallId === "") sellerPayload.mallId = undefined;
    await Seller.findOneAndUpdate(
      { userId },
      { $set: sellerPayload },
      { upsert: true, returnDocument: "after" },
    );
  }

  if (data.store) {
    const existingStore = await Store.findOne({ sellerId: userId });
    const mergedStore = mergeStoreForSetup(existingStore, {
      ...data.store,
      ...(data.store.policyRefs
        ? { policyRefs: cleanPolicyRefs(data.store.policyRefs) }
        : {}),
      categoryConfig: data.store.categoryConfig
        ? { ...data.store.categoryConfig, assignedByAdmin: true }
        : undefined,
    });
    const setup = buildStoreSetupStatus(mergedStore);
    await Store.findOneAndUpdate(
      { sellerId: userId },
      {
        $set: {
          ...mergedStore,
          sellerId: asObjectId(userId),
          type: data.seller?.sellerType || mergedStore.type || "CLOTHING",
          isSetupComplete: setup.isComplete,
          setupMissingFields: setup.missingFields,
          setupCompletedAt: setup.isComplete ? new Date() : undefined,
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    );
  }

  const after = await getSeller(userId);
  await recordAdminMutation(adminId, "UPDATE_SELLER", "Seller", userId, {
    before,
    after,
  });
  return after;
}

export async function deleteSeller(adminId: string, userId: string) {
  const before = await getSeller(userId);
  await Promise.all([
    User.findByIdAndUpdate(userId, { isBlocked: true }),
    Seller.findOneAndUpdate(
      { userId },
      { isVerified: false, status: "REJECTED" },
    ),
    Store.updateMany(
      { sellerId: userId },
      { isActive: false, isOpen: false, isVerified: false },
    ),
    Product.updateMany({ sellerId: userId }, { isActive: false }),
  ]);
  const after = await getSeller(userId);
  await recordAdminMutation(adminId, "SOFT_DELETE_SELLER", "Seller", userId, {
    before,
    after,
    severity: "WARNING",
  });
  return after;
}

export async function setUserBlocked(
  userId: string,
  isBlocked: boolean,
  adminId?: string,
) {
  if (adminId?.toString() === userId?.toString() && isBlocked) {
    throw new ApiError(400, "You cannot block your own admin account");
  }
  const before = await User.findById(userId).select(userProjection).lean();
  const user = await User.findByIdAndUpdate(
    userId,
    isBlocked
      ? { $set: { isBlocked } }
      : {
          $set: { isBlocked },
          $unset: { deletedAt: 1, deletedBy: 1, deletionReason: 1 },
        },
    { returnDocument: "after" },
  )
    .select(userProjection)
    .populate("roleId");

  if (!user) throw new ApiError(404, "User not found");
  if (adminId) {
    await recordAdminMutation(
      adminId,
      isBlocked ? "BLOCK_USER" : "UNBLOCK_USER",
      "User",
      userId,
      {
        before,
        after: plainDoc(user),
        severity: isBlocked ? "WARNING" : "INFO",
      },
    );
  }
  return serializeUser(user);
}

export async function updatePartnerStatus(
  userId: string,
  data: any,
  adminId?: string,
) {
  const model: any = data.type === "SELLER" ? Seller : DeliveryBoy;
  const before = await model.findOne({ userId }).lean();
  const profile = await model.findOneAndUpdate(
    { userId },
    {
      $set: {
        status: data.status,
        isVerified: data.isVerified ?? data.status === "APPROVED",
      },
    },
    { returnDocument: "after" },
  );

  if (!profile)
    throw new ApiError(404, `${data.type.toLowerCase()} profile not found`);

  if (data.status === "APPROVED") {
    const roleName =
      data.type === "SELLER" ? RoleEnum.SELLER : RoleEnum.DELIVERY;
    const role = await rbacService.getRoleByName(roleName);
    await rbacService.assignUserToRole(userId, role._id.toString());
  }

  if (adminId) {
    await recordAdminMutation(
      adminId,
      "UPDATE_PARTNER_STATUS",
      data.type,
      profile._id.toString(),
      {
        before,
        after: plainDoc(profile),
        metadata: { userId, status: data.status },
      },
    );
  }

  return profile;
}

export async function sendInvite(adminId: string, data: any) {
  const inviteUrl =
    data.role === RoleEnum.DELIVERY
      ? `${ENV.CORS_ORIGIN}/delivery/login`
      : data.role === RoleEnum.SELLER
        ? `${ENV.CORS_ORIGIN}/seller/login`
        : `${ENV.CORS_ORIGIN}/auth`;
  const sent = await MailService.sendAdminInvite(
    data.email,
    data.role,
    inviteUrl,
    data.fullName,
    data.message,
  );

  if (!sent) throw new ApiError(500, "Failed to send invite email");

  await recordAdminMutation(adminId, "SEND_INVITE", "Invite", data.email, {
    metadata: { email: data.email, role: data.role },
  });

  return {
    invitedBy: adminId,
    email: data.email,
    role: data.role,
    inviteUrl,
    sentAt: new Date(),
  };
}

export async function createPayout(adminId: string, data: any) {
  const partner = await User.findById(data.partnerId)
    .select(userProjection)
    .populate("roleId");
  if (!partner) throw new ApiError(404, "Payout partner not found");

  const payout = await AdminPayout.create({
    partnerId: new Types.ObjectId(data.partnerId),
    partnerType: data.partnerType,
    amount: data.amount,
    method: data.method,
    referenceId: data.referenceId,
    note: data.note,
    status: data.status || "PENDING",
    requestedBy: new Types.ObjectId(adminId),
    processedAt: data.status === "PAID" ? new Date() : undefined,
  });

  if (data.partnerType === "SELLER") {
    const seller = await Seller.findOne({ userId: data.partnerId });
    if (seller) {
      reserveWalletForCreatedPayout(
        walletOf(seller),
        payout.amount,
        payout.status,
      );
      await seller.save();
    }
  }

  if (data.partnerType === "DELIVERY") {
    const rider = await DeliveryBoy.findOne({ userId: data.partnerId });
    if (rider) {
      reserveWalletForCreatedPayout(
        walletOf(rider),
        payout.amount,
        payout.status,
      );
      await rider.save();
    }
  }

  await MailService.sendPayoutNotice(
    partner.email,
    data.amount,
    payout.status,
    data.referenceId,
  );
  await recordAdminMutation(
    adminId,
    "CREATE_PAYOUT",
    "AdminPayout",
    payout._id.toString(),
    {
      after: plainDoc(payout),
      metadata: {
        partnerType: data.partnerType,
        amount: data.amount,
        status: payout.status,
      },
    },
  );

  return await payout.populate("partnerId", "fullName email");
}

export async function listPayouts() {
  return await AdminPayout.find()
    .populate("partnerId", "fullName email")
    .populate("requestedBy", "fullName email")
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
}

export async function listMalls() {
  const malls = await Mall.find().sort({ createdAt: -1 }).lean();
  const sellerCounts = await Seller.aggregate([
    { $match: { mallId: { $exists: true, $ne: null } } },
    { $group: { _id: "$mallId", sellers: { $sum: 1 } } },
  ]);
  const countsByMall = new Map(
    sellerCounts.map((item: any) => [item._id.toString(), item.sellers]),
  );

  return malls.map((mall: any) => ({
    ...mall,
    _id: mall._id.toString(),
    sellerCount: countsByMall.get(mall._id.toString()) || 0,
  }));
}

export async function listMallRequests() {
  const sellers = await Seller.find({ "mallRequest.status": "PENDING" })
    .populate("userId", "fullName email phone")
    .populate("mallRequest.mallId", "name slug address.city isActive")
    .sort({ "mallRequest.requestedAt": -1 })
    .lean();

  return sellers.map((seller: any) => ({
    _id: seller._id.toString(),
    sellerId: seller.userId?._id?.toString() || seller.userId?.toString(),
    fullName: seller.userId?.fullName,
    email: seller.userId?.email,
    phone: seller.userId?.phone,
    businessName: seller.businessName,
    status: seller.status,
    currentMallId: seller.mallId?.toString(),
    request: {
      mallId:
        seller.mallRequest.mallId?._id?.toString() ||
        seller.mallRequest.mallId?.toString(),
      mallName: seller.mallRequest.mallId?.name,
      mallUnit: seller.mallRequest.mallUnit,
      mallFloor: seller.mallRequest.mallFloor,
      message: seller.mallRequest.message,
      status: seller.mallRequest.status,
      requestedAt: seller.mallRequest.requestedAt,
    },
  }));
}

export async function createMall(data: any, adminId?: string) {
  const baseSlug = slugify(data.name);
  let slug = baseSlug;
  let suffix = 1;

  while (await Mall.exists({ slug })) {
    suffix += 1;
    slug = `${baseSlug}-${suffix}`;
  }

  const mall = await Mall.create({
    ...data,
    slug,
    totalStores: data.totalStores || 0,
    reviewCount: data.reviewCount || 0,
    status: data.status || "APPROVED",
    isActive: data.isActive ?? true,
  });

  if (adminId) {
    await recordAdminMutation(adminId, "CREATE", "Mall", mall._id.toString(), {
      after: plainDoc(mall),
    });
  }

  return mall;
}

export async function updateMall(mallId: string, data: any, adminId?: string) {
  const before = await Mall.findById(mallId).lean();
  const update: any = { $set: data };
  if (data.isFeatured === false) {
    delete update.$set.featuredRank;
    update.$unset = { featuredRank: 1 };
  }

  const mall = await Mall.findByIdAndUpdate(mallId, update, {
    returnDocument: "after",
  });
  if (!mall) throw new ApiError(404, "Mall not found");

  if (
    data.logoImagePublicId &&
    before?.logoImagePublicId &&
    before.logoImagePublicId !== data.logoImagePublicId
  ) {
    await deleteFromImageKit(before.logoImagePublicId);
  }
  if (
    data.coverImagePublicId &&
    before?.coverImagePublicId &&
    before.coverImagePublicId !== data.coverImagePublicId
  ) {
    await deleteFromImageKit(before.coverImagePublicId);
  }

  if (adminId) {
    await recordAdminMutation(adminId, "UPDATE", "Mall", mallId, {
      before,
      after: plainDoc(mall),
    });
  }
  return mall;
}

export async function deleteMall(mallId: string, adminId?: string) {
  const mall = await Mall.findByIdAndUpdate(
    mallId,
    { $set: { isActive: false } },
    { returnDocument: "after" },
  );
  if (!mall) throw new ApiError(404, "Mall not found");
  if (adminId) {
    await recordAdminMutation(adminId, "DEACTIVATE", "Mall", mallId, {
      after: plainDoc(mall),
      severity: "WARNING",
    });
  }
  return mall;
}

export async function assignSellerToMall(
  userId: string,
  data: any,
  adminId?: string,
) {
  if (data.mallId) {
    const mall = await Mall.findOne({
      _id: data.mallId,
      isActive: true,
      $or: [{ status: "APPROVED" }, { status: { $exists: false } }],
    }).lean();
    if (!mall) throw new ApiError(404, "Mall not found");
  }

  const set: any = {};
  const unset: any = {};

  if (data.mallId === null) {
    unset.mallId = 1;
    unset.mallUnit = 1;
    unset.mallFloor = 1;
    unset.mallRequest = 1;
  } else if (data.mallId) {
    set.mallId = new Types.ObjectId(data.mallId);
    unset.mallRequest = 1;
  }

  if (data.mallId !== null) {
    if (data.mallUnit !== undefined) set.mallUnit = data.mallUnit;
    if (data.mallFloor !== undefined) set.mallFloor = data.mallFloor;
  }

  const update: any = {};
  if (Object.keys(set).length) update.$set = set;
  if (Object.keys(unset).length) update.$unset = unset;

  const before = await Seller.findOne({ userId }).lean();
  const seller = await Seller.findOneAndUpdate({ userId }, update, {
    returnDocument: "after",
  }).populate("mallId", "name slug address.city isActive");

  if (!seller) throw new ApiError(404, "Seller profile not found");
  if (adminId) {
    await recordAdminMutation(
      adminId,
      "ASSIGN_SELLER_MALL",
      "Seller",
      seller._id.toString(),
      {
        before,
        after: plainDoc(seller),
        metadata: { userId, mallId: data.mallId },
      },
    );
  }
  return seller;
}

export async function reviewMallRequest(
  userId: string,
  adminId: string,
  data: any,
) {
  const seller = await Seller.findOne({ userId }).populate(
    "mallRequest.mallId",
    "name slug address.city isActive",
  );
  if (!seller) throw new ApiError(404, "Seller profile not found");
  if (seller.mallRequest?.status !== "PENDING") {
    throw new ApiError(400, "No pending mall request found for this seller");
  }
  const before = plainDoc(seller);

  if (data.status === "APPROVED") {
    const requestedMallId =
      seller.mallRequest.mallId?._id || seller.mallRequest.mallId;
    const mall = await Mall.findOne({
      _id: requestedMallId,
      isActive: true,
    }).lean();
    if (!mall) throw new ApiError(404, "Requested active mall not found");

    seller.mallId = requestedMallId;
    seller.mallUnit = seller.mallRequest.mallUnit;
    seller.mallFloor = seller.mallRequest.mallFloor;
  }

  seller.mallRequest.status = data.status;
  seller.mallRequest.reviewedBy = new Types.ObjectId(adminId);
  seller.mallRequest.reviewedAt = new Date();
  seller.mallRequest.rejectionReason =
    data.status === "REJECTED" ? data.reason : undefined;

  await seller.save();
  await seller.populate("mallId", "name slug address.city isActive");
  await recordAdminMutation(
    adminId,
    "REVIEW_SELLER_MALL_REQUEST",
    "Seller",
    seller._id.toString(),
    {
      before,
      after: plainDoc(seller),
      metadata: { userId, status: data.status, reason: data.reason },
    },
  );
  return seller;
}

export async function listMallCreationRequests() {
  return await Mall.find({ status: "PENDING" })
    .populate("requestedBy", "fullName email phone")
    .sort({ createdAt: -1 })
    .lean();
}

export async function reviewMallCreationRequest(
  mallId: string,
  adminId: string,
  data: any,
) {
  const mall = await Mall.findById(mallId);
  if (!mall) throw new ApiError(404, "Mall request not found");
  if (mall.status !== "PENDING") {
    throw new ApiError(400, "Mall request has already been reviewed");
  }
  const before = plainDoc(mall);

  mall.status = data.status;
  mall.reviewedBy = new Types.ObjectId(adminId);
  mall.reviewedAt = new Date();
  mall.rejectionReason = data.status === "REJECTED" ? data.reason : undefined;
  mall.isActive = data.status === "APPROVED";

  if (data.status === "APPROVED" && mall.requestedBy) {
    const seller = await Seller.findOne({ userId: mall.requestedBy });
    if (seller) {
      seller.mallId = mall._id;
      seller.mallUnit = mall.request?.mallUnit;
      seller.mallFloor = mall.request?.mallFloor;
      await seller.save();
    }
  }

  await mall.save();
  await mall.populate("requestedBy", "fullName email phone");
  await recordAdminMutation(
    adminId,
    "REVIEW_MALL_CREATION",
    "Mall",
    mall._id.toString(),
    {
      before,
      after: plainDoc(mall),
      metadata: { status: data.status, reason: data.reason },
    },
  );
  return mall;
}

export async function listPayoutMethods(query: any = {}) {
  const sellerFilter: any = {};
  const deliveryFilter: any = {};
  if (query.status) {
    sellerFilter["payoutMethods.status"] = query.status;
    deliveryFilter["payoutMethods.status"] = query.status;
  }

  const [sellers, riders] = await Promise.all([
    Seller.find(sellerFilter)
      .populate("userId", "fullName email phone")
      .sort({ updatedAt: -1 })
      .lean(),
    DeliveryBoy.find(deliveryFilter)
      .populate("userId", "fullName email phone")
      .sort({ updatedAt: -1 })
      .lean(),
  ]);

  const sellerMethods = sellers.flatMap((seller: any) =>
    (seller.payoutMethods || [])
      .filter((method: any) => !query.status || method.status === query.status)
      .map((method: any) => ({
        _id: method._id?.toString(),
        partnerType: "SELLER",
        partnerId: seller.userId?._id?.toString() || seller.userId?.toString(),
        sellerId: seller.userId?._id?.toString() || seller.userId?.toString(),
        sellerProfileId: seller._id?.toString(),
        sellerName: seller.userId?.fullName,
        sellerEmail: seller.userId?.email,
        businessName: seller.businessName,
        type: method.type,
        label: method.label,
        status: method.status,
        isDefault: !!method.isDefault,
        bank: method.bank,
        upi: method.upi,
        paypal: method.paypal,
        stripeConnect: method.stripeConnect,
        rejectionReason: method.rejectionReason,
        createdAt: method.createdAt,
        verifiedAt: method.verifiedAt,
      })),
  );

  const riderMethods = riders.flatMap((rider: any) =>
    (rider.payoutMethods || [])
      .filter((method: any) => !query.status || method.status === query.status)
      .map((method: any) => ({
        _id: method._id?.toString(),
        partnerType: "DELIVERY",
        partnerId: rider.userId?._id?.toString() || rider.userId?.toString(),
        deliveryId: rider.userId?._id?.toString() || rider.userId?.toString(),
        deliveryProfileId: rider._id?.toString(),
        riderName: rider.userId?.fullName,
        riderEmail: rider.userId?.email,
        vehicleNumber: rider.vehicleNumber,
        type: method.type,
        label: method.label,
        status: method.status,
        isDefault: !!method.isDefault,
        bank: method.bank,
        upi: method.upi,
        rejectionReason: method.rejectionReason,
        createdAt: method.createdAt,
        verifiedAt: method.verifiedAt,
      })),
  );

  return [...sellerMethods, ...riderMethods].sort(
    (a: any, b: any) =>
      new Date(b.createdAt || 0).getTime() -
      new Date(a.createdAt || 0).getTime(),
  );
}

export async function reviewPayoutMethod(
  userId: string,
  methodId: string,
  adminId: string,
  data: any,
) {
  const seller = await Seller.findOne({ userId });
  if (!seller) throw new ApiError(404, "Seller profile not found");
  const before = plainDoc(seller);

  const method = seller.payoutMethods.id(methodId);
  if (!method) throw new ApiError(404, "Payout method not found");

  method.status = data.status;
  method.verifiedBy = new Types.ObjectId(adminId);
  method.verifiedAt = new Date();
  method.rejectionReason = data.status === "REJECTED" ? data.reason : undefined;

  if (
    data.status === "VERIFIED" &&
    !seller.payoutMethods.some(
      (item: any) => item.isDefault && item._id.toString() !== methodId,
    )
  ) {
    method.isDefault = true;
  }

  await seller.save();
  await recordAdminMutation(
    adminId,
    "REVIEW_PAYOUT_METHOD",
    "SellerPayoutMethod",
    methodId,
    {
      before,
      after: plainDoc(method),
      metadata: { userId, status: data.status, reason: data.reason },
    },
  );
  return method;
}

export async function reviewDeliveryPayoutMethod(
  userId: string,
  methodId: string,
  adminId: string,
  data: any,
) {
  const rider: any = await DeliveryBoy.findOne({ userId });
  if (!rider) throw new ApiError(404, "Delivery profile not found");
  const before = plainDoc(rider);

  const method = rider.payoutMethods.id(methodId);
  if (!method) throw new ApiError(404, "Payout method not found");

  method.status = data.status;
  method.verifiedBy = new Types.ObjectId(adminId);
  method.verifiedAt = new Date();
  method.rejectionReason = data.status === "REJECTED" ? data.reason : undefined;

  if (
    data.status === "VERIFIED" &&
    !rider.payoutMethods.some(
      (item: any) => item.isDefault && item._id.toString() !== methodId,
    )
  ) {
    method.isDefault = true;
  }

  await rider.save();
  await recordAdminMutation(
    adminId,
    "REVIEW_DELIVERY_PAYOUT_METHOD",
    "DeliveryPayoutMethod",
    methodId,
    {
      before,
      after: plainDoc(method),
      metadata: { userId, status: data.status, reason: data.reason },
    },
  );
  return method;
}

export async function listSellerSubmissions(query: any = {}) {
  const types = query.type ? [query.type] : Object.keys(submissionModels);
  const { page, limit, skip } = listOptions(query);
  const status = query.status || "PENDING_REVIEW";
  const result: Record<string, any> = {};

  for (const type of types) {
    const model = submissionModels[type];
    if (!model) throw new ApiError(400, "Invalid seller submission type");

    const statusField =
      type === "categoryRequests" ? "status" : "approvalStatus";
    const filter: any = {};
    if (type !== "categoryRequests") filter.scope = "SELLER";
    if (status !== "ALL") filter[statusField] = status;

    const [data, total] = await Promise.all([
      model
        .find(filter)
        .populate("sellerId", "fullName email phone")
        .populate("storeId", "name")
        .sort({ createdAt: -1 })
        .skip(query.type ? skip : 0)
        .limit(query.type ? limit : 10)
        .lean(),
      model.countDocuments(filter),
    ]);

    result[type] = {
      data,
      total,
      page: query.type ? page : 1,
      limit: query.type ? limit : 10,
      totalPages: Math.ceil(total / (query.type ? limit : 10)),
    };
  }

  return query.type ? result[query.type] : result;
}

export async function reviewSellerSubmission(
  type: string,
  id: string,
  adminId: string,
  data: any,
) {
  const model = submissionModels[type];
  if (!model) throw new ApiError(400, "Invalid seller submission type");

  if (type === "categoryRequests") {
    const request = await SellerCategoryRequest.findById(id);
    if (!request) throw new ApiError(404, "Category request not found");
    if (request.status !== "PENDING") {
      throw new ApiError(400, "Category request has already been reviewed");
    }

    request.status = data.status;
    request.reviewedBy = new Types.ObjectId(adminId);
    request.reviewedAt = new Date();
    request.rejectionReason =
      data.status === "REJECTED" ? data.reason : undefined;

    if (data.status === "APPROVED" && request.storeId) {
      const store = await Store.findById(request.storeId);
      if (store) {
        const categoryConfig = {
          primaryCategory: request.requestedPrimaryCategory,
          subcategories: request.requestedSubcategories || [],
          assignedByAdmin: true,
        };
        const setup = buildStoreSetupStatus(
          mergeStoreForSetup(store, { categoryConfig }),
        );
        store.categoryConfig = categoryConfig;
        store.isSetupComplete = setup.isComplete;
        store.setupMissingFields = setup.missingFields;
        store.setupCompletedAt = setup.isComplete
          ? store.setupCompletedAt || new Date()
          : undefined;
        await store.save();
      }
    }

    await request.save();
    await notificationForSubmission(
      request.sellerId,
      "category request",
      data.status,
      request._id.toString(),
      data.reason,
    );
    await recordAdminMutation(
      adminId,
      "REVIEW_SELLER_SUBMISSION",
      "SellerCategoryRequest",
      request._id.toString(),
      {
        after: plainDoc(request),
        metadata: { status: data.status, reason: data.reason },
      },
    );
    return request;
  }

  const submission = await model.findOne({ _id: id, scope: "SELLER" });
  if (!submission) throw new ApiError(404, "Seller submission not found");
  const before = plainDoc(submission);

  submission.approvalStatus = data.status;
  submission.reviewedBy = new Types.ObjectId(adminId);
  submission.reviewedAt = new Date();
  submission.rejectionReason =
    data.status === "REJECTED" ? data.reason : undefined;
  submission.isActive = data.status === "APPROVED";

  if (type === "banners" && data.status === "APPROVED") {
    submission.placement = data.placement || submission.placement || "home_top";
    submission.priority =
      data.priority !== undefined
        ? Number(data.priority)
        : submission.priority || 0;
    if (data.startDate) submission.startDate = new Date(data.startDate);
    if (data.endDate) submission.endDate = new Date(data.endDate);
  }

  await submission.save();
  await notificationForSubmission(
    submission.sellerId,
    type,
    data.status,
    submission._id.toString(),
    data.reason,
  );
  await recordAdminMutation(
    adminId,
    "REVIEW_SELLER_SUBMISSION",
    type,
    submission._id.toString(),
    {
      before,
      after: plainDoc(submission),
      metadata: { status: data.status, reason: data.reason },
    },
  );
  return submission;
}

export async function updatePayoutStatus(
  payoutId: string,
  adminId: string,
  data: any,
) {
  const payout = await AdminPayout.findById(payoutId);
  if (!payout) throw new ApiError(404, "Payout not found");

  const previousStatus = payout.status;
  const before = plainDoc(payout);
  payout.status = data.status;
  payout.referenceId = data.referenceId ?? payout.referenceId;
  payout.note = data.note ?? payout.note;
  payout.processedBy = new Types.ObjectId(adminId);
  payout.processedAt = ["PAID", "FAILED"].includes(data.status)
    ? new Date()
    : payout.processedAt;

  if (payout.partnerType === "SELLER") {
    const seller = await Seller.findOne({ userId: payout.partnerId });
    if (seller) {
      applyPayoutStatusWalletTransition(
        walletOf(seller),
        payout.amount,
        previousStatus,
        data.status,
      );
      await seller.save();
    }
  }

  if (payout.partnerType === "DELIVERY") {
    const rider = await DeliveryBoy.findOne({ userId: payout.partnerId });
    if (rider) {
      applyPayoutStatusWalletTransition(
        walletOf(rider),
        payout.amount,
        previousStatus,
        data.status,
      );
      await rider.save();
    }
  }

  await payout.save();
  await recordAdminMutation(
    adminId,
    "UPDATE_PAYOUT_STATUS",
    "AdminPayout",
    payout._id.toString(),
    {
      before,
      after: plainDoc(payout),
      metadata: { previousStatus, status: data.status },
    },
  );
  return await payout.populate("partnerId", "fullName email");
}
