// Read-only access to the approved source. Never copy files or fall back to another library.
import { CATALOG_ORIGIN, parseSourceLibrary } from "./catalog-source";
import { z } from "zod";
import { brandOf, matchesProductBrand, pickCatalog, productRequest, isTechnicalQuestion, matchesRequestedModel, contextualCatalogText } from "./catalog-pick";
export const REMOTE_ORIGIN = CATALOG_ORIGIN;
export type RemoteList = ReturnType<typeof parseSourceLibrary>;
export type RemoteCatalog = RemoteList["catalogs"][number];
export type RemoteFile = { id: string; file_url: string | null; category: string | null };
export async function remoteList(): Promise<RemoteList> {
  const response = await fetch(`${REMOTE_ORIGIN}/api/public/library-export`, {
    signal: AbortSignal.timeout(20_000), redirect: "manual",
  });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json"))
    throw new Error("تعذر الوصول إلى مصدر الكتالوجات المعتمد. حاول مرة أخرى.");
  return parseSourceLibrary(await response.json());
}
export async function remoteFile(id: string): Promise<RemoteFile | null> {
  const list = await remoteList();
  const entry = list.catalogs.find((c) => c.id === id);
  return entry ? { id: entry.id, file_url: entry.file_url, category: entry.category_id } : null;
}
export const absolute = (u: string) => new URL(u, REMOTE_ORIGIN).href;

const profileSchema = z.object({
  catalog_id: z.string().uuid(), title: z.string(),
  summary: z.object({ ar: z.string().nullish(), en: z.string().nullish() }).nullish(),
  product_type: z.string().nullish(), models: z.array(z.string()).nullish(),
  specs: z.array(z.object({ model: z.string(), key_specs: z.string() })).nullish(),
  specs_status: z.string().nullish(), specs_note: z.string().nullish(),
});
const profilesSchema = z.object({ profiles: z.array(profileSchema) });
const chunksSchema = z.object({ chunks: z.array(z.object({
  page: z.number().int(), content: z.string(),
})) });
export type RemoteProfile = z.infer<typeof profileSchema>;
type ProductContext = { profiles: RemoteProfile[]; pages: { title: string; page: number; content: string }[]; unavailable: boolean };

async function sourceSpecs(params: Record<string, string>) {
  const response = await fetch(`${REMOTE_ORIGIN}/api/public/library-specs-export?${new URLSearchParams(params)}`, {
    signal: AbortSignal.timeout(20_000), redirect: "manual",
  });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json"))
    throw new Error("تعذر قراءة مواصفات المصدر المعتمد.");
  return response.json() as Promise<unknown>;
}

/** Bounded, read-only retrieval: never persist profiles or download PDF files. */
export async function remoteProductContext(questions: string[]): Promise<ProductContext> {
  const latest = questions.at(-1) ?? "";
  const parts = latest.split(/\s+(?:مع|with|and|versus|vs\.?|مقابل)\s+/i).filter((q) => brandOf(q)).slice(0, 2);
  if (isTechnicalQuestion(latest) && parts.length > 1) {
    const results = [];
    for (const part of parts) results.push(await remoteProductContext([part]));
    return {
      profiles: [...new Map(results.flatMap((r) => r.profiles).map((p) => [p.catalog_id, p])).values()],
      pages: results.flatMap((r) => r.pages), unavailable: results.some((r) => r.unavailable),
    };
  }
  const previous = [...questions.slice(0, -1)].reverse().find((q) => brandOf(q)) ?? "";
  const resolved = contextualCatalogText(latest, previous);
  const productQuestion = brandOf(resolved) ? resolved : previous || latest;
  const brand = brandOf(productQuestion);
  const { kw } = productRequest(productQuestion);
  // The source uses literal substring search, not AND search ("Solis 50" misses ranges).
  const q = (brand ? kw == null ? brand : String(kw) : latest).trim().slice(0, 160);
  if (!q) return { profiles: [], pages: [], unavailable: false };
  try {
    let profiles = profilesSchema.parse(await sourceSpecs({ mode: "profiles", q, limit: "12" })).profiles;
    if (brand && kw != null) {
      // Numeric substring search misses model families and profiles containing only model codes.
      const byBrand = profilesSchema.parse(await sourceSpecs({ mode: "profiles", q: brand, limit: "40" })).profiles;
      profiles = [...new Map([...profiles, ...byBrand].map((p) => [p.catalog_id, p])).values()];
    }
    if (brand) profiles = profiles.filter((p) => matchesProductBrand(`${p.title} ${(p.models ?? []).join(" ")}`, brand));
    profiles = profiles.filter((p) => matchesRequestedModel(`${p.title} ${(p.models ?? []).join(" ")}`, productQuestion));
    if (brand && kw != null) {
      const match = pickCatalog(profiles.map((p) => ({ id: p.catalog_id, title: p.title,
        keywords: [(p.models ?? []).join(" "), ...(p.specs ?? []).map((s) => s.key_specs)].join(" "), doc_type: "datasheet" })), brand, kw, "datasheet", productQuestion);
      // Ambiguity is evidence for a clarification, not permission to choose another family.
      profiles = match.kind === "one" ? profiles.filter((p) => p.catalog_id === match.cat.id) : match.kind === "ask" ? profiles : [];
    }
    profiles = profiles.slice(0, 4);
    const pages: { title: string; page: number; content: string }[] = [];
    for (const profile of profiles.slice(0, 2)) {
      try {
        const result = chunksSchema.parse(await sourceSpecs({ mode: "chunks", catalog_id: profile.catalog_id, limit: "6" }));
        for (const chunk of result.chunks.slice(0, 6)) {
          // Bad extraction is not reliable evidence; the profile remains available.
          if ((chunk.content.match(/[\uFB50-\uFEFF]/g)?.length ?? 0) > 20 || /\/gid\d+/.test(chunk.content)) continue;
          pages.push({ title: profile.title, page: chunk.page, content: chunk.content.slice(0, 2500) });
        }
      } catch { /* Optional page text must not discard available source specifications. */ }
    }
    return { profiles, pages, unavailable: false };
  } catch {
    return { profiles: [], pages: [], unavailable: true };
  }
}
