import { unstable_cache } from "next/cache";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { createClient } from "@/lib/supabase/server";
import { enrichProblemsFromCsv } from "@/lib/problems-enrich";
import { readAllPages, READ_PAGE_SIZE } from "@/lib/read-all-pages";
import type { Problem } from "@/lib/types";

export const PROBLEMS_CATALOG_TAG = "problems-catalog";
const CATALOG_TTL_SECONDS = 300;

function createServerCatalogClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Server catalog client requires SUPABASE_SERVICE_ROLE_KEY.");
  return createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

type CatalogClient =
  | Awaited<ReturnType<typeof createClient>>
  | ReturnType<typeof createServerCatalogClient>;

type MemoryCacheEntry = {
  problems: Problem[];
  expiresAt: number;
};

type CatalogCacheState = {
  memoryCache: MemoryCacheEntry | null;
  memoryInFlight: Promise<Problem[]> | null;
  cacheGeneration: number;
};

const globalForCatalogCache = globalThis as typeof globalThis & {
  __googleDsaProblemsCatalogCache?: CatalogCacheState;
};

function getCacheState(): CatalogCacheState {
  if (!globalForCatalogCache.__googleDsaProblemsCatalogCache) {
    globalForCatalogCache.__googleDsaProblemsCatalogCache = {
      memoryCache: null,
      memoryInFlight: null,
      cacheGeneration: 0,
    };
  }
  return globalForCatalogCache.__googleDsaProblemsCatalogCache;
}

async function fetchProblemsCatalog(client: CatalogClient): Promise<Problem[]> {
  const problems = await readAllPages<Problem, string>(
    (after) => {
      const query = client
        .from("problems")
        .select("id,slug,title,difficulty,frequency,acceptance_rate,link,links,topics", { count: "exact" })
        .order("id", { ascending: true })
        .limit(READ_PAGE_SIZE);
      return after === null ? query : query.gt("id", after);
    },
    (row) => row.id,
  );
  return enrichProblemsFromCsv(problems).sort(
    (a, b) => b.frequency - a.frequency || a.id.localeCompare(b.id),
  );
}

const getNextCachedProblemsCatalog = unstable_cache(
  async () => fetchProblemsCatalog(createServerCatalogClient()),
  ["problems-catalog-v1", process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""],
  {
    tags: [PROBLEMS_CATALOG_TAG],
    revalidate: CATALOG_TTL_SECONDS,
  },
);

export function invalidateProblemsCatalogCache() {
  const state = getCacheState();
  state.cacheGeneration += 1;
  state.memoryCache = null;
  state.memoryInFlight = null;
}

// Callers must authenticate the user before invoking this shared read-only catalog loader.
export async function getCachedProblemsCatalog(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<Problem[]> {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return getNextCachedProblemsCatalog();
  }

  const state = getCacheState();
  const now = Date.now();
  if (state.memoryCache && state.memoryCache.expiresAt > now) {
    return state.memoryCache.problems;
  }
  if (state.memoryInFlight) {
    return state.memoryInFlight;
  }

  const generation = state.cacheGeneration;
  const pending = fetchProblemsCatalog(supabase)
    .then((problems) => {
      if (state.cacheGeneration === generation) {
        state.memoryCache = {
          problems,
          expiresAt: Date.now() + CATALOG_TTL_SECONDS * 1000,
        };
      }
      return problems;
    })
    .finally(() => {
      if (state.memoryInFlight === pending) {
        state.memoryInFlight = null;
      }
    });

  state.memoryInFlight = pending;
  return pending;
}
