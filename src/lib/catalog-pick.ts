// Pure logic: turn "أرسل كتالوج سوليس 50" into one matching catalog.
export type PickCat = {
  id: string;
  title: string;
  keywords: string;
  created_at?: string;
  doc_type?: string;
  brand?: string;
};

const BRANDS: [RegExp, string][] = [
  [/سول[يى]?[سز]|solis/i, "solis"],
  [/دا[يى]|ديي|deye/i, "deye"],
  [/بايلونتك|بيلونتك|بايلنتك|بيلنتك|بايلون|بيلون|بلونتك|pylon\s*tech/i, "pylontech"],
  [/سانتك|سنتك|صنتك|صن تك|suntech/i, "suntech"],
  [/هايث[يى]وم|ه[يى]ث[يى]وم|hithium/i, "hithium"],
  [/ل[يى]و? ?باور|لاي ?باور|lipower|li ?power/i, "lipower"],
  [/ف[يى]د[يو]?و?س|fidus/i, "fidus"],
  [/ه[يى]رو|هيروي|heroee/i, "heroee"],
];
const digits = (s: string) =>
  s
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

export function brandOf(s: string): string | null {
  const t = normalizeProductText(s);
  if (/\buf\s*5000\b/i.test(t)) return "pylontech";
  const direct = BRANDS.find(([r]) => r.test(t))?.[1];
  if (direct) return direct;
  // A unique one-character typo in a long brand name is safe to resolve; short names are not.
  const aliases: [string, string][] = [["بايلونتك", "pylontech"], ["بايلنتك", "pylontech"], ["pylontech", "pylontech"], ["suntech", "suntech"], ["hithium", "hithium"], ["lipower", "lipower"]];
  const found = new Set<string>();
  for (const word of t.match(/[a-z\u0621-\u064A]+/g) ?? []) {
    if (word.length < 6) continue;
    for (const [alias, brand] of aliases) {
      if (Math.abs(alias.length - word.length) > 1) continue;
      const distance = Array.from({ length: word.length + 1 }, (_, i) => i);
      for (let j = 1; j <= alias.length; j++) {
        let previous = distance[0]!;
        distance[0] = j;
        for (let i = 1; i <= word.length; i++) {
          const old = distance[i]!;
          distance[i] = Math.min(distance[i - 1]! + 1, old + 1, previous + (word[i - 1] === alias[j - 1] ? 0 : 1));
          previous = old;
        }
      }
      if (distance[word.length]! <= 1) found.add(brand);
    }
  }
  return found.size === 1 ? [...found][0]! : null;
}

export const normalizeProductText = (s: string) =>
  digits(s)
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[\u064B-\u065F\u0640]/g, "")
    .replace(/([\u0621-\u064A])(?=\d)/g, "$1 ")
    .replace(/(?<=\d)([\u0621-\u064A])/g, " $1");

export function productRequest(text: string) {
  const t = normalizeProductText(text);
  // Numbers embedded in a model (M5A, UF5000) are not a stated capacity.
  const capacityText = t.replace(/[a-z]+(?=\d)/gi, (word) => brandOf(word) ? " " : word);
  const kw = capacityText.match(/(?:^|[^a-z\d.])(\d+(?:\.\d+)?)(?![a-z\d.])/i);
  const brand =
    brandOf(t) ??
    t
      .replace(
        /اريد|ابغي|ابغى|هات|ارسل(?:ي|لي)?|اعطني|ممكن|لو سمحت|كتالوج|كاتالوج|catalog|مواصفات|specifications?|specs?|ما هي|ماهي|ما|هي|المنتج|ملف|pdf|كيلو(?:وات)?|ساعة|وات|\d+(?:\.\d+)?|[؟?،,]/gi,
        " ",
      )
      .trim();
  return { brand, kw: kw ? Number(kw[1]) : null };
}

