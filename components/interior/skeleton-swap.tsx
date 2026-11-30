import type { ReactNode } from "react";

// Interior Skeleton Swap's arrival fade. No minimum delay or extra scroll container.
export function SkeletonSwap({
  ready,
  fallback,
  children,
}: {
  ready: boolean;
  fallback: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      aria-busy={!ready}
      className={
        ready
          ? "opacity-100 transition-opacity duration-200 ease-out"
          : "opacity-70 transition-opacity duration-200 ease-out"
      }
    >
      {ready ? children : fallback}
    </div>
  );
}
