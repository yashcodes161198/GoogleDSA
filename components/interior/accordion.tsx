import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Interior Accordion's panel arrival; retain natural height for live form fields and popovers.
export function Disclosure({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("interior-disclosure", className)}>{children}</div>;
}