/** Engineering questions are not requests for a compatibility PDF or installation manual. */
export function isTechnicalQuestion(text: string): boolean {
  const t = normalizeProductText(text);
  const fileRequest = /كتالوج|كاتالوج|داتا\s*شيت|datasheet|catalog|pdf|ملف|قائمة|جدول|شهادة|دليل|manual/.test(t);
  return !fileRequest && /تتوافق|يتوافق|توافق|متوافق|compatible|compatibility|كيف.*(?:اربط|اوصل|اتصل|ركب)|طريقة.*(?:ربط|توصيل|تركيب)|هل.*(?:يركب|يعمل|يدعم|ينفع)/.test(t);
}

/** Model/family identity is separate from capacity, and survives document follow-ups. */
export function productModel(text: string): string | null {
  const t = normalizeProductText(text);
  return t.match(/\buf\s*5000\b/i)?.[0]?.replace(/\s/g, "") ??
    t.match(/\bfb-l-[\d.]+(?:-pro|-pk)?\b/i)?.[0] ??
    t.match(/(?:fidus|ف[يى]دوس)(?:\s+(?:plus|pro|بلس|برو))?/i)?.[0] ??
    t.match(/\bm[15](?:a|c|d)?(?:-\d+)?\b/i)?.[0] ?? null;
}

export function matchesRequestedModel(text: string, requested: string): boolean {
  const model = productModel(requested);
  if (!model) return true;
  const t = normalizeProductText(text);
  if (/fidus|ف[يى]دوس/.test(model)) {
    if (!/fidus|ف[يى]دوس/.test(t)) return false;
    if (/pro|برو/.test(model)) return /pro|برو/.test(t);
    if (/plus|بلس/.test(model)) return /plus|بلس/.test(t);
    return true;
  }
  return new RegExp(`(?:^|[^a-z0-9])${model.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z0-9])`, "i").test(t);
}

export function matchesProductBrand(text: string, brand: string) {
  const known = BRANDS.find(([, b]) => b === brand);
  return known ? known[0].test(normalizeProductText(text)) || brandOf(text) === brand : normalizeProductText(text).includes(brand);
}

export function documentType(text: string): string {
  if (/datasheet|data ?sheet|داتا ?شيت|داتاشيت/i.test(text)) return "datasheet";
  if (/فيديو|فديو|video/i.test(text)) return "video";
  if (/شهاد|مطابق|certificate|declaration/i.test(text)) return "certificate";
  if (/توافق|compatibility|matching/i.test(text)) return "compatibility";
  if (/ضمان|warranty/i.test(text)) return "warranty";
  if (/دليل|دليلات|manual/i.test(text)) return "manual";
  if (/طريقة التركيب|تركيب/i.test(text)) return "guide";
  if (/إرشاد|ارشاد|guide/i.test(text)) return "guide";
  return "datasheet";
}

/** Detects a catalog request; returns brand and optional power in kW. */
export function parseCatalogRequest(text: string): { brand: string; kw: number | null } | null {
  const t = digits(text);
  if (isTechnicalQuestion(t)) return null;
  if (
    !/كتالوج|كاتالوج|كتلوج|كتالوك|كاتلوج|كتالوق|داتا ?شيت|داتاشيت|datasheet|data ?sheet|catalog|بروشور|نشرة|دليل|دليلات|manual|شهاد|certificate|فيديو|فديو|video|ضمان|warranty|توافق|compatibility|guide|إرشاد|ارشاد|طريقة التركيب|تركيب/i.test(
      t,
    )
  )
    return null;
  const brand = productRequest(t).brand;
  if (!brand) return null;
  return { brand, kw: productRequest(t).kw };
}

