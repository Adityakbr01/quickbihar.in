import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  Clock,
  MapPin,
  Share2,
  UtensilsCrossed,
  XCircle,
} from "lucide-react";
import dayjs from "dayjs";
import { useNavigate } from "react-router-dom";
import * as Haptics from "@/lib/haptics";
import { APP_CURRENCY } from "@/src/constants";
import { SocketEvents } from "@/src/constants/socketEvents";
import { socketClient } from "@/src/lib/socket";
import { goBack, useRouteParams } from "@/src/utils/navigation";
import {
  cancelSubOrderRequest,
  getOrderByIdRequest,
} from "@/src/features/common/order/api/order.api";
import { filterOrderItemsByModule } from "@/src/features/common/order/lib/orderModule";
import { useFoodColors } from "../hooks/useFoodColors";

const FOOD_TIMELINE = [
  { key: "CONFIRMED", title: "Order Sent to Kitchen", sub: "Waiting for kitchen confirmation" },
  { key: "PROCESSING", title: "Kitchen Is Cooking", sub: "Preparing your hot food fresh" },
  { key: "PACKED", title: "Packed & Sealed", sub: "Hygienic container sealed for pickup" },
  { key: "IN_TRANSIT", title: "Rider Out for Delivery", sub: "Hot meal on the way" },
  { key: "DELIVERED", title: "Delivered", sub: "Enjoy your meal!" },
];

