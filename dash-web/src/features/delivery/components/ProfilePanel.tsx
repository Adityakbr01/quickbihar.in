import { FormEvent, useEffect, useState } from "react";
import { UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  DeliveryDashboardResponse,
  RiderVertical,
} from "@/features/delivery/api/delivery.api";
import { CATALOG_VERTICALS } from "@/features/catalog/lib/catalogVerticals";
import { inputClass, textareaClass, optionalText } from "./DeliveryHelpers";

const ALL_VERTICALS: RiderVertical[] = ["CLOTHING", "JEWELERY", "FOOD"];

export function ProfilePanel({
  profile,
  onSubmit,
  isPending,
}: {
  profile: DeliveryDashboardResponse["profile"] | undefined;
  onSubmit: (payload: Record<string, unknown>) => void;
  isPending: boolean;
}) {
  const [supportedVerticals, setSupportedVerticals] = useState<RiderVertical[]>(
    profile?.supportedVerticals?.length ? profile.supportedVerticals : ALL_VERTICALS,
  );
  const [hasInsulatedBag, setHasInsulatedBag] = useState<boolean>(
    Boolean(profile?.equipment?.hasInsulatedBag),
  );

  useEffect(() => {
    setSupportedVerticals(
      profile?.supportedVerticals?.length ? profile.supportedVerticals : ALL_VERTICALS,
    );
    setHasInsulatedBag(Boolean(profile?.equipment?.hasInsulatedBag));
  }, [profile]);

  const toggleVertical = (vertical: RiderVertical, next: boolean) => {
    setSupportedVerticals((current) => {
      if (next) {
        return current.includes(vertical) ? current : [...current, vertical];
      }
      if (current.length <= 1) return current;
      return current.filter((item) => item !== vertical);
    });
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSubmit({
      phone: optionalText(form, "phone"),
      vehicleType: optionalText(form, "vehicleType"),
      vehicleNumber: optionalText(form, "vehicleNumber"),
      licenseNumber: optionalText(form, "licenseNumber"),
      supportedVerticals,
      equipment: {
        hasInsulatedBag,
      },
      address: {
        address: optionalText(form, "address") || "",
        city: optionalText(form, "city") || "",
        state: optionalText(form, "state") || "",
        pincode: optionalText(form, "pincode") || "",
      },
      bankDetails: {
        accountNumber: optionalText(form, "accountNumber") || "",
        ifsc: optionalText(form, "ifsc") || "",
        bankName: optionalText(form, "bankName") || "",
        pan: optionalText(form, "pan") || "",
        upi: optionalText(form, "upi") || "",
        aadhar: optionalText(form, "aadhar") || "",
      },
    });
  };

  return (
    <Card className="border-border bg-card">
      <CardHeader className="border-b border-border">
        <CardTitle className="flex items-center gap-2 text-base text-foreground">
          <UserRound className="h-4 w-4 text-cyan-700 dark:text-cyan-300" />
          Profile
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid gap-4">
          <section className="grid gap-3 md:grid-cols-3">
            <Input name="phone" defaultValue={profile?.phone || ""} placeholder="Phone" className={inputClass} />
            <Input name="vehicleType" defaultValue={profile?.vehicleType || ""} placeholder="Vehicle type" className={inputClass} />
            <Input name="vehicleNumber" defaultValue={profile?.vehicleNumber || ""} placeholder="Vehicle number" className={inputClass} />
            <Input name="licenseNumber" defaultValue={profile?.licenseNumber || ""} placeholder="License number" className={inputClass} />
            <Input name="city" defaultValue={profile?.address?.city || ""} placeholder="City" className={inputClass} />
            <Input name="state" defaultValue={profile?.address?.state || ""} placeholder="State" className={inputClass} />
            <Input name="pincode" defaultValue={profile?.address?.pincode || ""} placeholder="Pincode" className={inputClass} />
            <Input name="upi" defaultValue={profile?.bankDetails?.upi || ""} placeholder="UPI" className={inputClass} />
          </section>
          <textarea name="address" defaultValue={profile?.address?.address || ""} placeholder="Address" className={textareaClass} />
          <section className="grid gap-3 md:grid-cols-4">
            <Input name="accountNumber" defaultValue={profile?.bankDetails?.accountNumber || ""} placeholder="Account number" className={inputClass} />
            <Input name="ifsc" defaultValue={profile?.bankDetails?.ifsc || ""} placeholder="IFSC" className={inputClass} />
            <Input name="bankName" defaultValue={profile?.bankDetails?.bankName || ""} placeholder="Bank name" className={inputClass} />
            <Input name="pan" defaultValue={profile?.bankDetails?.pan || ""} placeholder="PAN" className={inputClass} />
            <Input name="aadhar" defaultValue={profile?.bankDetails?.aadhar || ""} placeholder="Aadhar" className={inputClass} />
          </section>
          <section className="grid gap-3 rounded-lg border border-border bg-muted p-4">
            <div>
              <h3 className="text-sm font-medium text-foreground">Delivery Categories &amp; Equipment</h3>
              <p className="text-xs text-muted-foreground">
                Toggle which vertical jobs you want to receive (Clothing, Jewelry, Food) and confirm equipment.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {CATALOG_VERTICALS.map((item) => {
                const checked = supportedVerticals.includes(item.value);
                return (
                  <div
                    key={item.value}
                    className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                  >
                    <div>
                      <div className="font-medium">{item.label}</div>
                      <div className="text-[11px] text-muted-foreground">{item.hint}</div>
                    </div>
                    <Switch
                      checked={checked}
                      onCheckedChange={(next) => toggleVertical(item.value, next)}
                    />
                  </div>
                );
              })}
              <div className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground">
                <div>
                  <div className="font-medium">Insulated Bag</div>
                  <div className="text-[11px] text-muted-foreground">For hot/cold food orders</div>
                </div>
                <Switch checked={hasInsulatedBag} onCheckedChange={setHasInsulatedBag} />
              </div>
            </div>
          </section>

          <Button type="submit" disabled={isPending} className="w-fit bg-cyan-600 hover:bg-cyan-700">
            <UserRound className="h-4 w-4" />
            Save Profile
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
