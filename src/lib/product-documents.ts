import { brandOf, normalizeProductText } from "./catalog-pick";
import { documentCategory, type DocumentSnapshot } from "./customer-documents";
export type ProductDocument = { id: string; title: string; keywords: string; doc_type: string; media_type: string; file_url: string; created_at?: string };
const norm = (s: string) => normalizeProductText(s).replace(/[–—]/g, "-");
const compactModel = (s:string) => norm(s).replace(/[^a-z0-9.]/g, "");
function modelMatches(text:string, model:string) {
  if (compactModel(text).includes(compactModel(model))) return true;
  // This datasheet states BM3 for 29.9/30/35K and BM4 for 40/50K; its library keywords omit the suffix.
  const family = model.replace(/^sun-((?:29\.9|30|35)k-sg01hp3)-eu-bm3$/, "sun-$1").replace(/^sun-((?:40|50)k-sg01hp3)-eu-bm4$/, "sun-$1");
  if (family !== model && compactModel(text).includes(compactModel(family))) return true;
  // Model family suffixes and descriptive wording vary; retain the electrical family and size.
  const inverter = model.match(/sun-[\d.]+k-sg\d+(?:hp|lp)\d|s6-eh[\d]p[\d.]+k/i)?.[0];
  if (inverter && compactModel(text).includes(compactModel(inverter))) return true;
  const named = model.match(/\b(?:2012emh|bz6248(?:smh)?|fb-l-[\d.]+|hm1d200fa|rmb70100|legend\s*112[sc]|neopower\s*4|maxpower\s*16)\b/i)?.[0];
  return !!named && compactModel(text).includes(compactModel(named));
}
function capacityMatches(text: string, capacity: number) {
  const t = norm(text);
  const ranges = [...t.matchAll(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/g)];
  if (ranges.some((r) => capacity >= Number(r[1]) && capacity <= Number(r[2]))) return true;
  return new RegExp(`(^|[^\\d.])${String(capacity).replace('.', '\\.')}($|[^\\d.])`).test(t);
}
/** Only the quoted product's brand, capacity and stated model/voltage/phase may match. */
export function selectProductDocuments(lines: DocumentSnapshot["lines"], docs: ProductDocument[]) {
  const selected: ProductDocument[] = [];
  for (const category of ["panels", "inverters", "batteries"]) {
    for (const line of lines.filter((l) => l.qty > 0 && documentCategory(l) === category)) {
      const text = [line.name, ...line.specs].join(" ");
      const brand = brandOf(text);
      const models = line.specs.flatMap((s) => {
        const m = s.match(/(?:الموديل|موديل)\s*:\s*([A-Za-z][A-Za-z0-9 ./+()_-]*)/);
        return m?.[1] ? [norm(m[1].trim())] : [];
      });
      const cap = norm(line.name).match(category === "panels" ? /(\d+(?:\.\d+)?)\s*(?:وات|واط|w\b)/ : /(\d+(?:\.\d+)?)\s*(?:كيلو|kwh|kw)/);
      const unitText = (d: ProductDocument) => norm(`${d.title} ${d.keywords}`);
      const matches = docs.filter((d) => {
        if (d.media_type !== "pdf" || d.doc_type !== "datasheet" || !brand || brandOf(unitText(d)) !== brand) return false;
        const t = unitText(d);
        if (models.length) { if (!models.some((m) => modelMatches(t,m))) return false; }
        else if (!cap || !capacityMatches(t, Number(cap[1]))) return false;
        if (category === "batteries") {
          if (/_HV/.test(line.key) && /low voltage|lv battery|16 lv|جهد منخفض/.test(t)) return false;
          if (/_LV/.test(line.key) && /high voltage|high-voltage|عالي الجهد|جهد عالي/.test(t)) return false;
        }
        if (category === "inverters") {
          const three = /_3P|3\s*فاز|ثلاثي/.test(line.key + line.name);
          const single = /_1P|سنجل|single/i.test(line.key + line.name);
          if (three && /single phase|single-phase|سنجل|احادي|lp1|hp1/i.test(t)) return false;
          if (single && /three phase|three-phase|ثلاثي|lp3|hp3/i.test(t)) return false;
          if (/_HV/.test(line.key) && /low voltage|جهد منخفض|lp[13]/i.test(t)) return false;
          if (/_LV/.test(line.key) && /high voltage|جهد عالي|hp[13]/i.test(t)) return false;
        }
        return true;
      }).sort((a,b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));
      const found = matches[0];
      if (!found) throw new Error(`لا يتوفر كتالوج مطابق للصنف: ${line.name}. لم يُجهّز ملف ناقص.`);
      if (!selected.some((d) => d.file_url === found.file_url || d.id === found.id)) selected.push(found);
    }
  }
  if (!selected.length) throw new Error("لا توجد منتجات ذات كتالوجات في عرض السعر");
  if (selected.length > 8) throw new Error("عدد كتالوجات العرض يتجاوز حجم الملف المدعوم");
  return selected;
}
