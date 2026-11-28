import React, { type FormEvent, useState, useEffect } from "react";
import { LocateFixed, MapPin, Save, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { toast } from "@/lib/toast";
import {
  useSellerStore,
  useSellerCategories,
  useSaveSellerStore,
  useToggleSellerStoreOpen,
  useSellerPolicies,
} from "../hooks/useSellerManagement";
import {
  StatusTile,
  Field,
  LoadingState,
  selectClass,
  labelClass,
  inputClass,
  text,
  numberValue,
  list,
  files,
} from "./SellerHelpers";

import { toCatalogVertical, type CatalogVertical } from "@/features/catalog/lib/catalogVerticals";

export function SellerStoreSetupPanel({
  sellerVertical,
}: {
  sellerVertical?: CatalogVertical;
} = {}) {
  const confirm = useConfirm();
  const storeQuery = useSellerStore();
  const saveStore = useSaveSellerStore();
  const toggleOpen = useToggleSellerStoreOpen();
  const refundPoliciesQuery = useSellerPolicies();

  const store = storeQuery.data?.store;
  const vertical = toCatalogVertical(sellerVertical || store?.type || "CLOTHING");
  const missingFields = storeQuery.data?.setup?.missingFields || [];
  const refundPolicies = refundPoliciesQuery.data || [];

  const [returnPolicyId, setReturnPolicyId] = useState("");
  const [refundPolicyId, setRefundPolicyId] = useState("");
  const [shippingPolicyId, setShippingPolicyId] = useState("");
  const [termsPolicyId, setTermsPolicyId] = useState("");
  const [storeLat, setStoreLat] = useState("");
  const [storeLng, setStoreLng] = useState("");
  const [isLocatingStore, setIsLocatingStore] = useState(false);
  const [logoFile, setLogoFile] = useState<File | undefined>();
  const [bannerFile, setBannerFile] = useState<File | undefined>();

  useEffect(() => {
    if (store?.policyRefs) {
      setReturnPolicyId(entityId(store.policyRefs.returnPolicy));
      setRefundPolicyId(entityId(store.policyRefs.refundPolicy));
      setShippingPolicyId(entityId(store.policyRefs.shippingPolicy));
      setTermsPolicyId(entityId(store.policyRefs.termsPolicy));
    }
    const [lng, lat] = store?.currentLocation?.coordinates || [];
    setStoreLat(Number.isFinite(Number(lat)) ? String(lat) : "");
    setStoreLng(Number.isFinite(Number(lng)) ? String(lng) : "");
  }, [store]);

  const captureStoreLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast.error("Geolocation is not supported in this browser");
      return;
    }

    setIsLocatingStore(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setStoreLat(String(position.coords.latitude));
        setStoreLng(String(position.coords.longitude));
        setIsLocatingStore(false);
        toast.success("Store pickup GPS updated");
      },
      () => {
        setIsLocatingStore(false);
        toast.error("Could not read GPS. Allow location permission and stand at the pickup point.");
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  const submitStore = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const lat = Number(storeLat);
    const lng = Number(storeLng);

    saveStore.mutate({
      payload: {
        name: text(form, "name"),
        description: text(form, "description"),
        logoUrl: text(form, "logoUrl"),
        bannerUrl: text(form, "bannerUrl"),
        address: {
          line1: text(form, "line1"),
          city: text(form, "city"),
          state: text(form, "state"),
          pincode: text(form, "pincode"),
          country: text(form, "country") || "India",
          postalCode: text(form, "postalCode"),
        },
        contact: {
          email: text(form, "email"),
          phone: text(form, "phone"),
        },
        deliveryConfig: {
          deliveryAreas: list(text(form, "deliveryAreas")),
          shippingFee: numberValue(form, "shippingFee"),
          freeShippingThreshold: numberValue(form, "freeShippingThreshold"),
        },
        deliveryRadiusKm: numberValue(form, "deliveryRadiusKm"),
        foodConfig:
          vertical === "FOOD"
            ? {
                fssaiNumber: text(form, "fssaiNumber") || undefined,
                avgPrepTimeMinutes: numberValue(form, "avgPrepTimeMinutes") || undefined,
                isPureVeg: form.get("isPureVeg") === "on",
                cuisineTypes: list(text(form, "cuisineTypes")),
                packagingFee: numberValue(form, "packagingFee") || undefined,
              }
            : undefined,
        jeweleryConfig:
          vertical === "JEWELERY"
            ? {
                bisLicenseNumber: text(form, "bisLicenseNumber") || undefined,
                hallmarkCertified: form.get("hallmarkCertified") === "on",
                insuredDelivery: form.get("insuredDelivery") === "on",
              }
            : undefined,
        seo: {
          storeTitle: text(form, "storeTitle"),
          metaTitle: text(form, "metaTitle"),
          metaDescription: text(form, "metaDescription"),
        },
        policyRefs: {
          returnPolicy: returnPolicyId || undefined,
          refundPolicy: refundPolicyId || undefined,
          shippingPolicy: shippingPolicyId || undefined,
          termsPolicy: termsPolicyId || undefined,
        },
        currentLocation: Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : undefined,
      },
      logoFile,
      bannerFile,
    });
  };

  const formValues = (form: FormData, name: string) => {
    return form
      .getAll(name)
      .map((value) => String(value).trim())
      .filter(Boolean);
  };

  if (storeQuery.isLoading)
    return <LoadingState label="Loading store..." />;

  return (
    <div className="grid gap-4">
      <section className="grid gap-4 md:grid-cols-3">
        <StatusTile title="Store" label={store?.name || "No store"} active={Boolean(store)} />
        <StatusTile
          title="Configuration"
          label={store?.isSetupComplete ? "Complete" : "Incomplete"}
          active={Boolean(store?.isSetupComplete)}
        />
        <StatusTile title="Availability" label={store?.isOpen ? "Open" : "Closed"} active={Boolean(store?.isOpen)} />
      </section>

      <Card className="border-border bg-card">
        <CardHeader className="border-b border-border">
          <CardTitle className="flex items-center justify-between gap-3 text-base text-foreground">
            <span>Store Configuration</span>
            {store && (
              <Button
                size="sm"
                variant="outline"
                className="border-border bg-muted text-foreground hover:bg-muted"
                onClick={async () => {
                  const opening = !store.isOpen;
                  const ok = await confirm({
                    title: opening ? "Open your store?" : "Close your store?",
                    description: opening
                      ? "Shoppers can browse and order again."
                      : "Shoppers immediately stop seeing your store.",
                    confirmLabel: opening ? "Open Store" : "Close Store",
                    tone: opening ? "primary" : "destructive",
                  });
                  if (ok) toggleOpen.mutate(!store.isOpen);
                }}
              >
                {store.isOpen ? "Close Store" : "Open Store"}
              </Button>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <form key={store?._id || "new-store"} onSubmit={submitStore} className="grid gap-4">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <Field name="name" label="Store Name" defaultValue={store?.name} required />
              <Field name="email" label="Email" defaultValue={store?.contact?.email} />
              <Field name="phone" label="Phone" defaultValue={store?.contact?.phone} />
              <Field name="deliveryAreas" label="Delivery Pincodes (comma separated)" defaultValue={(store?.deliveryConfig?.deliveryAreas || []).join(", ")} />
              <Field name="deliveryRadiusKm" label="Delivery Radius (km)" type="number" defaultValue={(store as any)?.deliveryRadiusKm} />
              <Field name="shippingFee" label="Shipping Fee" type="number" defaultValue={store?.deliveryConfig?.shippingFee} />
              <Field name="freeShippingThreshold" label="Free Shipping Above" type="number" defaultValue={store?.deliveryConfig?.freeShippingThreshold} />
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <Field name="logoUrl" label="Logo URL" defaultValue={store?.logoUrl} />
              <label className={labelClass}>
                Logo Upload (Optional)
                <Input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setLogoFile(e.target.files?.[0])}
                  className={inputClass}
                />
              </label>
              <Field name="bannerUrl" label="Banner URL" defaultValue={store?.bannerUrl} />
              <label className={labelClass}>
                Banner Upload (Optional)
                <Input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setBannerFile(e.target.files?.[0])}
                  className={inputClass}
                />
              </label>
              <Field name="line1" label="Address" defaultValue={store?.address?.line1} />
              <Field name="city" label="City" defaultValue={store?.address?.city} />
              <Field name="state" label="State" defaultValue={store?.address?.state} />
              <Field name="pincode" label="Pincode" defaultValue={store?.address?.pincode} />
              <Field name="country" label="Country" defaultValue={store?.address?.country || "India"} />
              <Field name="postalCode" label="Postal Code" defaultValue={store?.address?.postalCode} />
            </div>

            <div className="grid gap-3 rounded-lg border border-border bg-muted p-3">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <MapPin className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />
                    Pickup GPS Location
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    Stand at the exact pickup gate or counter before capturing. Riders must pass this GPS check.
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="border-border bg-muted text-foreground hover:bg-muted"
                  onClick={captureStoreLocation}
                  disabled={isLocatingStore}
                >
                  <LocateFixed className="h-4 w-4" />
                  {isLocatingStore ? "Locating..." : "Use Current Location"}
                </Button>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <label className={labelClass}>
                  Latitude
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    value={storeLat}
                    onChange={(event) => setStoreLat(event.target.value)}
                    placeholder="25.594095"
                    className={inputClass}
                  />
                </label>
                <label className={labelClass}>
                  Longitude
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    value={storeLng}
                    onChange={(event) => setStoreLng(event.target.value)}
                    placeholder="85.137566"
                    className={inputClass}
                  />
                </label>
              </div>
              {storeLat && storeLng && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${storeLat},${storeLng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 dark:hover:text-emerald-200"
                >
                  Check saved pickup point on Google Maps
                </a>
              )}
            </div>

            <div className="grid gap-3 rounded-lg border border-border bg-muted p-3">
              <div className="text-sm font-medium text-foreground">Default Store Policies</div>
              <div className="text-xs text-muted-foreground">
                Select default policies. Product listings will inherit these options unless overridden.
              </div>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                <label className={labelClass}>
                  Return Policy
                  <select
                    value={returnPolicyId}
                    onChange={(e) => setReturnPolicyId(e.target.value)}
                    className={selectClass}
                  >
                    <option value="">No Return Policy</option>
                    {refundPolicies
                      .filter((p) => p.policyType === "RETURN")
                      .map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </label>

                <label className={labelClass}>
                  Refund Policy
                  <select
                    value={refundPolicyId}
                    onChange={(e) => setRefundPolicyId(e.target.value)}
                    className={selectClass}
                  >
                    <option value="">No Refund Policy</option>
                    {refundPolicies
                      .filter((p) => p.policyType === "REFUND")
                      .map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </label>

                <label className={labelClass}>
                  Shipping Policy
                  <select
                    value={shippingPolicyId}
                    onChange={(e) => setShippingPolicyId(e.target.value)}
                    className={selectClass}
                  >
                    <option value="">No Shipping Policy</option>
                    {refundPolicies
                      .filter((p) => p.policyType === "SHIPPING")
                      .map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </label>

                <label className={labelClass}>
                  Terms Policy
                  <select
                    value={termsPolicyId}
                    onChange={(e) => setTermsPolicyId(e.target.value)}
                    className={selectClass}
                  >
                    <option value="">No Terms Policy</option>
                    {refundPolicies
                      .filter((p) => p.policyType === "TERMS")
                      .map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
            </div>



            {vertical === "FOOD" && (
              <div className="grid gap-3 rounded-lg border border-border bg-muted p-3">
                <div className="text-sm font-medium text-foreground">Kitchen &amp; Food Delivery Settings</div>
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                  <Field
                    name="fssaiNumber"
                    label="FSSAI License No."
                    defaultValue={store?.foodConfig?.fssaiNumber}
                    optional
                  />
                  <Field
                    name="avgPrepTimeMinutes"
                    label="Avg Prep Time (mins)"
                    type="number"
                    defaultValue={store?.foodConfig?.avgPrepTimeMinutes ?? ""}
                    optional
                  />
                  <Field
                    name="packagingFee"
                    label="Packaging Fee (Rs.)"
                    type="number"
                    defaultValue={store?.foodConfig?.packagingFee ?? ""}
                    optional
                  />
                  <Field
                    name="cuisineTypes"
                    label="Cuisine Types (CSV)"
                    defaultValue={(store?.foodConfig?.cuisineTypes || []).join(", ")}
                    optional
                  />
                </div>
                <label className="flex w-fit items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground">
                  <input
                    name="isPureVeg"
                    type="checkbox"
                    defaultChecked={Boolean(store?.foodConfig?.isPureVeg)}
                  />
                  Pure Veg Kitchen
                </label>
              </div>
            )}

            {vertical === "JEWELERY" && (
              <div className="grid gap-3 rounded-lg border border-border bg-muted p-3">
                <div className="text-sm font-medium text-foreground">Jewelry &amp; Hallmark Settings</div>
                <div className="grid gap-3 md:grid-cols-3">
                  <Field
                    name="bisLicenseNumber"
                    label="BIS License No."
                    defaultValue={store?.jeweleryConfig?.bisLicenseNumber}
                    optional
                  />
                  <label className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground self-end">
                    <input
                      name="hallmarkCertified"
                      type="checkbox"
                      defaultChecked={Boolean(store?.jeweleryConfig?.hallmarkCertified)}
                    />
                    BIS Hallmark Certified
                  </label>
                  <label className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground self-end">
                    <input
                      name="insuredDelivery"
                      type="checkbox"
                      defaultChecked={Boolean(store?.jeweleryConfig?.insuredDelivery)}
                    />
                    Insured High-Value Delivery
                  </label>
                </div>
              </div>
            )}

            <div className="grid gap-3 md:grid-cols-3">
              <Field name="storeTitle" label="Store Title" defaultValue={store?.seo?.storeTitle} />
              <Field name="metaTitle" label="Meta Title" defaultValue={store?.seo?.metaTitle} />
              <Field name="metaDescription" label="Meta Description" defaultValue={store?.seo?.metaDescription} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" disabled={saveStore.isPending}>
                {saveStore.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving Store...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save Store
                  </>
                )}
              </Button>
              {missingFields.map((field) => (
                <Badge key={field} variant="outline" className="border-amber-400/30 text-amber-700 dark:text-amber-300">
                  {field}
                </Badge>
              ))}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

function categoryKey(value?: string) {
  return (value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function entityId(value: unknown) {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (typeof value === "object" && "_id" in value) return String((value as { _id?: string })._id || "");
  return "";
}
