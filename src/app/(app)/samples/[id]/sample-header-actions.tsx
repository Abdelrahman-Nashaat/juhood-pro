"use client";

import * as React from "react";
import Link from "next/link";
import { Pencil, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Sample } from "@/lib/types";
import { SampleEditDialog } from "../sample-actions";

/**
 * Header actions for one sample. Thin on purpose: the edit dialog already exists for the
 * list page, so this reuses it rather than growing a second form that can drift from it.
 */
export function SampleHeaderActions({ sample, canEdit }: { sample: Sample; canEdit: boolean }) {
  const [editOpen, setEditOpen] = React.useState(false);

  return (
    <>
      <Button variant="outline" asChild>
        <Link href={`/samples/labels?ids=${sample.id}`}>
          <Printer className="h-4 w-4" /> طباعة ملصق
        </Link>
      </Button>
      {canEdit && (
        <Button variant="outline" onClick={() => setEditOpen(true)}>
          <Pencil className="h-4 w-4" /> تعديل
        </Button>
      )}
      <SampleEditDialog sample={sample} open={editOpen} onOpenChange={setEditOpen} />
    </>
  );
}
