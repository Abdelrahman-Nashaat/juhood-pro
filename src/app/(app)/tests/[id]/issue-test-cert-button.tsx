"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BadgeCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { issueCertificateForTestAction } from "@/lib/actions/certificates";

/**
 * ‏`blockers` أسبابُ منع الإصدار، محسوبةً على الخادم بنفس دالتَي البوابة اللتين يستدعيهما
 * الإجراء — لا نسخة ثانية تختلف عنها. قبل هذا كان الزرّ ذهبيًّا وجاهزًا مهما كانت الحال، ثم
 * ترتدّ الرسالة في «توست» يختفي: وعدٌ بما سيُرفض. والزرّ المعطَّل بلا سبب بجانبه ليس أفضل —
 * فالسبب مكتوبٌ هنا، لا في إشعارٍ عابر.
 */
export function IssueTestCertButton({ testId, reissue, blockers = [] }: {
  testId: string; reissue?: boolean; blockers?: string[];
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const blocked = blockers.length > 0;

  const button = (
    <Button
      variant={reissue ? "outline" : "gold"}
      disabled={pending || blocked}
      title={blocked ? blockers.join("؛ ") : undefined}
      onClick={() =>
        start(async () => {
          const res = await issueCertificateForTestAction(testId);
          if (res.ok && res.id) {
            toast.success("تم إصدار الشهادة");
            router.push(`/certificates/${res.id}`);
          } else if (!res.ok) toast.error(res.error);
        })
      }
    >
      <BadgeCheck className="h-4 w-4" /> {pending ? "جارٍ الإصدار…" : reissue ? "إعادة إصدار الشهادة" : "إصدار شهادة اعتماد"}
    </Button>
  );

  if (!blocked) return button;

  return (
    <div className="flex w-full flex-col gap-1.5 sm:max-w-sm">
      {button}
      <div className="rounded-md border border-orange-200 bg-orange-50 p-2.5 text-xs leading-relaxed text-orange-900">
        <p className="font-medium">لا يمكن الإصدار بعد:</p>
        <ul className="mt-1 list-inside list-disc space-y-0.5">
          {blockers.map((b, i) => <li key={i}>{b}</li>)}
        </ul>
        <p className="mt-1.5 text-orange-800">صحّح ما سبق من بطاقتَي «معلومات الاختبار» و«الأجهزة المستخدمة والمعايرة» أعلاه.</p>
      </div>
    </div>
  );
}
