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
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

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
  const reduced = useReducedMotion();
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
    <AnimatePresence onExitComplete={onExitComplete}>
      {open && (
        <span ref={place} className="pointer-events-none fixed z-[100] w-max">
          <motion.span
            id={id}
            role="tooltip"
            className="interior-tooltip block"
            style={{ maxWidth: "min(240px, calc(100vw - 16px))" }}
            initial={reduced ? false : { opacity: 0, scale: 0.9, y: 7 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: reduced ? 0 : 0.12 } }}
            transition={
              reduced
                ? { duration: 0 }
                : { type: "spring", stiffness: 560, damping: 34, mass: 0.6 }
            }
          >
            {label}
          </motion.span>
        </span>
      )}
    </AnimatePresence>,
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
