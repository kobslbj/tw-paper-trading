"use client";

import { Popover } from "@base-ui/react/popover";
import type { ReactNode } from "react";

/**
 * A term with a dotted underline. Hovering, tapping or focusing it opens a
 * small box with the explanation. The box is drawn outside the panel, so the
 * panel's rounded corners do not cut it off.
 */
export function Explain({
  term,
  children,
}: {
  term: string;
  children: ReactNode;
}) {
  return (
    <Popover.Root>
      <Popover.Trigger
        openOnHover
        delay={120}
        closeDelay={80}
        className="cursor-help rounded-xs text-left underline decoration-muted-foreground/50 decoration-dotted underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        {term}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side="top"
          align="start"
          sideOffset={8}
          className="z-50"
        >
          <Popover.Popup className="max-w-64 rounded-xl border bg-popover px-3 py-2.5 text-xs leading-relaxed text-popover-foreground shadow-lg outline-none">
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
