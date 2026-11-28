import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Clock,
  RefreshCw,
  UtensilsCrossed,
} from "lucide-react";
import dayjs from "dayjs";
import { useNavigate } from "react-router-dom";
import * as Haptics from "@/lib/haptics";
import { APP_CURRENCY } from "@/src/constants";
import { goBack } from "@/src/utils/navigation";
import { getMyOrdersRequest } from "@/src/features/common/order/api/order.api";
import { orderHasModule } from "@/src/features/common/order/lib/orderModule";
import { useAuthStore } from "@/src/features/common/auth/store/authStore";
import { useFoodColors } from "../hooks/useFoodColors";
import { FoodFloatingTrayBar } from "../components/FoodFloatingTrayBar";

export default function FoodOrdersScreen() {
  const colors = useFoodColors();
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  const [orders, setOrders] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadOrders = async () => {
    try {
      setIsLoading(true);
      const res = await getMyOrdersRequest({ vertical: "FOOD" });
      const list = Array.isArray(res?.data) ? res.data : [];
      setOrders(list.filter((o: any) => orderHasModule(o, "food")));
    } catch {
      setOrders([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isInitialized && !isAuthenticated) {
      navigate("/food/auth/sign-in", {
        replace: true,
        state: { returnTo: "/food/orders" },
      });
      return;
    }
    if (!isAuthenticated) return;
    let cancelled = false;
    getMyOrdersRequest({ vertical: "FOOD" })
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        setOrders(list.filter((o: any) => orderHasModule(o, "food")));
      })
      .catch(() => {
        if (!cancelled) setOrders([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isInitialized, isAuthenticated, navigate]);

  return (
    <div
      className="min-h-screen pb-28 md:pb-24"
      style={{ backgroundColor: colors.background }}
    >
      <div className="mx-auto max-w-[840px] px-4 py-5 md:px-6 md:py-7">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => goBack(navigate, "/food/account")}
              aria-label="Back"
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
              <h1 className="text-xl font-black tracking-tight" style={{ color: colors.ink }}>
                Your Food Orders
              </h1>
              <p className="text-xs" style={{ color: colors.mutedText }}>
                Track live preparation &amp; rider delivery
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadOrders()}
            aria-label="Refresh orders"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border"
            style={{
              borderColor: colors.border,
              backgroundColor: colors.surface,
              color: colors.ink,
            }}
          >
            <RefreshCw size={15} />
          </button>
        </div>

        {isLoading ? (
          <div className="flex flex-col gap-3">
            {[0, 1, 2].map((n) => (
              <div
                key={n}
                className="h-32 animate-pulse rounded-2xl border"
                style={{
                  backgroundColor: colors.cardMuted,
                  borderColor: colors.border,
                }}
              />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center rounded-3xl border px-6 py-16 text-center"
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
            }}
          >
            <UtensilsCrossed size={36} color={colors.orange} className="mb-3" />
            <h2 className="text-base font-extrabold" style={{ color: colors.ink }}>
              No food orders placed yet
            </h2>
            <p className="mt-1 max-w-sm text-xs" style={{ color: colors.mutedText }}>
              Once you order from local kitchens, live prep timers and delivery
              tracking will appear right here.
            </p>
            <button
              type="button"
              onClick={() => navigate("/food")}
              className="mt-5 cursor-pointer rounded-xl px-5 py-2.5 text-sm font-extrabold"
              style={{
                backgroundColor: colors.primary,
                color: colors.onPrimary,
              }}
            >
              Explore Food Menu
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3.5">
            {orders.map((order) => {
              const itemCount = (order.items || []).reduce(
                (s: number, it: any) => s + (it.quantity || 1),
                0,
              );
              const firstTitle =
                order.items?.[0]?.title ||
                order.items?.[0]?.productTitle ||
                "Food Order";
              const isDelivered = order.status === "DELIVERED";
              const isCancelled =
                order.status === "CANCELLED" || order.status === "REJECTED";

              return (
                <button
                  key={order._id || order.orderId}
                  type="button"
                  onClick={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    navigate(`/food/orders/${order.orderId || order._id}`);
                  }}
                  className="flex w-full cursor-pointer flex-col gap-3 rounded-2xl border p-4 text-left transition-all hover:shadow-sm"
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold tracking-wide" style={{ color: colors.ink }}>
                        ORDER #{order.orderId}
                      </p>
                      <p className="mt-0.5 text-[11px]" style={{ color: colors.mutedText }}>
                        {dayjs(order.createdAt).format("DD MMM YYYY, hh:mm A")}
                      </p>
                    </div>
                    <span
                      className="rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase"
                      style={{
                        backgroundColor: isDelivered
                          ? `${colors.vegGreen}1A`
                          : isCancelled
                            ? `${colors.danger}1A`
                            : colors.orangeTint,
                        color: isDelivered
                          ? colors.vegGreen
                          : isCancelled
                            ? colors.danger
                            : colors.orange,
                      }}
                    >
                      {String(order.status || "CONFIRMED").replace(/_/g, " ")}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                      style={{ backgroundColor: colors.orangeTint }}
                    >
                      <UtensilsCrossed size={18} color={colors.orange} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold" style={{ color: colors.ink }}>
                        {firstTitle}
                        {order.items?.length > 1
                          ? ` + ${order.items.length - 1} more`
                          : ""}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px]" style={{ color: colors.mutedText }}>
                        <span>
                          {itemCount} {itemCount === 1 ? "item" : "items"}
                        </span>
                        <span>·</span>
                        <span>
                          {order.paymentMethod === "COD"
                            ? "Cash on Delivery"
                            : "Online Payment"}
                        </span>
                        {order.estimatedPrepMinutes > 0 && (
                          <span className="inline-flex items-center gap-1 font-semibold" style={{ color: colors.orange }}>
                            <Clock size={11} /> ~{order.estimatedPrepMinutes}m prep
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 text-right">
                      <span className="text-sm font-black" style={{ color: colors.ink }}>
                        {APP_CURRENCY}
                        {Number(order.payableAmount || 0).toLocaleString("en-IN")}
                      </span>
                      <ChevronRight size={15} color={colors.mutedText} />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <FoodFloatingTrayBar />
    </div>
  );
}
