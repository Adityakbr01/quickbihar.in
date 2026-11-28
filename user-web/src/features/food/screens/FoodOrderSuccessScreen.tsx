import React, { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Clock, Share2, UtensilsCrossed } from "lucide-react";
import { useNavigate } from "react-router-dom";
import * as Haptics from "@/lib/haptics";
import { useRouteParams } from "@/src/utils/navigation";
import { APP_CURRENCY } from "@/src/constants";
import { getOrderByIdRequest } from "@/src/features/common/order/api/order.api";
import {
  gaItemFromOrderLine,
  trackPurchase,
} from "@/src/analytics/googleAnalytics";
import { useFoodColors } from "../hooks/useFoodColors";

export default function FoodOrderSuccessScreen() {
  const colors = useFoodColors();
  const navigate = useNavigate();
  const { orderId } = useRouteParams<{ orderId?: string }>();
  const [order, setOrder] = useState<any>(null);

  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (!orderId) return;
    getOrderByIdRequest(orderId)
      .then((res) => {
        const placedOrder = res?.data;
        setOrder(placedOrder);
        if (
          placedOrder?.orderId &&
          Array.isArray(placedOrder.items) &&
          placedOrder.items.length > 0
        ) {
          const couponCodes = Array.isArray(placedOrder.couponCodes)
            ? placedOrder.couponCodes.filter(Boolean).join(",")
            : "";
          trackPurchase({
            transactionId: placedOrder.orderId,
            value: placedOrder.payableAmount,
            items: placedOrder.items.map((item: any) =>
              gaItemFromOrderLine(item, "food"),
            ),
            catalog: "food",
            coupon: placedOrder.couponCode || couponCodes || undefined,
            shipping: placedOrder.shippingFee,
            tax: placedOrder.totalTax,
          });
        }
      })
      .catch(() => {});
  }, [orderId]);

  const shareOrder = async () => {
    if (!orderId) return;
    const text = `My QuickBihar Food order #${orderId} is placed!`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `Order #${orderId}`, text });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        window.alert("Order details copied!");
      }
    } catch {}
  };

  return (
    <div
      className="flex min-h-screen items-center justify-center px-4 py-10"
      style={{ backgroundColor: colors.background }}
    >
      <div
        className="w-full max-w-md rounded-3xl border p-6 text-center shadow-lg sm:p-8"
        style={{
          backgroundColor: colors.surface,
          borderColor: colors.border,
        }}
      >
        <div
          className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full"
          style={{ backgroundColor: `${colors.vegGreen}1A`, color: colors.vegGreen }}
        >
          <CheckCircle2 size={36} />
        </div>

        <h1 className="text-2xl font-black tracking-tight" style={{ color: colors.ink }}>
          Order Sent to Kitchen!
        </h1>
        <p className="mt-1.5 text-sm" style={{ color: colors.mutedText }}>
          Order <span className="font-bold" style={{ color: colors.ink }}>#{orderId}</span>{" "}
          has been confirmed and queued for preparation.
        </p>

        {order && (
          <div
            className="mt-5 flex flex-col gap-2 rounded-2xl border p-4 text-left text-xs"
            style={{
              backgroundColor: colors.cardMuted,
              borderColor: colors.border,
            }}
          >
            <div className="flex items-center justify-between">
              <span style={{ color: colors.mutedText }}>Amount</span>
              <span className="font-extrabold" style={{ color: colors.ink }}>
                {APP_CURRENCY}
                {Number(order.payableAmount || 0).toLocaleString("en-IN")}
              </span>
            </div>
            {order.estimatedPrepMinutes > 0 && (
              <div className="flex items-center justify-between">
                <span style={{ color: colors.mutedText }}>Estimated Kitchen Prep</span>
                <span className="inline-flex items-center gap-1 font-bold" style={{ color: colors.orange }}>
                  <Clock size={12} /> ~{order.estimatedPrepMinutes} mins
                </span>
              </div>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          {orderId && (
            <button
              type="button"
              onClick={() => navigate(`/food/orders/${orderId}`, { replace: true })}
              className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl text-sm font-extrabold shadow-sm"
              style={{
                backgroundColor: colors.primary,
                color: colors.onPrimary,
              }}
            >
              Track Live Kitchen Status
              <ArrowRight size={16} />
            </button>
          )}
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={shareOrder}
              className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border text-xs font-bold"
              style={{
                borderColor: colors.border,
                backgroundColor: colors.surface,
                color: colors.ink,
              }}
            >
              <Share2 size={14} />
              Share
            </button>
            <button
              type="button"
              onClick={() => navigate("/food", { replace: true })}
              className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border text-xs font-bold"
              style={{
                borderColor: colors.border,
                backgroundColor: colors.surface,
                color: colors.ink,
              }}
            >
              <UtensilsCrossed size={14} />
              Order More
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
