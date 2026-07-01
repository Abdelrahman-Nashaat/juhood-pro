"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { createReportAction, type CreateReportInput } from "@/lib/actions/reports";

/** Entry point to spin up a report/study from a test or request, then jump to the editor. */
export function CreateReportButton({
  input, label, variant = "outline",
}: {
  input: CreateReportInput;
  label: string;
  variant?: "gold" | "outline" | "default";
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant={variant}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = await createReportAction(input);
          if (res.ok && res.id) { toast.success("تم إنشاء التقرير"); router.push(`/reports/${res.id}/edit`); }
          else if (!res.ok) toast.error(res.error);
        })
      }
    >
      <FileText className="h-4 w-4" /> {pending ? "جارٍ الإنشاء…" : label}
    </Button>
  );
}
