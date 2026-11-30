// Adapted from Interior Progress Bar, with the host's label and dimensions.
export function ProgressBar({ value, label }: { value: number; label: string }) {
  const fraction = Math.min(1, Math.max(0, value / 100));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      className="h-1 overflow-hidden rounded-full bg-subtle shadow-[inset_0_1px_2px_rgb(0_0_0/0.08)]"
    >
      <span
        aria-hidden="true"
        className="block h-full origin-left rounded-full bg-accent transition-transform duration-300 ease-out"
        style={{ transform: `scaleX(${fraction})` }}
      />
    </div>
  );
}
