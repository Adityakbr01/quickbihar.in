import { describe, expect, it } from "bun:test";
import { Types } from "mongoose";
import { CART_MODULES } from "../modules/common/cart/cart.model";
import { moduleFromVertical } from "../modules/common/cart/cart.service";
import { Banner } from "../modules/common/banner/banner.model";
import { findActiveBanners } from "../modules/common/banner/banner.dao";
import { Category } from "../modules/common/category/category.model";
import { findActive as findActiveCategories } from "../modules/common/category/category.dao";
import { Order } from "../modules/common/order/order.model";
import { orderDAO } from "../modules/common/order/order.dao";
import { SubOrder, SubOrderStatus } from "../modules/common/order/subOrder.model";
import { SubOrderService } from "../modules/common/order/subOrder.service";

describe("Food Vertical Backend Parity & Isolation", () => {
  it("maps verticals to isolated CartModule buckets including food", () => {
    expect(CART_MODULES).toContain("food");
    expect(moduleFromVertical("FOOD")).toBe("food");
    expect(moduleFromVertical("JEWELERY")).toBe("jewelery");
    expect(moduleFromVertical("CLOTHING")).toBe("clothing");
    expect(moduleFromVertical(undefined)).toBe("clothing");
  });

  it("scopes public banners and categories cleanly to vertical + GLOBAL", async () => {
    let capturedBannerQuery: any = null;
    const bannerModel = Banner as any;
    const origBannerFind = bannerModel.find;
    bannerModel.find = (q: any) => {
      capturedBannerQuery = q;
      return { sort: async () => [] };
    };

    let capturedCatQuery: any = null;
    const catModel = Category as any;
    const origCatFind = catModel.find;
    catModel.find = (q: any) => {
      capturedCatQuery = q;
      return { sort: async () => [] };
    };

    try {
      await findActiveBanners({ vertical: "FOOD", placement: "home_top" });
      expect(capturedBannerQuery.placement).toBe("home_top");
      expect(capturedBannerQuery.$and).toContainEqual({
        $or: [{ vertical: "FOOD" }, { vertical: "GLOBAL" }],
      });

      await findActiveCategories({ vertical: "FOOD" });
      expect(capturedCatQuery.$or).toEqual([
        { vertical: "FOOD" },
        { vertical: "GLOBAL" },
      ]);
    } finally {
      bannerModel.find = origBannerFind;
      catModel.find = origCatFind;
    }
  });

  it("strictly separates FOOD, CLOTHING, and JEWELERY orders in OrderDAO.findByUserId", async () => {
    const sampleOrders = [
      { _id: "1", vertical: "CLOTHING", items: [{ vertical: "CLOTHING" }] },
      { _id: "2", vertical: "FOOD", items: [{ vertical: "FOOD" }] },
      { _id: "3", vertical: "JEWELERY", items: [{ vertical: "JEWELERY" }] },
    ];
    const orderModel = Order as any;
    const origOrderFind = orderModel.find;
    orderModel.find = () => ({
      populate: () => ({
        sort: async () => sampleOrders,
      }),
    });

    try {
      const foodOrders = await orderDAO.findByUserId("u1", { vertical: "FOOD" });
      const clothingOrders = await orderDAO.findByUserId("u1", { vertical: "CLOTHING" });
      const jeweleryOrders = await orderDAO.findByUserId("u1", { vertical: "JEWELERY" });

      expect(foodOrders.map((o: any) => o._id)).toEqual(["2"]);
      expect(clothingOrders.map((o: any) => o._id)).toEqual(["1"]);
      expect(jeweleryOrders.map((o: any) => o._id)).toEqual(["3"]);
    } finally {
      orderModel.find = origOrderFind;
    }
  });

  it("blocks self-serve return requests on perishable FOOD sub-orders", async () => {
    const subOrderModel = SubOrder as any;
    const origFindOne = subOrderModel.findOne;
    const userId = new Types.ObjectId().toString();
    subOrderModel.findOne = () => ({
      populate: async () => ({
        _id: new Types.ObjectId(),
        subOrderId: "QB-1-S1",
        vertical: "FOOD",
        status: SubOrderStatus.DELIVERED,
        packageDetails: { isPerishable: true },
        parentOrderId: { userId },
      }),
    });

    try {
      await expect(
        SubOrderService.customerRequestReturn("QB-1-S1", userId, "Cold food"),
      ).rejects.toThrow("Fresh food orders are perishable and cannot be returned");
    } finally {
      subOrderModel.findOne = origFindOne;
    }
  });
});