export default function FoodOrderDetailScreen() {
  const colors = useFoodColors();
  const navigate = useNavigate();
  const params = useRouteParams<{ id?: string; orderId?: string }>();
  const orderId = String(params.id || params.orderId || "");

  const [order, setOrder] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const loadOrder = async () => {
    if (!orderId) return;
    try {
      setIsLoading(true);
      const res = await getOrderByIdRequest(orderId);
      setOrder(res?.data || null);
    } catch {
      setOrder(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadOrder();
    socketClient.on(SocketEvents.ORDER_STATUS_UPDATE, (data) => {
      if (data?.orderId === orderId) {
        void loadOrder();
      }
    });
    return () => {
      socketClient.off(SocketEvents.ORDER_STATUS_UPDATE);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  const foodItems = useMemo(
    () => filterOrderItemsByModule(order?.items, "food"),
    [order],
  );

  const activeStep = useMemo(() => {
    const s = String(order?.status || "").toUpperCase();
    if (s === "DELIVERED") return 4;
    if (s === "IN_TRANSIT" || s === "PICKED_UP" || s === "NEAR_CUSTOMER") return 3;
    if (s === "PACKED" || s === "READY_FOR_PICKUP" || s === "RIDER_ASSIGNED") return 2;
    if (s === "PROCESSING") return 1;
    return 0;
  }, [order?.status]);

  const handleCancelSubOrder = async (subOrderId: string) => {
    const reason = window.prompt("Please enter a quick reason for cancelling:");
    if (!reason || !reason.trim()) return;
    try {
      setCancellingId(subOrderId);
      await cancelSubOrderRequest(subOrderId, reason.trim());
      await loadOrder();
    } catch (err: any) {
      window.alert(err?.response?.data?.message || "Unable to cancel at this stage.");
    } finally {
      setCancellingId(null);
    }
  };

  const handleShare = async () => {
    if (!order) return;
    const text = `QuickBihar Food Receipt #${order.orderId} · Total ${APP_CURRENCY}${order.payableAmount}`;
    try {
      if (navigator.share) await navigator.share({ title: `Order #${order.orderId}`, text });
      else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        window.alert("Receipt copied!");
      }
    } catch {}
  };

  return (
    <div
      className="min-h-screen pb-24"
      style={{ backgroundColor: colors.background }}
    >
      <div className="mx-auto max-w-[840px] px-4 py-5 md:px-6 md:py-7">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => goBack(navigate, "/food/orders")}
              aria-label="Back to Food orders"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border"
              style={{
                borderColor: colors.border,
                backgroundColor: colors.surface,
                color: colors.ink,
              }}
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <h1 className="text-lg font-black tracking-tight sm:text-xl" style={{ color: colors.ink }}>
                {order ? `Order #${order.orderId}` : "Order Status"}
              </h1>
              {order && (
                <p className="text-xs" style={{ color: colors.mutedText }}>
                  Placed {dayjs(order.createdAt).format("DD MMM YYYY, hh:mm A")}
                </p>
              )}
            </div>
          </div>

          {order && (
            <button
              type="button"
              onClick={() => void handleShare()}
              aria-label="Share order"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border"
              style={{
                borderColor: colors.border,
                backgroundColor: colors.surface,
                color: colors.ink,
              }}
            >
              <Share2 size={15} />
            </button>
          )}
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {[0, 1].map((n) => (
              <div
                key={n}
                className="h-44 animate-pulse rounded-2xl border"
                style={{ backgroundColor: colors.cardMuted, borderColor: colors.border }}
              />
            ))}
          </div>
        ) : !order ? (
          <div
            className="rounded-2xl border p-10 text-center"
            style={{ backgroundColor: colors.surface, borderColor: colors.border }}
          >
            <p className="text-sm font-bold" style={{ color: colors.ink }}>
              Order not found
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {/* Timeline */}
            <div
              className="rounded-2xl border p-4 sm:p-5"
              style={{ backgroundColor: colors.surface, borderColor: colors.border }}
            >
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: colors.ink }}>
                  Live Kitchen &amp; Delivery Status
                </h2>
                {order.estimatedPrepMinutes > 0 && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                    style={{ backgroundColor: colors.orangeTint, color: colors.orange }}
                  >
                    <Clock size={11} /> ~{order.estimatedPrepMinutes}m prep
                  </span>
                )}
              </div>

              <div className="flex flex-col">
                {FOOD_TIMELINE.map((step, idx) => {
                  const done = idx <= activeStep;
                  return (
                    <div key={step.key} className="flex gap-3">
                      <div className="flex flex-col items-center">
                        <span
                          className="flex h-5 w-5 items-center justify-center rounded-full border"
                          style={{
                            backgroundColor: done ? colors.vegGreen : colors.surface,
                            borderColor: done ? colors.vegGreen : colors.borderStrong,
                            color: "#FFFFFF",
                          }}
                        >
                          {done && <Check size={11} />}
                        </span>
                        {idx < FOOD_TIMELINE.length - 1 && (
                          <div
                            className="my-1 h-7 w-0.5"
                            style={{
                              backgroundColor:
                                idx < activeStep ? colors.vegGreen : colors.border,
                            }}
                          />
                        )}
                      </div>
                      <div className="pb-4">
                        <p
                          className="text-xs font-extrabold"
                          style={{ color: done ? colors.ink : colors.mutedText }}
                        >
                          {step.title}
                        </p>
                        <p className="text-[11px]" style={{ color: colors.mutedText }}>
                          {step.sub}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sub-Order Kitchen Breakdown (OTP, Cancel before prep, Packaging) */}
            {Array.isArray(order.subOrders) &&
              order.subOrders.map((sub: any) => {
                const canCancel = [
                  "PENDING",
                  "PENDING_SELLER_CONFIRMATION",
                  "CONFIRMED",
                ].includes(String(sub.status || "").toUpperCase());
                return (
                  <div
                    key={sub._id || sub.subOrderId}
                    className="rounded-2xl border p-4"
                    style={{ backgroundColor: colors.surface, borderColor: colors.border }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-black" style={{ color: colors.ink }}>
                          Packet #{sub.subOrderId}
                        </p>
                        <p className="text-[11px]" style={{ color: colors.mutedText }}>
                          Status: {String(sub.status || "").replace(/_/g, " ")}
                          {sub.estimatedPrepMinutes > 0
                            ? ` · Prep ~${sub.estimatedPrepMinutes}m`
                            : ""}
                        </p>
                      </div>
                      {canCancel && (
                        <button
                          type="button"
                          disabled={cancellingId === sub._id}
                          onClick={() => void handleCancelSubOrder(sub._id)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold"
                          style={{ borderColor: `${colors.danger}66`, color: colors.danger }}
                        >
                          <XCircle size={13} />
                          Cancel Request
                        </button>
                      )}
                    </div>
                    {sub.delivery?.deliveryOtp && (
                      <div
                        className="mt-3 flex items-center justify-between rounded-xl border px-3 py-2 text-xs"
                        style={{
                          backgroundColor: colors.orangeTint,
                          borderColor: `${colors.orange}44`,
                        }}
                      >
                        <span className="font-bold" style={{ color: colors.ink }}>
                          Share Delivery OTP with Rider
                        </span>
                        <span className="font-mono text-sm font-black" style={{ color: colors.primary }}>
                          {sub.delivery.deliveryOtp}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}

            {/* Dishes List */}
            <div
              className="rounded-2xl border p-4 sm:p-5"
              style={{ backgroundColor: colors.surface, borderColor: colors.border }}
            >
              <h2 className="mb-3 text-xs font-extrabold uppercase tracking-wider" style={{ color: colors.ink }}>
                Dishes Ordered ({foodItems.length || order.items?.length || 0})
              </h2>
              <div className="divide-y" style={{ borderColor: colors.border }}>
                {(foodItems.length > 0 ? foodItems : order.items || []).map(
                  (it: any, idx: number) => (
                    <button
                      key={it.sku || idx}
                      type="button"
                      onClick={() => {
                        const prodId =
                          typeof it.productId === "object"
                            ? it.productId?.slug || it.productId?._id
                            : it.productId;
                        if (prodId) {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                          navigate(`/food/dish/${prodId}`);
                        }
                      }}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 py-3 text-left first:pt-1 last:pb-1"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                          style={{ backgroundColor: colors.orangeTint }}
                        >
                          <UtensilsCrossed size={16} color={colors.orange} />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold" style={{ color: colors.ink }}>
                            {it.title || it.productTitle || "Dish"}
                          </p>
                          <p className="text-[11px]" style={{ color: colors.mutedText }}>
                            Qty {it.quantity || 1}
                            {it.size ? ` · ${it.size}` : ""}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-extrabold" style={{ color: colors.ink }}>
                        {APP_CURRENCY}
                        {((it.price || 0) * (it.quantity || 1)).toLocaleString("en-IN")}
                      </span>
                    </button>
                  ),
                )}
              </div>
            </div>

            {/* Address & Bill */}
            <div
              className="rounded-2xl border p-4 sm:p-5 text-xs"
              style={{ backgroundColor: colors.surface, borderColor: colors.border }}
            >
              {order.shippingAddress && (
                <div className="mb-3 flex items-start gap-2 border-b pb-3" style={{ borderColor: colors.border }}>
                  <MapPin size={15} color={colors.primary} className="mt-0.5 shrink-0" />
                  <div>
                    <p className="font-bold" style={{ color: colors.ink }}>
                      {order.shippingAddress.fullName} ({order.shippingAddress.phone})
                    </p>
                    <p style={{ color: colors.mutedText }}>
                      {order.shippingAddress.street}, {order.shippingAddress.city} –{" "}
                      {order.shippingAddress.pincode}
                    </p>
                  </div>
                </div>
              )}
              <div className="flex flex-col gap-1.5 text-xs">
                <div className="flex justify-between">
                  <span style={{ color: colors.mutedText }}>Subtotal</span>
                  <span style={{ color: colors.ink }}>
                    {APP_CURRENCY}
                    {Number(order.totalAmount || order.payableAmount || 0).toLocaleString("en-IN")}
                  </span>
                </div>
                {Number(order.packagingFee || 0) > 0 && (
                  <div className="flex justify-between">
                    <span style={{ color: colors.mutedText }}>Packaging Fee</span>
                    <span style={{ color: colors.ink }}>
                      {APP_CURRENCY}
                      {Number(order.packagingFee).toLocaleString("en-IN")}
                    </span>
                  </div>
                )}
                {Number(order.shippingFee || 0) > 0 && (
                  <div className="flex justify-between">
                    <span style={{ color: colors.mutedText }}>Delivery Fee</span>
                    <span style={{ color: colors.ink }}>
                      {APP_CURRENCY}
                      {Number(order.shippingFee).toLocaleString("en-IN")}
                    </span>
                  </div>
                )}
                <div className="mt-1 flex justify-between border-t pt-2 text-sm font-black" style={{ borderColor: colors.border, color: colors.ink }}>
                  <span>Total {order.paymentMethod === "COD" ? "(COD)" : "Paid"}</span>
                  <span>
                    {APP_CURRENCY}
                    {Number(order.payableAmount || 0).toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
