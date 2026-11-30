"use client";

import { useState } from "react";

// Interior Pagination's reserved number slot and directional transition.
export function PageNumber({ page, count }: { page: number; count: number }) {
  const [state, setState] = useState({ prev: page, changed: false });
  if (state.prev !== page) {
    setState({ prev: page, changed: true });
  }
  return (
    <span className="inline-flex items-center gap-[.4ch] text-sm text-muted" aria-live="polite">
      Page{" "}
      <span className="inline-grid justify-items-center tabular-nums" style={{ minWidth: `${String(count).length}ch` }}>
        <span key={page} className={state.changed ? "interior-page-num" : undefined}>
          {page}
        </span>
      </span>{" "}
      of {count}
    </span>
  );
}
