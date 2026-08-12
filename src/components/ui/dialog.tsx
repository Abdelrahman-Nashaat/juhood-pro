"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;
export const DialogPortal = DialogPrimitive.Portal;

export const DialogOverlay = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-navy/40 backdrop-blur-sm data-[state=open]:animate-overlay-in",
      className
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

export const DialogContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, onInteractOutside, ...props }, ref) => {
  // Keep our own handle on the content node so the dismissal guard below can measure its box.
  const innerRef = React.useRef<HTMLDivElement | null>(null);
  const setRefs = React.useCallback(
    (node: HTMLDivElement | null) => {
      innerRef.current = node;
      if (typeof ref === "function") ref(node);
      // React 19: RefObject صار قابلًا للكتابة، وMutableRefObject مهجور.
      else if (ref) (ref as React.RefObject<HTMLDivElement | null>).current = node;
    },
    [ref]
  );

  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        ref={setRefs}
        className={cn(
          // left-1/2 (physical) + -translate-x-1/2 centers in BOTH directions; start-1/2 under
          // dir=rtl compiles to right:50% which, combined with the physical -translate-x-1/2,
          // pushed every dialog a full width leftward (near-offscreen on mobile).
          // max-h + overflow-y: without them a dialog taller than the viewport is simply cut
          // off with NO way to scroll — the submit button sits below the fold and the form
          // cannot be submitted at all on a laptop. Caught on the 14-field borehole form, but
          // it applied to every long dialog (project, equipment, sample, stratum).
          // 100dvh (not vh) so mobile browser chrome doesn't hide the footer either.
          "fixed left-1/2 top-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-6 shadow-xl data-[state=open]:animate-content-in",
          className
        )}
        onInteractOutside={(e) => {
          // Bug fix (project-wide): a modal Radix Select/Dropdown opened INSIDE a dialog sets
          // `pointer-events:none` on <body> while open. A SECOND click on the (now non-interactive)
          // select trigger therefore falls THROUGH to the dialog overlay, and Radix misreads it as
          // an outside click and dismisses the whole form — the bug the owner hit on every add/edit
          // form. We can't discriminate by DOM state (the dialog is itself modal, so body is always
          // pointer-events:none while open; the select popper has already unmounted by the time this
          // fires). Geometry is the reliable signal: a redirected trigger click lands INSIDE the
          // dialog's box; a genuine dismiss click lands outside it. Suppress only the former.
          const orig = e.detail.originalEvent as { clientX?: number; clientY?: number } | undefined;
          const box = innerRef.current?.getBoundingClientRect();
          if (
            box && orig && typeof orig.clientX === "number" && typeof orig.clientY === "number" &&
            (orig.clientX !== 0 || orig.clientY !== 0) &&
            orig.clientX >= box.left && orig.clientX <= box.right &&
            orig.clientY >= box.top && orig.clientY <= box.bottom
          ) {
            e.preventDefault();
          }
          onInteractOutside?.(e);
        }}
        {...props}
      >
        {children}
        <DialogPrimitive.Close className="absolute end-4 top-4 rounded-md p-1 text-muted-foreground opacity-70 transition hover:bg-muted hover:opacity-100 focus:outline-none">
          <X className="h-4 w-4" />
          <span className="sr-only">إغلاق</span>
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPortal>
  );
});
DialogContent.displayName = DialogPrimitive.Content.displayName;

export function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-1.5 text-start", className)} {...props} />;
}

export function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-start", className)} {...props} />;
}

export const DialogTitle = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title ref={ref} className={cn("font-display text-lg font-bold text-navy", className)} {...props} />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

export const DialogDescription = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description ref={ref} className={cn("text-sm text-muted-foreground", className)} {...props} />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;
