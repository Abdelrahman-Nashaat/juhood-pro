"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";

/**
 * ‏«تحديد الكل كمقروء» على الصفحة كما هو في الجرس — بعميل المتصفّح، فـRLS على
 * `notifications` ‏تحصر التحديث في `recipient_id = auth.uid()`: لا مرشّح في الكود،
 * ‏والقاعدةُ هي التي تمنع أن يمسّ أحدٌ إشعاراتِ غيره.
 *
 * ‏**ولا يبتلع الخطأ.** الصيغةُ التي في الجرس تُطلق التحديثَ ولا تنظر في نتيجته، فإن
 * ‏فشل بقيت الأرقامُ حمراءَ بلا سبب ظاهر — والمستخدم يُعيد النقر ويظنّ العطبَ في يده.
 */
export function MarkAllReadButton() {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);

  return (
    <Button
      variant="outline"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const { error } = await createClient()
          .from("notifications")
          .update({ read_at: new Date().toISOString() })
          .is("read_at", null);
        setBusy(false);
        if (error) {
          toast.error("تعذّر تحديد الإشعارات كمقروءة — أعد المحاولة.");
          return;
        }
        toast.success("حُدِّدت كلّ الإشعارات كمقروءة.");
        router.refresh();
      }}
    >
      <CheckCheck className="h-4 w-4" /> تحديد الكل كمقروء
    </Button>
  );
}
