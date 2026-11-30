// Interior Loading Button's overlapping faces, controlled by the existing action.
export function LoadingLabel({ pending, idle, busy }: { pending: boolean; idle: string; busy: string }) {
  return (
    <span className="inline-grid items-center" aria-live="polite">
      {[idle, busy].map((label, index) => {
        const visible = pending === (index === 1);
        return (
          <span
            key={index}
            aria-hidden={!visible}
            className="col-start-1 row-start-1 inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-[opacity,transform] duration-200 ease-out"
            style={{
              opacity: visible ? 1 : 0,
              transform: visible ? "translateY(0)" : "translateY(3px)",
            }}
          >
            {index === 1 && (
              <svg
                aria-hidden="true"
                width="12"
                height="12"
                viewBox="0 0 12 12"
                fill="none"
                className={pending ? "motion-safe:animate-spin" : ""}
              >
                <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.5" opacity=".22" />
                <path d="M10.5 6A4.5 4.5 0 0 0 6 1.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            )}
            {label}
          </span>
        );
      })}
    </span>
  );
}
