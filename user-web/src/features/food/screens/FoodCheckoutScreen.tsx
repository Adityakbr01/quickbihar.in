import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  CreditCard,
  DollarSign,
  MapPin,
  ShieldCheck,
  UtensilsCrossed,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import * as Haptics from "@/lib/haptics";
import { APP_CURRENCY } from "@/src/constants";
import { goBack, goTo, replaceTo } from "@/src/utils/navigation";
import { useAuthStore } from "@/src/features/common/auth/store/authStore";
import {
  getAddressesRequest,
  updateAddressRequest,
} from "@/src/features/common/address/api/address.api";
import PhoneOtpSheet from "@/src/features/common/address/components/PhoneOtpSheet";
import {
  filterItemsByModule,
  totalsForItems,
  useCartStore,
} from "@/src/features/common/cart/store/cartStore";
import {
  createOrderRequest,
  quoteOrderRequest,
  verifyPaymentRequest,
  type OrderQuoteData,
} from "@/src/features/common/order/api/order.api";
import { RAZORPAY_CONFIG } from "@/src/features/common/order/config/razorpay.config";
import { openRazorpayCheckout } from "@/src/features/common/order/lib/openRazorpayCheckout";
import IOSAlertDialog, {
  type AlertButton,
} from "@/src/components/ui/IOSAlertDialog";
import { PhoneMissingBanner } from "@/src/features/common/order/components/PhoneMissingBanner";
import { useFoodColors } from "../hooks/useFoodColors";

function hasAddressGps(addr: any): boolean {
  if (!addr) return false;
  const lat = Number(addr.latitude);
  const lng = Number(addr.longitude);
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat !== 0 &&
    lng !== 0
  );
}

