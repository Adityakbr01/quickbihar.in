import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { goBack, goTo, replaceTo } from "@/src/utils/navigation";
import { ChevronLeft, ChevronRight, Package, ShoppingBag } from "lucide-react";
import * as Haptics from "@/lib/haptics";
import { OrderCardSkeleton } from "../components/OrderCardSkeleton";
import { useTheme } from "@/src/theme/Provider/ThemeProvider";
import { getMyOrdersRequest } from "../api/order.api";
import { orderHasModule } from "../lib/orderModule";
import { socketClient } from "@/src/lib/socket";
import { SocketEvents } from "@/src/constants/socketEvents";
import dayjs from "dayjs";
import { cn } from "@/src/lib/utils";

const OrderListScreen = () => {
  const theme = useTheme() as any;
  const navigate = useNavigate();

  const [orders, setOrders] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchOrders();

    // Listen for status updates in real-time
    console.log(
      "[OrderListScreen] Socket connected:",
      socketClient.isConnected,
    );

    socketClient.on(SocketEvents.ORDER_STATUS_UPDATE, (data) => {
      console.log("[OrderListScreen] Received update event:", data);
      fetchOrders();
    });

    return () => {
      socketClient.off(SocketEvents.ORDER_STATUS_UPDATE);
    };
  }, []);

  const fetchOrders = async () => {
    try {
      setIsLoading(true);
      const response = await getMyOrdersRequest({ vertical: "CLOTHING" });
      // Clothing catalogue shows clothing orders only — jewellery orders
      // live in the jewellery order history.
      setOrders((response.data || []).filter((o: any) => orderHasModule(o, "clothing")));
    } catch (error) {
      console.error("Failed to fetch orders:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status.toUpperCase()) {
      case "PENDING":
      case "PENDING_PAYMENT":
        return "#F59E0B";
      case "CONFIRMED":
      case "PROCESSING":
        return "#10B981";
      case "SHIPPED":
        return "#3B82F6";
      case "DELIVERED":
        return "#8B5CF6";
      case "CANCELLED":
      case "REJECTED":
        return "#EF4444";
      default:
        return theme.secondaryText;
    }
  };

  const renderOrderItem = (item: any) => {
    // Shared module check (vertical/module/jeweleryDetails aware).
    // The list itself is clothing-filtered; jewellery rows route to the
    // jewellery detail screen if they ever appear (e.g. deep links).
    const isJeweleryOrder =
      orderHasModule(item, "jewelery") && !orderHasModule(item, "clothing");
    const isFoodOrder =
      orderHasModule(item, "food") && !orderHasModule(item, "clothing");

    const isItemCod =
      item.paymentInfo?.razorpayOrderId === "COD" ||
      item.paymentMethod === "COD" ||
      Boolean(item.subOrders?.some((s: any) => s.packageDetails?.isCod));

    return (
      <button
        key={item._id}
        type="button"
        onClick={() => {
          const targetId = item.orderId || item._id;
          if (isJeweleryOrder) {
            goTo(navigate, {
              pathname: "/jewelery/orders/[id]" as any,
              params: { id: targetId },
            });
          } else if (isFoodOrder) {
            goTo(navigate, {
              pathname: "/food/orders/[id]" as any,
              params: { id: targetId },
            });
          } else {
            goTo(navigate, {
              pathname: "/order/[id]" as any,
              params: { id: targetId },
            });
          }
        }}
        className="mb-3 block w-full cursor-pointer rounded-2xl border p-4 text-left transition-all hover:border-neutral-400 hover:shadow-sm"
        style={{
          backgroundColor: theme.tertiaryBackground,
          borderColor: theme.border,
        }}
      >
        <div className="mb-3 flex flex-row items-start justify-between gap-2">
          <div>
            <p
              className="text-[15px] font-extrabold tracking-[-0.3px]"
              style={{ color: theme.text }}
            >
              Order #{item.orderId || item._id}
            </p>
            <p
              className="mt-1 text-xs font-medium"
              style={{ color: theme.secondaryText }}
            >
              {dayjs(item.createdAt).format("DD MMM, YYYY")}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <div
              className="rounded-lg px-2.5 py-[5px]"
              style={{ backgroundColor: getStatusColor(item.status) + "15" }}
            >
              <span
                className="text-[10px] font-extrabold tracking-[0.5px] uppercase"
                style={{ color: getStatusColor(item.status) }}
              >
                {item.status.replace("_", " ")}
              </span>
            </div>
            {isItemCod && item.status !== "DELIVERED" && item.status !== "CANCELLED" && (
              <span className="rounded-md border border-amber-500/20 bg-amber-500/10 px-2 py-[2px] text-[10px] font-extrabold tracking-[0.4px] text-amber-600 uppercase">
                COD (Pay on Delivery)
              </span>
            )}
          </div>
        </div>

        {/* Products in this order */}
        <div className="mb-3 space-y-2">
          {item.items?.map((orderItem: any, idx: number) => {
            const prod =
              orderItem?.productId && typeof orderItem.productId === "object"
                ? orderItem.productId
                : null;
            const imgSrc =
              orderItem?.image ||
              prod?.images?.[0]?.url ||
              (typeof prod?.images?.[0] === "string" ? prod?.images?.[0] : null) ||
              prod?.thumbnail ||
              prod?.mainImage;
            const rawProdId =
              prod?.slug || prod?._id || orderItem?.productId || orderItem?._id;
            const prodId = typeof rawProdId === "object" ? rawProdId?._id : rawProdId;
            const prodIdStr = prodId ? String(prodId) : "";

            return (
              <div
                key={idx}
                className="flex flex-row items-center gap-3 rounded-xl border p-2.5 transition-colors hover:opacity-95"
                style={{
                  backgroundColor: theme.background,
                  borderColor: theme.border,
                }}
                onClick={(e) => {
                  if (prodIdStr && prodIdStr !== "[object Object]") {
                    e.stopPropagation();
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    if (isJeweleryOrder) {
                      goTo(navigate, {
                        pathname: "/jewelery/product/[id]" as any,
                        params: { id: prodIdStr },
                      });
                    } else if (isFoodOrder) {
                      goTo(navigate, {
                        pathname: "/food/dish/[id]" as any,
                        params: { id: prodIdStr },
                      });
                    } else {
                      goTo(navigate, {
                        pathname: "/product/[id]" as any,
                        params: { id: prodIdStr },
                      });
                    }
                  }
                }}
              >
                {imgSrc ? (
                  <img
                    src={imgSrc}
                    alt={orderItem?.title || "Product"}
                    className="h-12 w-12 shrink-0 rounded-lg object-cover border"
                    style={{ borderColor: theme.border }}
                    onError={(e) => {
                      (e.currentTarget as HTMLElement).style.display = "none";
                    }}
                  />
                ) : (
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg"
                    style={{ backgroundColor: theme.secondaryBackground }}
                  >
                    <Package size={22} color={theme.primary} />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p
                    className={cn("line-clamp-1 text-[13px] font-bold hover:underline")}
                    style={{ color: theme.text }}
                  >
                    {orderItem?.title || "Product"}
                  </p>
                  <p className="mt-0.5 text-[11px]" style={{ color: theme.secondaryText }}>
                    {orderItem.size && <span>Size: {orderItem.size} • </span>}
                    {orderItem.color && <span>{orderItem.color} • </span>}
                    <span>Qty: {orderItem.quantity || 1}</span>
                    <span className="font-semibold" style={{ color: theme.text }}> · ₹{(orderItem.price || 0).toLocaleString()}</span>
                  </p>
                </div>
                <ChevronRight size={14} color={theme.secondaryText} className="shrink-0" />
              </div>
            );
          })}
        </div>

        <div
          className="flex flex-row items-center justify-between border-t pt-3"
          style={{ borderTopColor: theme.border }}
        >
          <div>
            <p
              className="text-[11px] font-bold tracking-[0.5px] uppercase"
              style={{ color: theme.secondaryText }}
            >
              Total Amount
            </p>
            <p
              className="mt-0.5 text-[17px] font-extrabold"
              style={{ color: theme.text }}
            >
              ₹{item.payableAmount.toLocaleString()}
            </p>
          </div>
          <div className="flex flex-row items-center">
            <div
              className="flex h-9 flex-row items-center gap-1 rounded-full px-3.5"
              style={{ backgroundColor: theme.primary + "18" }}
            >
              <span
                className="text-xs font-extrabold tracking-[0.2px]"
                style={{ color: theme.primary }}
              >
                Details
              </span>
              <ChevronRight size={14} color={theme.primary} />
            </div>
          </div>
        </div>
      </button>
    );
  };

  const renderEmpty = () => (
    <div className="flex flex-1 flex-col items-center justify-center px-8 pb-10">
      <div
        className="mb-[18px] flex h-[110px] w-[110px] items-center justify-center rounded-full"
        style={{ backgroundColor: theme.primary + "15" }}
      >
        <ShoppingBag size={52} color={theme.primary} />
      </div>
      <p
        className="text-center text-xl font-extrabold tracking-[-0.3px]"
        style={{ color: theme.text }}
      >
        No Orders Yet
      </p>
      <p
        className="mt-2 max-w-[320px] text-center text-sm leading-5"
        style={{ color: theme.secondaryText }}
      >
        You haven&apos;t placed any orders yet. Start shopping to see them here!
      </p>
      <button
        type="button"
        onClick={() => replaceTo(navigate, "/(tabs)/clothing/home")}
        className="mt-5 flex h-12 items-center justify-center rounded-full px-6"
        style={{ backgroundColor: theme.primary }}
      >
        <span className="text-sm font-extrabold tracking-[0.3px] text-white">
          Explore Products
        </span>
      </button>
    </div>
  );

  const renderSkeletons = () => (
    <div className="overflow-auto px-4 pt-2 pb-8 md:pb-12">
      {[0, 1, 2, 3].map((i) => (
        <OrderCardSkeleton key={i} />
      ))}
    </div>
  );

  return (
    <>
      <div
        className="flex min-h-screen flex-1 flex-col"
        style={{ backgroundColor: theme.background }}
      >
        {/* Top app bar (same language as Notifications) */}
        <div className="flex flex-row items-center gap-2 px-3 pt-2 pb-3">
          <button
            type="button"
            onClick={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
                () => null,
              );
              goBack(navigate, "/(tabs)/clothing/home");
            }}
            className="flex h-10 w-10 items-center justify-center rounded-full"
            style={{ backgroundColor: theme.secondaryBackground }}
            aria-label="Go back"
          >
            <ChevronLeft size={22} color={theme.text} />
          </button>

          <div className="flex-1 px-1">
            <h2
              className="text-[22px] font-extrabold tracking-[-0.4px]"
              style={{ color: theme.text }}
            >
              My Orders
            </h2>
            <p
              className="mt-0.5 text-xs font-medium"
              style={{ color: theme.secondaryText }}
            >
              {orders.length > 0
                ? `${orders.length} order${orders.length === 1 ? "" : "s"}`
                : "Track and manage your orders"}
            </p>
          </div>

          <div className="w-10" />
        </div>

        {isLoading ? (
          renderSkeletons()
        ) : orders.length === 0 ? (
          renderEmpty()
        ) : (
          <div className="overflow-auto px-4 pt-2 pb-8 md:pb-12">
            {orders.map((item) => renderOrderItem(item))}
          </div>
        )}
      </div>
    </>
  );
};

export default OrderListScreen;
