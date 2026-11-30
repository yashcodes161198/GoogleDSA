// Interior Sortable Table's rotating arrow; retain the app's three-state sort and native table.
import { ArrowUp, ArrowUpDown } from "lucide-react";

export function SortIndicator({ direction }: { direction: "ascending" | "descending" | "none" }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 transition-transform duration-150 ease-out"
      style={{ transform: direction === "descending" ? "rotate(180deg)" : "rotate(0deg)" }}
    >
      {direction === "none" ? <ArrowUpDown size={12} /> : <ArrowUp size={12} />}
    </span>
  );
}
