import type { HTMLAttributes, Ref } from "react";
import { cn } from "@/lib/utils";

// Interior Popover's crossfade; positioning, dismissal and focus stay with the host.
export function PopoverSurface({
  ref,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & { ref?: Ref<HTMLDivElement> }) {
  return <div {...props} ref={ref} className={cn("interior-popover", className)} />;
}
