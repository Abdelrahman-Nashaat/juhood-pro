"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ShieldCheck, ShieldAlert, KeyRound } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { onboardEgsAction } from "@/lib/actions/zatca";

export type EgsStatus = {
  environment: string;
  onboarding_status: string;
  vat: string | null;
  serial: string | null;
  hasCompliance: boolean;
  hasProduction: boolean;
};

const ENV_AR: Record<string, string> = { sandbox: "بيئة الاختبار (Sandbox)", simulation: "بيئة المحاكاة", production: "بيئة الإنتاج" };

export function ZatcaOnboardingPanel({ egs, env, canOnboard }: { egs: EgsStatus[]; env: string; canOnboard: boolean }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [otp, setOtp] = React.useState("");
  const sandbox = egs.find((x) => x.environment === "sandbox");
  const production = egs.find((x) => x.environment === "production");

  function onboard(targetEnv: "sandbox" | "production", otpVal?: string) {
    start(async () => {
      const res = await onboardEgsAction(targetEnv, otpVal || undefined);
      if (res.ok) { toast.success("تم التفعيل — صدرت شهادة الامتثال بنجاح"); setOtp(""); router.refresh(); }
      else toast.error(res.error);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-gold-600" /> الربط مع هيئة الزكاة والضريبة (فاتورة)</CardTitle>
        <p className="text-sm text-muted-foreground">
          البيئة النشطة حاليًا في النظام: <Badge tone="info">{ENV_AR[env] ?? env}</Badge>. المفتاح الخاص يُحفظ مشفّرًا ولا يظهر أبدًا.
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {/* Sandbox */}
        <EnvBlock
          title={ENV_AR.sandbox}
          status={sandbox}
          note="لا تحتاج بيانات اعتماد من المالك — تُصدَر شهادة الامتثال تلقائيًا للاختبار الكامل من البداية للنهاية."
          action={
            canOnboard ? (
              <Button size="sm" onClick={() => onboard("sandbox")} disabled={pending}>
                {pending ? "جارٍ التفعيل…" : sandbox ? "إعادة التفعيل" : "تفعيل بيئة الاختبار"}
              </Button>
            ) : null
          }
        />

        {/* Production */}
        <EnvBlock
          title={ENV_AR.production}
          status={production}
          note="يتطلب رمز تحقّق (OTP) يولّده المالك من بوابة فاتورة لكل جهاز. أدخِل الرمز ثم فعّل."
          action={
            canOnboard ? (
              <div className="flex flex-wrap items-end gap-2">
                <div className="flex flex-col gap-1.5">
                  <Label className="flex items-center gap-1"><KeyRound className="h-3.5 w-3.5" /> رمز OTP (من بوابة فاتورة)</Label>
                  <Input dir="ltr" value={otp} onChange={(e) => setOtp(e.target.value)} className="w-40" placeholder="XXXXXX" />
                </div>
                <Button size="sm" variant="gold" onClick={() => onboard("production", otp)} disabled={pending || otp.trim().length < 4}>
                  {pending ? "جارٍ…" : "تفعيل الإنتاج"}
                </Button>
              </div>
            ) : null
          }
        />

        {!canOnboard && (
          <p className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
            <ShieldAlert className="h-4 w-4" /> التفعيل مخصّص لصلاحية إدارة المالية.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function EnvBlock({ title, status, note, action }: { title: string; status?: EgsStatus; note: string; action: React.ReactNode }) {
  const active = !!status;
  return (
    <div className="rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-navy">{title}</span>
          <Badge tone={active ? "success" : "neutral"}>{active ? "مُفعّلة" : "غير مفعّلة"}</Badge>
          {status?.hasProduction && <Badge tone="gold">شهادة إنتاج</Badge>}
        </div>
        {action}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{note}</p>
      {status && (
        <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted-foreground" dir="ltr">
          <span>VAT: {status.vat ?? "—"}</span>
          <span>EGS: {status.serial ?? "—"}</span>
        </div>
      )}
    </div>
  );
}
