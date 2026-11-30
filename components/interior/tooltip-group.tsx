"use client";

// Adapted from Interior Tooltip Group: delayed pointer, immediate focus, Escape dismissal.
import {
  cloneElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactElement,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function TooltipPortal({
  id,
  label,
  open,
  triggerRef,
  onExitComplete,
}: {
  id: string;
  label: string;
  open: boolean;
  triggerRef: RefObject<HTMLSpanElement | null>;
  onExitComplete: () => void;
}) {
  useEffect(() => {
    if (open) return;
    const timeoutId = setTimeout(onExitComplete, prefersReducedMotion() ? 0 : 120);
    return () => clearTimeout(timeoutId);
  }, [open, onExitComplete]);

  const place = useCallback(
    (node: HTMLSpanElement | null) => {
      if (!node || !triggerRef.current) return;
      const anchor = triggerRef.current.getBoundingClientRect();
      const width = node.offsetWidth;
      const height = node.offsetHeight;
      const above = anchor.top - height - 7;
      node.style.left = `${Math.max(8, Math.min(anchor.left + anchor.width / 2 - width / 2, window.innerWidth - width - 8))}px`;
      node.style.top = `${Math.max(8, Math.min(above >= 8 ? above : anchor.bottom + 7, window.innerHeight - height - 8))}px`;
    },
    [triggerRef],
  );

  if (typeof document === "undefined") return null;

  return createPortal(
    <span ref={place} className="pointer-events-none fixed z-[100] w-max">
      <span
        id={id}
        role="tooltip"
        className={
          open
            ? "interior-tooltip interior-tooltip-in block"
            : "interior-tooltip interior-tooltip-out block"
        }
        style={{ maxWidth: "min(240px, calc(100vw - 16px))" }}
      >
        {label}
      </span>
    </span>,
    document.body,
  );
}

export function Tooltip({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactElement<HTMLAttributes<HTMLElement>>;
  className?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [exiting, setExiting] = useState(false);
  const openRef = useRef(false);
  const trigger = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const show = useCallback(() => {
    clear();
    openRef.current = true;
    setExiting(false);
    setOpen(true);
  }, [clear]);

  const close = useCallback(() => {
    clear();
    if (!openRef.current) return;
    openRef.current = false;
    setExiting(true);
    setOpen(false);
  }, [clear]);

  const handleExitComplete = useCallback(() => {
    if (!openRef.current) {
      setExiting(false);
    }
  }, []);

  useEffect(() => () => clear(), [clear]);

  useEffect(() => {
    if (!open) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("blur", close);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    document.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("blur", close);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
      document.removeEventListener("keydown", escape);
    };
  }, [open, close]);

  return (
    <span
      ref={trigger}
      className={`relative inline-flex ${className}`}
      onPointerEnter={(event) => {
        if (event.pointerType === "touch") return;
        clear();
        timer.current = setTimeout(show, 200);
      }}
      onPointerLeave={close}
      onPointerDown={close}
      onPointerCancel={close}
      onFocus={show}
      onBlur={close}
    >
      {cloneElement(children, {
        "aria-describedby":
          [children.props["aria-describedby"], open ? id : ""]
            .filter(Boolean)
            .join(" ") || undefined,
      })}
      {(open || exiting) && (
        <TooltipPortal
          id={id}
          label={label}
          open={open}
          triggerRef={trigger}
          onExitComplete={handleExitComplete}
        />
      )}
    </span>
  );
}
