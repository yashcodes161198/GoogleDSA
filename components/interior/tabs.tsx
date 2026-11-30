// Interior Tabs' active selection pill; the host keeps its link/button semantics.
export function SelectionIndicator({ active }: { id: string; active: boolean }) {
  if (!active) return null;
  return <span aria-hidden="true" className="interior-selection interior-fade-in" />;
}
