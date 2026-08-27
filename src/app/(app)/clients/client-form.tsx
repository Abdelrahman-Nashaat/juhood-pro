"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CLIENT_TYPE_AR, type Client, type ClientType } from "@/lib/types";
import { createClientAction, updateClientAction, setClientAgreementAction, type ClientInput } from "@/lib/actions/clients";

type Props = {
  mode?: "create" | "edit";
  client?: Client;
  /** Provide a trigger for self-managed open state (create flow). */
  trigger?: React.ReactNode;
  /** Or drive the dialog externally (edit flow from a menu). */
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
  /**
   * ‏يُظهر خانةَ **المبلغ المتّفق عليه** عند الإضافة — لحاملي `finance.manage` وحدهم.
   * ‏طلبُ المالك: «عند إضافة العميل يُدخَل معه المبلغ». وحفظُه يقع في جدولٍ محكومٍ
   * ‏بـRLS، فغيابُ الخانة هنا اقتصادٌ في العرض لا حماية.
   */
  canSetAmount?: boolean;
};

const FIELDS: { name: keyof ClientInput; label: string; type?: string; dir?: "ltr" | "rtl"; placeholder?: string }[] = [
  { name: "name_ar", label: "اسم العميل (عربي) *" },
  { name: "name_en", label: "الاسم (إنجليزي)", dir: "ltr" },
  { name: "cr_number", label: "رقم السجل التجاري", dir: "ltr" },
  { name: "vat_number", label: "الرقم الضريبي (15 رقم)", dir: "ltr", placeholder: "3XXXXXXXXXXXXXX" },
  { name: "phone", label: "الهاتف", dir: "ltr", placeholder: "+9665XXXXXXXX" },
  { name: "email", label: "البريد الإلكتروني", dir: "ltr", type: "email" },
  { name: "city", label: "المدينة" },
  { name: "district", label: "الحي" },
  { name: "contact_person", label: "مسؤول التواصل" },
  { name: "contact_phone", label: "هاتف مسؤول التواصل", dir: "ltr" },
];

export function ClientForm({ mode = "create", client, trigger, open: openProp, onOpenChange, canSetAmount = false }: Props) {
  const router = useRouter();
  const [openState, setOpenState] = React.useState(false);
  const isControlled = openProp !== undefined;
  const open = isControlled ? openProp : openState;
  const setOpen = React.useCallback(
    (v: boolean) => (isControlled ? onOpenChange?.(v) : setOpenState(v)),
    [isControlled, onOpenChange]
  );
  const [pending, startTransition] = React.useTransition();
  const [type, setType] = React.useState<ClientType>(client?.client_type ?? "company");

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const input = {
      client_type: type,
      name_ar: String(fd.get("name_ar") ?? ""),
      name_en: String(fd.get("name_en") ?? ""),
      cr_number: String(fd.get("cr_number") ?? ""),
      vat_number: String(fd.get("vat_number") ?? ""),
      phone: String(fd.get("phone") ?? ""),
      email: String(fd.get("email") ?? ""),
      city: String(fd.get("city") ?? ""),
      district: String(fd.get("district") ?? ""),
      national_address: String(fd.get("national_address") ?? ""),
      contact_person: String(fd.get("contact_person") ?? ""),
      contact_phone: String(fd.get("contact_phone") ?? ""),
      notes: String(fd.get("notes") ?? ""),
    } as ClientInput;

    startTransition(async () => {
      const res =
        mode === "edit" && client
          ? await updateClientAction(client.id, input)
          : await createClientAction(input);
      /*
       * ‏المبلغُ يُحفظ بعد إنشاء العميل لأنه يحتاج معرّفه. وفشلُه لا يُلغي العميل — يُقال
       * ‏صراحةً ليُعاد من بطاقة «الحساب المالي»، ولا يُبتلع فيظنّ المحاسبُ أنه حُفظ.
       */
      if (res.ok && mode === "create" && canSetAmount && res.id) {
        const raw = String(fd.get("agreed_amount") ?? "").trim();
        if (raw !== "") {
          const amount = Number(raw.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
          const instRaw = String(fd.get("installments_count") ?? "").trim();
          const agr = await setClientAgreementAction(res.id, {
            agreed_amount: Number.isFinite(amount) ? amount : null,
            installments_count: instRaw === "" ? null : Number(instRaw),
          });
          if (!agr.ok) toast.error(`أُضيف العميل، ولم يُحفظ المبلغ: ${agr.error}`);
        }
      }
      if (res.ok) {
        toast.success(mode === "edit" ? "تم تحديث بيانات العميل" : "تمت إضافة العميل");
        setOpen(false);
        router.refresh();
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{mode === "edit" ? "تعديل بيانات العميل" : "إضافة عميل جديد"}</DialogTitle>
          <DialogDescription>
            أدخل بيانات العميل. سيُنشأ كود العميل تلقائيًا. المبالغ والفواتير تُدار من تبويب «الحساب المالي» (للمحاسب فقط).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="client_type">نوع العميل</Label>
            <Select value={type} onValueChange={(v) => setType(v as ClientType)}>
              <SelectTrigger aria-label="نوع العميل" id="client_type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(CLIENT_TYPE_AR) as ClientType[]).map((t) => (
                  <SelectItem key={t} value={t}>
                    {CLIENT_TYPE_AR[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {FIELDS.map((f) => (
            <div key={f.name} className="flex flex-col gap-1.5">
              <Label htmlFor={f.name}>{f.label}</Label>
              <Input
                id={f.name}
                name={f.name}
                type={f.type ?? "text"}
                dir={f.dir}
                placeholder={f.placeholder}
                defaultValue={(client?.[f.name as keyof Client] as string) ?? ""}
              />
            </div>
          ))}

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="national_address">العنوان الوطني</Label>
            <Input id="national_address" name="national_address" defaultValue={client?.national_address ?? ""} />
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="notes">ملاحظات</Label>
            <Textarea id="notes" name="notes" defaultValue={client?.notes ?? ""} />
          </div>

          {/* ‏المبلغ المتّفق عليه — عند الإضافة، ولحاملي صلاحية المال وحدهم. */}
          {mode === "create" && canSetAmount && (
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-muted/30 p-3 sm:col-span-2 sm:grid-cols-2">
              <p className="text-xs font-semibold text-navy sm:col-span-2">
                المبلغ المتّفق عليه — يظهر لحاملي صلاحية الحساب المالي فقط
              </p>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="agreed_amount">المبلغ (ريال)</Label>
                <Input id="agreed_amount" name="agreed_amount" inputMode="decimal" dir="ltr" placeholder="اتركه فارغًا إن لم يُتّفق بعد" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="installments_count">عدد الأقساط</Label>
                <Input id="installments_count" name="installments_count" inputMode="numeric" dir="ltr" placeholder="دفعة واحدة إن تُرك فارغًا" />
              </div>
            </div>
          )}

          <DialogFooter className="sm:col-span-2">
            <Button type="submit" disabled={pending}>
              {pending ? "جارٍ الحفظ…" : mode === "edit" ? "حفظ التعديلات" : "إضافة العميل"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              إلغاء
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
