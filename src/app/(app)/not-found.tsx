import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";

/** In-shell 404: every [id] detail page calls notFound() for deleted/mistyped records. */
export default function AppNotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="flex max-w-md flex-col items-center gap-3 rounded-xl border border-border bg-card p-8 text-center shadow-sm">
        <FileQuestion className="h-10 w-10 text-muted-foreground" />
        <h1 className="text-lg font-bold text-navy">السجل غير موجود</h1>
        <p className="text-sm leading-7 text-muted-foreground">
          السجل الذي تحاول الوصول إليه غير موجود، أو حُذف، أو أن الرابط غير صحيح.
        </p>
        <Button asChild className="mt-2"><Link href="/dashboard">العودة للرئيسية</Link></Button>
      </div>
    </div>
  );
}
