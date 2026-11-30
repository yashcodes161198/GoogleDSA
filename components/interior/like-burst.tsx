"use client";

// Interior Like Burst's visual feedback; favorite persistence stays with the caller.
import { useEffect, useState, type ReactNode, type HTMLAttributes } from "react";
import { motion, useReducedMotion } from "motion/react";
import { PressButton } from "./press-depth";

const SPARKS = Array.from({ length: 8 }, (_, i) => {
  const h = (((i + 1) * 2654435761) % 997) / 997;
  const angle = (i / 8) * Math.PI * 2 - Math.PI / 2 + (h - 0.5) * 0.4;
  const distance = 13 + h * 9;
  return {
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance,
    size: h > 0.5 ? 4 : 3,
    delay: h * 0.05,
  };
});

function LikeBurstSparks({ onDone }: { onDone: () => void }) {
  const reduced = useReducedMotion();

  useEffect(() => {
    const id = setTimeout(onDone, reduced ? 0 : 520);
    return () => clearTimeout(id);
  }, [onDone, reduced]);

  if (reduced) return null;

  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-1/2 size-0"
    >
      {SPARKS.map((spark, i) => (
        <motion.span
          key={i}
          className="absolute rounded-sm bg-amber-400"
          style={{
            width: spark.size,
            height: spark.size,
            marginLeft: -spark.size / 2,
            marginTop: -spark.size / 2,
          }}
          initial={{ x: 0, y: 0, scale: 0.6, opacity: 0.85 }}
          animate={{ x: spark.x, y: spark.y, scale: 1, opacity: 0 }}
          transition={{
            duration: 0.44,
            delay: spark.delay,
            ease: [0.23, 1, 0.32, 1],
          }}
        />
      ))}
    </span>
  );
}

export function LikeBurst({
  active,
  onToggle,
  disabled,
  label,
  children,
  className,
  ...props
}: {
  active: boolean;
  onToggle: () => void;
  disabled?: boolean;
  label: string;
  children: ReactNode;
  className?: string;
} & HTMLAttributes<HTMLButtonElement>) {
  const [burst, setBurst] = useState(0);

  return (
    <PressButton
      {...props}
      type="button"
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      className={className}
      onClick={() => {
        if (!active) setBurst((n) => n + 1);
        else if (burst > 0) setBurst(0);
        onToggle();
      }}
    >
      <span
        className="relative inline-flex transition-transform duration-150 ease-out"
        style={{ transform: active ? "scale(1)" : "scale(0.94)" }}
      >
        {children}
        {active && burst > 0 && (
          <LikeBurstSparks key={burst} onDone={() => setBurst(0)} />
        )}
      </span>
    </PressButton>
  );
}
