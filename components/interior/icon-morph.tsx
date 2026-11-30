// Interior Icon Morph's controlled SVG checkmark draw-in, adapted to CSS transitions.
export function CheckMorph({ checked }: { checked: boolean }) {
  return (
    <svg aria-hidden="true" className="h-4 w-4 text-white" viewBox="0 0 12 12" fill="none">
      <path
        d="M2.6 6.3 L4.9 8.6 L9.4 3.6"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          strokeDasharray: 14,
          strokeDashoffset: checked ? 0 : 14,
          opacity: checked ? 1 : 0,
          transition: "stroke-dashoffset 180ms cubic-bezier(.23, 1, .32, 1), opacity 140ms ease-out",
        }}
      />
    </svg>
  );
}
