"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useSearchParams } from "next/navigation";
import {
  readProblemFilters,
  writeProblemFilters,
  type ProblemFilters,
} from "@/lib/problems/filters";

const FILTER_CHANGE = "problems-filters-change";
const REPLACE_DEBOUNCE_MS = 150;

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(FILTER_CHANGE, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener("FILTER_CHANGE", onChange);
  };
}

function getQuery() {
  return new URLSearchParams(window.location.search).toString();
}

export function useProblemFilters(topics: readonly string[]) {
  const searchParams = useSearchParams();
  // Synchronous URL subscriptions keep controlled text inputs responsive while
  // Next.js updates its router state. The server snapshot preserves SSR filters.
  const query = useSyncExternalStore(subscribe, getQuery, () =>
    searchParams.toString(),
  );
  const urlFilters = useMemo(
    () => readProblemFilters(new URLSearchParams(query), topics),
    [query, topics],
  );

  const [draft, setDraft] = useState<Partial<ProblemFilters> | null>(null);
  const draftRef = useRef<Partial<ProblemFilters> | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const topicsRef = useRef(topics);

  useEffect(() => {
    topicsRef.current = topics;
  }, [topics]);

  const cancelPending = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      cancelPending();
      draftRef.current = null;
      setDraft(null);
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      cancelPending();
    };
  }, [cancelPending]);

  const commitToUrl = useCallback(
    (patch: Partial<ProblemFilters>, replace: boolean) => {
      const params = new URLSearchParams(window.location.search);
      const next = {
        ...readProblemFilters(params, topicsRef.current),
        ...patch,
        page: patch.page ?? 0,
      };
      const nextQuery = writeProblemFilters(params, next).toString();
      const url = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ""}${window.location.hash}`;
      if (
        url ===
        `${window.location.pathname}${window.location.search}${window.location.hash}`
      ) {
        return;
      }
      if (replace) window.history.replaceState(null, "", url);
      else window.history.pushState(null, "", url);
      window.dispatchEvent(new Event(FILTER_CHANGE));
    },
    [],
  );

  const updateFilters = useCallback(
    (patch: Partial<ProblemFilters>, replace = false) => {
      if (replace) {
        const merged: Partial<ProblemFilters> = {
          ...(draftRef.current ?? {}),
          ...patch,
          page: patch.page ?? 0,
        };
        draftRef.current = merged;
        setDraft(merged);
        cancelPending();
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          const pending = draftRef.current;
          draftRef.current = null;
          setDraft(null);
          if (pending) commitToUrl(pending, true);
        }, REPLACE_DEBOUNCE_MS);
        return;
      }

      cancelPending();
      const merged: Partial<ProblemFilters> = draftRef.current
        ? { ...draftRef.current, ...patch }
        : patch;
      draftRef.current = null;
      setDraft(null);
      commitToUrl(merged, false);
    },
    [cancelPending, commitToUrl],
  );

  const filters = useMemo(
    () => (draft ? { ...urlFilters, ...draft } : urlFilters),
    [urlFilters, draft],
  );

  return { filters, updateFilters };
}
