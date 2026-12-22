import { remoteList, REMOTE_ORIGIN } from "./catalog-remote.server";
import { brandOf } from "./catalog-pick";
import type { DocumentSnapshot } from "./customer-documents";
import type { ProductDocument } from "./product-documents";
import { selectProductDocuments } from "./product-documents";
import { z } from "zod";

// Official manufacturer datasheet, verified to include SUN-125K-SG02HP3-EU-GM10.
const deye125: ProductDocument = {
  id: "manufacturer-deye-125", title: "Deye 100-125K", doc_type: "datasheet", media_type: "pdf",
  keywords: "Deye SUN-100K-SG02HP3-EU-GM10 SUN-125K-SG02HP3-EU-GM10 Three Phase High Voltage",
  file_url: "https://www.deyeinverter.com/deyeinverter/2025/10/23/%E3%80%90B%E3%80%91Datasheet_SUN-100-125K-SG02HP3-EU-GM10_20251023_en.pdf",
};
const deye12: ProductDocument = {
  id:"manufacturer-deye-12-3p",title:"Deye 5-12K SG04LP3",doc_type:"datasheet",media_type:"pdf",
  keywords:"Deye SUN-12K-SG04LP3-EU Three Phase Low Voltage",
  file_url:"https://www.deyeinverter.com/deyeinverter/2025/04/29/datasheet_sun-5-12k-sg04lp3_250427_en.pdf",
};
const profiles = z.object({ profiles: z.array(z.object({ catalog_id: z.string(), models: z.array(z.string()).nullish() })) });
/** Bounded, request-local source metadata; no historical local library or untrusted fetch URLs. */
export async function productDocumentLibrary(lines: DocumentSnapshot["lines"], requestedBrands: string[] = []): Promise<ProductDocument[]> {
  const docs: ProductDocument[] = (await remoteList()).catalogs;
  const brands = [...new Set([...requestedBrands, ...lines.map(l => brandOf([l.name,...l.specs].join(" "))).filter((b): b is string => !!b)])].slice(0,6);
  for (const brand of brands) {
    const response = await fetch(`${REMOTE_ORIGIN}/api/public/library-specs-export?${new URLSearchParams({mode:"profiles",q:brand,limit:"40"})}`, { redirect:"manual",signal:AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error("تعذر قراءة موديلات مصدر الكتالوجات؛ حاول مجدداً");
    for (const profile of profiles.parse(await response.json()).profiles) {
      const doc = docs.find(d => d.id === profile.catalog_id);
      if (doc) doc.keywords += " " + (profile.models ?? []).join(" ");
    }
  }
  // Only fills a source gap with the same product's official datasheet, never another capacity/brand.
  for (const [key, official] of [["INV_DEYE_125K_3P_HV",deye125],["INV_DEYE_12K_3P",deye12]] as const) {
    const line=lines.find(l=>l.key===key && l.qty>0);
    if (!line) continue;
    try { selectProductDocuments([line],docs); } catch { docs.push(official); }
  }
  return docs;
}

/** The same enriched source and verified manufacturer gaps serve free-text requests too. */
export async function assistantCatalogLibrary(brand: string, capacity: number | null) {
  const docs = await productDocumentLibrary([], [brand]);
  const { pickCatalog } = await import("./catalog-pick");
  if (brand === "deye" && pickCatalog(docs, brand, capacity).kind === "none") {
    if (capacity === 125) docs.push(deye125);
    // 12 kW needs phase information; do not silently substitute the three-phase file.
  }
  return docs;
}