/** Resolve only an unambiguous document follow-up; never replace an explicitly named product. */
export function contextualCatalogText(text: string, previous?: string): string {
  if (!previous || isTechnicalQuestion(text)) return text;
  const explicitModel = productModel(text);
  if (explicitModel && !/كتالوج|catalog|دليل|manual/i.test(text) && /كتالوج|catalog|دليل|manual/i.test(previous))
    return `كتالوج ${text} ${brandOf(text) ?? brandOf(previous) ?? ""}`;
  if (explicitModel && !brandOf(text)) return `${text} ${brandOf(previous) ?? ""}`;
  if (brandOf(text)) return text;
  const t = normalizeProductText(text);
  if (/دليله|دليلها|كتالوجه|كتالوجها|ملفه|ملفها|شهادته|ضمانه/.test(t)) {
    const type = /دليل/.test(t)
      ? "دليل"
      : /شهاد/.test(t)
        ? "شهادة"
        : /ضمان/.test(t)
          ? "ضمان"
          : "كتالوج";
    return `${type} ${previous}`;
  }
  if (/^(?:اقصد\s*)?[\d.]+\s*(?:كيلو(?:وات)?(?:\s*ساعة)?|kw|kwh|وات|w)?\s*(?:اقصد)?[؟?!]*$/i.test(t)) {
    const brand = brandOf(previous);
    return `${/كتالوج|catalog|دليل|manual/i.test(previous) ? "كتالوج " : ""}${brand ?? previous.replace(/[\d٠-٩۰-۹]+(?:\.[\d٠-٩۰-۹]+)?/g, "")} ${text}`;
  }
  return text;
}

export function nextProductReference(text: string, previous = ""): string {
  if (isTechnicalQuestion(text)) return previous;
  const resolved = contextualCatalogText(text, previous);
  return brandOf(resolved) || productModel(resolved) ? resolved : previous;
}

