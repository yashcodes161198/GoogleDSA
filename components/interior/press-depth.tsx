"use client";

// Adapted from interior.dev/press-depth (MIT); see LICENSE and README.md.
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export const PressButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement>
>(({ className, ...props }, ref) => (
  <button {...props} ref={ref} className={cn("interior-press", className)} />
));
PressButton.displayName = "PressButton";