export default function FoodCheckoutScreen() {
  const colors = useFoodColors();
  const navigate = useNavigate();

  const { user, isAuthenticated } = useAuthStore();
  const {
    items: allItems,
    appliedCoupon,
    appliedCoupons,
    clearCart,
    fetchShippingConfig,
  } = useCartStore();

  const items = useMemo(
    () => filterItemsByModule(allItems, "food"),
    [allItems],
  );
  const { subtotal } = useMemo(() => totalsForItems(items), [items]);

  const [addresses, setAddresses] = useState<any[]>([]);
  const [selectedAddress, setSelectedAddress] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [quote, setQuote] = useState<OrderQuoteData | null>(null);
  const [isQuoteLoading, setIsQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"ONLINE" | "COD">("ONLINE");
  const [isProcessing, setIsProcessing] = useState(false);
  const [otpSheetVisible, setOtpSheetVisible] = useState(false);

  const [alertConfig, setAlertConfig] = useState<{
    visible: boolean;
    title: string;
    message: string;
    buttons: AlertButton[];
  }>({ visible: false, title: "", message: "", buttons: [] });

  const showAlert = (title: string, message: string, buttons: AlertButton[]) => {
    setAlertConfig({ visible: true, title, message, buttons });
  };

  useEffect(() => {
    void fetchShippingConfig();
  }, [fetchShippingConfig]);

  const loadAddresses = async () => {
    try {
      setIsLoading(true);
      const response = await getAddressesRequest();
      const addrList = response?.data || [];
      setAddresses(addrList);
      const preferred =
        addrList.find((a: any) => a.isDefault && a.isPhoneVerified) ||
        addrList.find((a: any) => a.isPhoneVerified) ||
        addrList.find((a: any) => a.isDefault) ||
        addrList[0];
      setSelectedAddress((prev: any) => {
        if (prev) {
          const fresh = addrList.find((a: any) => a._id === prev._id);
          if (fresh) return fresh;
        }
        return preferred || null;
      });
    } catch {
      setAddresses([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) {
      navigate("/food/auth/sign-in", {
        replace: true,
        state: { returnTo: "/food/checkout" },
      });
      return;
    }
    void loadAddresses();
  }, [isAuthenticated, navigate]);

  const buildOrderData = () => {
    const foodSkus = new Set(items.map((i) => i.sku));
    const foodCoupons = (appliedCoupons || [])
      .filter(
        (c) =>
          !c.appliedItems?.length ||
          c.appliedItems.some((m) => foodSkus.has(m.sku)),
      )
      .map((c) => c.code);

    return {
      items: items.map((item) => ({
        productId:
          typeof item.productId === "object"
            ? (item.productId as any)._id
            : item.productId,
        sku: item.sku,
        quantity: item.quantity,
      })),
      shippingAddress: {
        fullName: selectedAddress.fullName,
        phone: selectedAddress.phone,
        street: selectedAddress.street,
        city: selectedAddress.city,
        state: selectedAddress.state,
        pincode: selectedAddress.pincode,
        landmark: selectedAddress.landmark,
        latitude: Number(selectedAddress.latitude),
        longitude: Number(selectedAddress.longitude),
      },
      couponCode: foodCoupons[0] || undefined,
      couponCodes: foodCoupons,
      paymentMethod,
    };
  };

  useEffect(() => {
    let cancelled = false;
    const fetchQuote = async () => {
      if (!selectedAddress || !hasAddressGps(selectedAddress) || items.length === 0) {
        setQuote(null);
        return;
      }
      try {
        setIsQuoteLoading(true);
        setQuoteError("");
        const response = await quoteOrderRequest(buildOrderData());
        if (!cancelled) setQuote(response.data);
      } catch (error: any) {
        if (!cancelled) {
          setQuote(null);
          setQuoteError(
            error?.response?.data?.message ||
              error?.message ||
              "Unable to calculate delivery fee for this location",
          );
        }
      } finally {
        if (!cancelled) setIsQuoteLoading(false);
      }
    };
    void fetchQuote();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAddress, items, appliedCoupon?.code, appliedCoupons]);

  const handlePlaceOrder = async () => {
    if (!selectedAddress) {
      showAlert("Delivery Address Needed", "Please choose or add a delivery address.", [
        { text: "OK" },
      ]);
      return;
    }

    if (!hasAddressGps(selectedAddress)) {
      showAlert(
        "Location Pin Required",
        "Please edit this address and pin your GPS location for hot kitchen delivery.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Edit Address",
            onPress: () =>
              goTo(navigate, {
                pathname: "/food/address-form" as any,
                params: {
                  id: selectedAddress._id,
                  data: JSON.stringify(selectedAddress),
                  returnTo: "/food/checkout",
                },
              }),
          },
        ],
      );
      return;
    }

    if (paymentMethod === "COD" && !selectedAddress.isPhoneVerified) {
      showAlert(
        "Verify Phone for Cash on Delivery",
        "Cash on Delivery requires phone verification via WhatsApp OTP so kitchens can reach you cleanly.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Verify Now", onPress: () => setOtpSheetVisible(true) },
        ],
      );
      return;
    }

    try {
      setIsProcessing(true);
      const orderData = buildOrderData();
      const quoteRes = await quoteOrderRequest(orderData);
      setQuote(quoteRes.data);

      const orderRes = await createOrderRequest(orderData);
      const { razorpayOrder, order } = orderRes.data;

      if (paymentMethod === "COD" || !razorpayOrder) {
        await clearCart("food");
        replaceTo(navigate, {
          pathname: "/food/order-success" as any,
          params: { orderId: order.orderId },
        });
        return;
      }

      openRazorpayCheckout({
        description: `QuickBihar Food Order ${order.orderId}`,
        currency: razorpayOrder.currency,
        key: RAZORPAY_CONFIG.KEY_ID,
        amount: razorpayOrder.amount,
        name: "QuickBihar Food",
        order_id: razorpayOrder.id,
        prefill: {
          email: user?.email || "",
          contact: selectedAddress.phone || user?.phone || "",
          name: selectedAddress.fullName || user?.fullName || "",
        },
        theme: { color: colors.primary },
      })
        .then(async (paymentData: any) => {
          try {
            await verifyPaymentRequest({
              razorpayOrderId: paymentData.razorpay_order_id,
              razorpayPaymentId: paymentData.razorpay_payment_id,
              razorpaySignature: paymentData.razorpay_signature,
            });
            await clearCart("food");
            replaceTo(navigate, {
              pathname: "/food/order-success" as any,
              params: { orderId: order.orderId },
            });
          } catch (err: any) {
            showAlert(
              "Payment Verification Failed",
              err?.response?.data?.message ||
                "Please check your Food Orders list before retrying.",
              [{ text: "OK" }],
            );
          } finally {
            setIsProcessing(false);
          }
        })
        .catch(() => {
          setIsProcessing(false);
        });
    } catch (error: any) {
      setIsProcessing(false);
      showAlert(
        "Order Error",
        error?.response?.data?.message || error?.message || "Failed to place order",
        [{ text: "OK" }],
      );
    }
  };

  if (items.length === 0) {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center px-4 text-center"
        style={{ backgroundColor: colors.background }}
      >
        <UtensilsCrossed size={38} color={colors.orange} className="mb-3" />
        <h1 className="text-lg font-extrabold" style={{ color: colors.ink }}>
          Your Food Tray is empty
        </h1>
        <button
          type="button"
          onClick={() => navigate("/food")}
          className="mt-4 cursor-pointer rounded-xl px-5 py-2.5 text-sm font-bold"
          style={{ backgroundColor: colors.primary, color: colors.onPrimary }}
        >
          Browse Food Menu
        </button>
      </div>
    );
  }

  const finalAmount = quote?.payableAmount ?? Math.round(subtotal);

  return (
    <div
      className="min-h-screen pb-32 md:pb-24"
      style={{ backgroundColor: colors.background }}
    >
      <div className="mx-auto max-w-[840px] px-4 py-5 md:px-6 md:py-7">
        <div className="mb-5 flex items-center gap-3">
          <button
            type="button"
            onClick={() => goBack(navigate, "/food/cart")}
            aria-label="Back to Tray"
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
              Food Checkout
            </h1>
            <p className="text-xs" style={{ color: colors.mutedText }}>
              Hot kitchen delivery to your doorstep
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          {Boolean(isAuthenticated && !user?.phone) && <PhoneMissingBanner />}

          {/* Address Card */}
          <div
            className="rounded-2xl border p-4 sm:p-5"
            style={{ backgroundColor: colors.surface, borderColor: colors.border }}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider" style={{ color: colors.primary }}>
                <MapPin size={14} />
                Delivery Address
              </div>
              <button
                type="button"
                onClick={() =>
                  goTo(navigate, {
                    pathname: "/food/addresses" as any,
                    params: { returnTo: "/food/checkout" },
                  })
                }
                className="cursor-pointer text-xs font-extrabold"
                style={{ color: colors.primary }}
              >
                {selectedAddress ? "Change" : "+ Add Address"}
              </button>
            </div>

            {isLoading ? (
              <p className="text-xs" style={{ color: colors.mutedText }}>
                Loading saved addresses...
              </p>
            ) : selectedAddress ? (
              <div>
                <p className="text-sm font-bold" style={{ color: colors.ink }}>
                  {selectedAddress.fullName}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed" style={{ color: colors.mutedText }}>
                  {selectedAddress.street}, {selectedAddress.city},{" "}
                  {selectedAddress.state} – {selectedAddress.pincode}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <span style={{ color: colors.mutedText }}>
                    {selectedAddress.phone}
                  </span>
                  {selectedAddress.isPhoneVerified ? (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                      style={{
                        backgroundColor: `${colors.vegGreen}18`,
                        color: colors.vegGreen,
                      }}
                    >
                      <ShieldCheck size={11} /> Verified
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setOtpSheetVisible(true)}
                      className="cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-bold"
                      style={{ borderColor: colors.orange, color: colors.orange }}
                    >
                      Verify Phone
                    </button>
                  )}
                </div>
                {addresses.length > 1 && (
                  <div className="mt-3 flex gap-2 overflow-x-auto pt-1">
                    {addresses.slice(0, 4).map((addr) => {
                      const active = addr._id === selectedAddress._id;
                      return (
                        <button
                          key={addr._id}
                          type="button"
                          onClick={() => setSelectedAddress(addr)}
                          className="shrink-0 cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold"
                          style={{
                            borderColor: active ? colors.primary : colors.border,
                            backgroundColor: active ? colors.cardMuted : colors.subtleBg,
                            color: colors.ink,
                          }}
                        >
                          {addr.label || addr.city}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() =>
                  goTo(navigate, {
                    pathname: "/food/addresses" as any,
                    params: { returnTo: "/food/checkout" },
                  })
                }
                className="w-full cursor-pointer rounded-xl border border-dashed py-3 text-xs font-bold"
                style={{ borderColor: colors.borderStrong, color: colors.primary }}
              >
                + Add Delivery Address
              </button>
            )}
          </div>

          {/* Payment Options */}
          <div
            className="rounded-2xl border p-4 sm:p-5"
            style={{ backgroundColor: colors.surface, borderColor: colors.border }}
          >
            <h2 className="mb-3 text-xs font-extrabold uppercase tracking-wider" style={{ color: colors.ink }}>
              Payment Method
            </h2>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {(
                [
                  {
                    key: "ONLINE",
                    label: "Pay Online",
                    desc: "UPI, Cards, Netbanking",
                    icon: CreditCard,
                  },
                  {
                    key: "COD",
                    label: "Cash on Delivery",
                    desc: "Pay rider when food arrives",
                    icon: DollarSign,
                  },
                ] as const
              ).map((opt) => {
                const active = paymentMethod === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      Haptics.selectionAsync();
                      setPaymentMethod(opt.key);
                    }}
                    className="flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 text-left transition-all"
                    style={{
                      backgroundColor: active ? colors.cardMuted : colors.subtleBg,
                      borderColor: active ? colors.primary : colors.border,
                    }}
                  >
                    <opt.icon size={18} color={active ? colors.primary : colors.mutedText} />
                    <div>
                      <p className="text-sm font-bold" style={{ color: colors.ink }}>
                        {opt.label}
                      </p>
                      <p className="text-[11px]" style={{ color: colors.mutedText }}>
                        {opt.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Transparent Bill Breakdown */}
          <div
            className="rounded-2xl border p-4 sm:p-5"
            style={{ backgroundColor: colors.surface, borderColor: colors.border }}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: colors.ink }}>
                Bill Details
              </h2>
              {quote?.estimatedPrepMinutes ? (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                  style={{ backgroundColor: colors.orangeTint, color: colors.orange }}
                >
                  <Clock size={11} /> ~{quote.estimatedPrepMinutes} mins prep
                </span>
              ) : null}
            </div>

            {quoteError && (
              <div
                className="mb-3 rounded-xl border p-3 text-xs font-semibold"
                style={{
                  borderColor: `${colors.danger}55`,
                  backgroundColor: `${colors.danger}10`,
                  color: colors.danger,
                }}
              >
                {quoteError}
              </div>
            )}

            <div className="flex flex-col gap-2 text-sm">
              <div className="flex justify-between">
                <span style={{ color: colors.mutedText }}>Item Total</span>
                <span className="font-bold" style={{ color: colors.ink }}>
                  {APP_CURRENCY}
                  {Math.round(quote?.subtotal ?? subtotal).toLocaleString("en-IN")}
                </span>
              </div>
              {Number(quote?.packagingFee || 0) > 0 && (
                <div className="flex justify-between">
                  <span style={{ color: colors.mutedText }}>Kitchen Packaging</span>
                  <span className="font-semibold" style={{ color: colors.ink }}>
                    {APP_CURRENCY}
                    {Math.round(quote!.packagingFee!).toLocaleString("en-IN")}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span style={{ color: colors.mutedText }}>Delivery Fee</span>
                <span className="font-semibold" style={{ color: colors.ink }}>
                  {isQuoteLoading
                    ? "Calculating..."
                    : quote?.shippingFee
                      ? `${APP_CURRENCY}${quote.shippingFee.toLocaleString("en-IN")}`
                      : "Free"}
                </span>
              </div>
              {Number(quote?.dynamicDeliverySurcharge || 0) > 0 && (
                <div className="flex justify-between">
                  <span style={{ color: colors.mutedText }}>Surge / Late Night Fee</span>
                  <span style={{ color: colors.ink }}>
                    {APP_CURRENCY}
                    {quote!.dynamicDeliverySurcharge.toLocaleString("en-IN")}
                  </span>
                </div>
              )}
              {Number(quote?.discountAmount || 0) > 0 && (
                <div className="flex justify-between font-bold" style={{ color: colors.vegGreen }}>
                  <span>Coupon Discount</span>
                  <span>-{APP_CURRENCY}{quote!.discountAmount.toLocaleString("en-IN")}</span>
                </div>
              )}
              {Number(quote?.totalTax || 0) > 0 && (
                <div className="flex justify-between text-xs">
                  <span style={{ color: colors.mutedText }}>GST (Included)</span>
                  <span style={{ color: colors.mutedText }}>
                    {APP_CURRENCY}
                    {Math.round(quote!.totalTax).toLocaleString("en-IN")}
                  </span>
                </div>
              )}

              <div
                className="mt-2 flex justify-between border-t pt-3 text-base font-black"
                style={{ borderColor: colors.border, color: colors.ink }}
              >
                <span>To Pay</span>
                <span>
                  {APP_CURRENCY}
                  {finalAmount.toLocaleString("en-IN")}
                </span>
              </div>
            </div>

            <p className="mt-3 text-[11px]" style={{ color: colors.mutedText }}>
              Freshly prepared perishable food cannot be returned once dispatched.
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Sticky Pay CTA */}
      <div
        className="fixed right-0 bottom-[60px] left-0 z-40 border-t px-4 py-3 md:bottom-0"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <div className="mx-auto flex max-w-[840px] items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: colors.mutedText }}>
              To Pay ({paymentMethod === "COD" ? "COD" : "Online"})
            </p>
            <p className="text-lg font-black" style={{ color: colors.ink }}>
              {APP_CURRENCY}
              {finalAmount.toLocaleString("en-IN")}
            </p>
          </div>
          <button
            type="button"
            disabled={isProcessing || isQuoteLoading || Boolean(quoteError)}
            onClick={() => void handlePlaceOrder()}
            className="inline-flex h-12 flex-1 max-w-xs cursor-pointer items-center justify-center gap-2 rounded-2xl px-6 text-sm font-extrabold shadow-md disabled:cursor-not-allowed disabled:opacity-50"
            style={{ backgroundColor: colors.primary, color: colors.onPrimary }}
          >
            {isProcessing
              ? "Placing Order..."
              : paymentMethod === "COD"
                ? "Place Food Order"
                : "Pay & Order Food"}
            <ArrowRight size={16} />
          </button>
        </div>
      </div>

      <PhoneOtpSheet
        visible={otpSheetVisible}
        onClose={() => setOtpSheetVisible(false)}
        initialPhone={selectedAddress?.phone || user?.phone || ""}
        onVerified={async (verifiedPhone) => {
          setOtpSheetVisible(false);
          if (selectedAddress?._id) {
            await updateAddressRequest(selectedAddress._id, {
              ...selectedAddress,
              phone: verifiedPhone,
            }).catch(() => {});
          }
          await loadAddresses();
        }}
      />

      <IOSAlertDialog
        visible={alertConfig.visible}
        title={alertConfig.title}
        message={alertConfig.message}
        buttons={alertConfig.buttons}
        onClose={() => setAlertConfig((c) => ({ ...c, visible: false }))}
      />
    </div>
  );
}
