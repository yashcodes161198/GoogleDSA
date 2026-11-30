"use client";

import { useState } from "react";

// Interior Value Flash's keyed number transition, without changing score semantics.
export function ValueFlash({ value }: { value: number }) {
  const [state, setState] = useState({ prev: value, changed: false });
  if (state.prev !== value) {
    setState({ prev: value, changed: true });
  }
  return (
    <span className="relative inline-grid tabular-nums">
      <span key={value} className={state.changed ? "interior-value-flash" : undefined}>
        {value}
      </span>
    </span>
  );
}