function covers(c: PickCat, kw: number): number {
  let s = 0;
  const model = digits(`${c.title} ${c.keywords}`);
  // A five-kilo residential request must never match PowerCube M5 by its model digit.
  if (kw >= 5 && kw < 6 && /pylon|بايلون|fidus|فيدوس/i.test(model) && /\bm[15](?:a|c|d)?(?:-|\b)/i.test(model)) return 0;
  for (const r of model.matchAll(/\((\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\)/g)) {
    if (kw >= Number(r[1]) - 0.5 && kw <= Number(r[2]) + 0.5)
      s = Math.max(s, 9 + 1 / Math.max(1, Number(r[2]) - Number(r[1])));
  }
  const title = digits(c.title).replace(/[–—]/g, "-");
  const titleRanges = [...title.matchAll(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/g)];
  for (const r of titleRanges) {
    const low = Number(r[1]),
      high = Number(r[2]);
    if (kw >= low - 0.5 && kw <= high + 0.5) s = Math.max(s, 7 + 1 / Math.max(1, high - low));
  }
  const explicit = [
    ...model.matchAll(/(\d+(?:\.\d+)?)\s*(?:kwh|kw|k(?=[^a-z]|$)|كيلو|وات|w(?=[^a-z]|$))/gi),
  ].map((r) => Number(r[1]));
  const exact = new RegExp(
    `(^|[^\\d.])${kw}(?![\\d.])\\s*(?:kwh|kw|k(?=[^a-z]|$)|كيلو|وات|w(?=[^a-z]|$))`,
    "i",
  ).test(model);
  if (
    !titleRanges.length &&
    explicit.length &&
    !explicit.includes(kw) &&
    !explicit.some((n) => Number.isInteger(kw) && n > kw && n < kw + 0.5) &&
    (c.doc_type || documentType(c.title)) === "datasheet"
  )
    return 0;
  if (explicit.includes(kw) || exact) s = Math.max(s, 8);
  // Model codes carry the capacity without a unit: FB-L-16 is the 16 kWh unit.
  if (new RegExp(`(^|[^a-z\\d.])${kw}(?![a-z\\d.])`, "i").test(model)) s = Math.max(s, 6);
  // "5 kW" asks for the 5.12 unit: whole-number requests match a decimal model code.
  if (Number.isInteger(kw) && new RegExp(`(^|[^a-z\\d.])${kw}\\.\\d+(?![a-z\\d.])`).test(model))
    s = Math.max(s, 6);
  if (kw === 5 && /5\.12\s*(?:kwh|كيلو)/i.test(model)) s = Math.max(s, 8);
  if ((kw === 5 || kw === 5.12) && /\buf\s*5000\b/i.test(model)) s = Math.max(s, 8);
  const words = digits(`${c.title} ${c.keywords}`).replace(/[–—]/g, "-");
  for (const r of words.matchAll(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/g)) {
    if (kw >= Number(r[1]) - 0.5 && kw <= Number(r[2]) + 0.5) s = Math.max(s, 5);
  }
  if (new RegExp(`(^|[^\\d.])${kw}(?![\\d.])\\s*(k|kw|كيلو)`, "i").test(words)) s = Math.max(s, 3);
  if (new RegExp(`(^|[^\\d.])${kw}(?![\\d.])\\s*(w|وات)`, "i").test(words)) s = Math.max(s, 3);
  // Brand-wide papers (warranty, compatibility, declaration) carry no capacity: keep them as a fallback.
  const type = c.doc_type || documentType(c.title);
  const hasCapacity =
    /\d+(?:\.\d+)?\s*(?:kwh|kw|k(?=[^a-z]|$)|كيلو|وات|w(?=[^a-z]|$))/i.test(model) ||
    /\d+\s*-\s*\d+/.test(words);
  if (!s && ["warranty", "compatibility", "certificate"].includes(type) && !hasCapacity) s = 1;
  return s;
}

export type PickResult =
  | { kind: "one"; cat: PickCat }
  | { kind: "ask"; options: string[] }
  | { kind: "none"; options: string[] };

export function pickCatalog(
  cats: PickCat[],
  brand: string,
  kw: number | null,
  type = "datasheet",
  requested = "",
): PickResult {
  // Arabic "شهادة" covers both conformity certificates and warranty cards.
  const family =
    type === "certificate"
      ? ["certificate", "warranty"]
      : type === "warranty"
        ? ["warranty", "certificate"]
        : type === "manual"
          ? ["manual", "guide"]
          : [type];
  // Fidus is a Pylontech series: its files are stored under the Pylontech brand.
  const mine = cats
    .filter(
      (c) =>
        c.brand === brand ||
        matchesProductBrand(`${c.title} ${c.keywords}`, brand) ||
        (brand === "fidus" && /fidus|ف[يى]دوس/i.test(`${c.title} ${c.keywords}`)),
    )
    .filter((c) => family.includes(c.doc_type || documentType(c.title)))
    .filter((c) => matchesRequestedModel(`${c.title} ${c.keywords}`, requested));
  const titles = [...new Set(mine.map((c) => c.title))];
  if (kw == null) {
    // Several language/revision records can describe the same explicitly named model.
    const model = productModel(requested);
    if (model && /^(?:uf5000|fb-l-[\d.]+|m[15](?:a|c|d)?(?:-\d+)?)$/i.test(model)) {
      const exact = [...mine].sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")))[0];
      return exact ? { kind: "one", cat: exact } : { kind: "none", options: [] };
    }
    const primary = mine.filter((c) => (c.brand || brandOf(c.title)) === brand);
    if (primary.length === 1 && primary[0]) return { kind: "one", cat: primary[0] };
    const only = mine[0];
    if (titles.length === 1 && only) return { kind: "one", cat: only };
    return mine.length ? { kind: "ask", options: titles } : { kind: "none", options: [] };
  }
  const scored = mine
    .map((c) => ({ c, s: covers(c, kw) - (/دليل|manual/i.test(c.title) ? 2 : 0) }))
    .filter((x) => covers(x.c, kw) > 0)
    .sort(
      (a, b) =>
        b.s - a.s || String(b.c.created_at ?? "").localeCompare(String(a.c.created_at ?? "")),
    );
  if (brand === "pylontech" && (kw === 5 || kw === 5.12) && !productModel(requested)) {
    const families = new Set(scored.map(({ c }) => /\buf\s*5000\b/i.test(`${c.title} ${c.keywords}`) ? "UF5000" : /fidus|فيدوس/i.test(`${c.title} ${c.keywords}`) ? "Fidus" : c.title));
    if (families.size > 1) return { kind: "ask", options: [...families] };
  }
  return scored[0] ? { kind: "one", cat: scored[0].c } : { kind: "none", options: titles };
}
