import { useState } from "react";
import { X, Minus, Plus, Trash2 } from "lucide-react";
import { specFromLines, reportCategory, type ReportLine } from "@/lib/report-spec";
import { itemsFromLines } from "@/lib/report-items";
import { sldData } from "@/lib/sld-data";
import { customStringPlan, editedSystemLines, type PvConnection } from "@/lib/system-edit";
import { useBackLayer } from "@/lib/use-back-layer";

export function SystemEditor({ lines, onClose, onApply }: {
  lines: ReportLine[]; onClose: () => void; onApply: (lines: ReportLine[]) => void;
}) {
  const [draft, setDraft] = useState(() => lines.map((l) => ({ ...l })));
  const [tab, setTab] = useState<"items" | "strings">("items");
  const saved = lines.find((l) => l.pvConnections)?.pvConnections;
  const [manual, setManual] = useState(!!saved);
  const spec = specFromLines(draft);
  const data = spec ? sldData(spec, itemsFromLines(editedSystemLines(draft, null))) : null;
  const [connections, setConnections] = useState<PvConnection[]>(() => saved?.map((c) => ({ ...c })) ?? data?.plan.connections.map((c) => ({ ...c })) ?? []);
  const selected = manual ? connections : data?.plan.connections ?? [];
  const distributed = selected.reduce((s, c) => s + c.panels, 0);
  const check = spec && data && manual ? customStringPlan(spec, data.limits ? itemsFromLines(draft).inverter?.key ?? "" : "", connections) : data?.plan;
  const badQty = draft.some((l) => !Number.isFinite(l.qty) || l.qty < 0 || l.qty > 100000 || (["panels", "inverters", "batteries"].includes(reportCategory(l) ?? "") && !Number.isInteger(l.qty)));
  const reason = badQty ? "تحقق من الكميات؛ الأجهزة والألواح تتطلب أعداداً صحيحة" : !spec ? "يجب أن تبقى ألواح وإنفرتر في المنظومة" : manual && !check?.valid ? check?.reason ?? "تحقق من التوزيع" : "";
  const total = draft.reduce((s, l) => s + (l.price ?? 0) * l.qty, 0);
  const qty = (key: string, value: number) => setDraft((p) => p.map((l) => l.key === key ? { ...l, qty: value } : l));
  const connection = (i: number, field: keyof PvConnection, value: number) => setConnections((p) => p.map((c, j) => i === j ? { ...c, [field]: value } : c));
  const control = "h-10 rounded-lg border bg-background px-2 text-center text-sm";
  useBackLayer(true, onClose);
  return <div className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/70 p-2 sm:p-6" onClick={onClose}>
    <section role="dialog" aria-modal="true" aria-label="تعديل المنظومة" dir="rtl" className="flex max-h-[95dvh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-card shadow-2xl" onClick={(e) => e.stopPropagation()}>
      <header className="flex shrink-0 items-center justify-between gap-2 border-b p-3"><b>تعديل المنظومة</b><button type="button" aria-label="إغلاق تعديل المنظومة" onClick={onClose} className="p-2"><X className="h-5 w-5" /></button></header>
      <div className="grid shrink-0 grid-cols-2 gap-2 p-3">{([ ["items", "الأصناف والكميات"], ["strings", "توزيع الاسترنقات"] ] as const).map(([key, title]) => <button type="button" key={key} aria-pressed={tab === key} onClick={() => setTab(key)} className={`rounded-lg border p-3 text-sm font-bold ${tab === key ? "border-primary bg-primary/10 text-primary" : "bg-background"}`}>{title}</button>)}</div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        <p className="mb-3 text-xs text-muted-foreground">التعديل على نسخة العرض فقط؛ لا يغيّر الأصناف والأسعار أو القالب الأصلي.</p>
        {tab === "items" ? <div className="space-y-2">{draft.map((l) => <div key={l.key} className="rounded-lg border p-3"><div className="mb-2 text-sm font-semibold">{l.name}</div><div className="flex items-center gap-2"><button type="button" aria-label={`إنقاص كمية ${l.name}`} className="rounded-lg border p-2" onClick={() => qty(l.key, Math.max(0, l.qty - 1))}><Minus className="h-4 w-4" /></button><input type="number" inputMode="decimal" min="0" max="100000" step="any" aria-label={`كمية ${l.name}`} value={Number.isFinite(l.qty) ? l.qty : ""} onChange={(e) => qty(l.key, e.target.value === "" ? NaN : Number(e.target.value))} className={`${control} w-24`} /><button type="button" aria-label={`زيادة كمية ${l.name}`} className="rounded-lg border p-2" onClick={() => qty(l.key, l.qty + 1)}><Plus className="h-4 w-4" /></button><span className="mr-auto text-xs">{((l.price ?? 0) * l.qty).toLocaleString()} $</span></div>{l.qty === 0 && <p className="mt-1 text-xs text-muted-foreground">سيُحذف الصنف من هذه النسخة عند التطبيق</p>}</div>)}</div> : <>
          <div className="mb-3 grid grid-cols-2 gap-2"><button type="button" aria-pressed={!manual} onClick={() => setManual(false)} className="rounded-lg border p-2 text-sm">توزيع تلقائي</button><button type="button" aria-pressed={manual} onClick={() => { if (!manual) setConnections(data?.plan.connections.map((c) => ({ ...c })) ?? []); setManual(true); }} className="rounded-lg border p-2 text-sm">توزيع مخصص</button></div>
          <p role="status" className="mb-3 rounded-lg bg-muted p-3 text-sm font-bold">موزع {distributed} من {spec?.panels ?? 0} لوح</p>
          <div className="space-y-2">{selected.map((c, i) => <div key={i} className="rounded-lg border p-3"><div className="mb-2 flex items-center justify-between"><b className="text-sm">استرنق {i + 1} (S{i + 1})</b>{manual && <button type="button" aria-label={`حذف استرنق ${i + 1}`} onClick={() => setConnections((p) => p.filter((_, j) => j !== i))} className="p-1 text-destructive"><Trash2 className="h-4 w-4" /></button>}</div><div className="grid grid-cols-3 gap-2"><label className="text-xs">عدد الألواح<input aria-label={`ألواح استرنق ${i + 1}`} type="number" min="1" step="1" disabled={!manual} value={c.panels || ""} onChange={(e) => connection(i, "panels", Number(e.target.value))} className={`${control} mt-1 w-full`} /></label><label className="text-xs">الإنفرتر<select aria-label={`إنفرتر استرنق ${i + 1}`} disabled={!manual} value={c.inverter} onChange={(e) => connection(i, "inverter", Number(e.target.value))} className={`${control} mt-1 w-full`}>{Array.from({ length: Math.min(200, spec?.invCount ?? 1) }, (_, j) => <option key={j} value={j + 1}>{j + 1}</option>)}</select></label><label className="text-xs">مدخل MPPT<select aria-label={`مدخل استرنق ${i + 1}`} disabled={!manual} value={c.mppt} onChange={(e) => connection(i, "mppt", Number(e.target.value))} className={`${control} mt-1 w-full`}>{Array.from({ length: data?.limits?.inputs.length ?? 1 }, (_, j) => <option key={j} value={j + 1}>{j + 1}</option>)}</select></label></div><p className="mt-2 text-xs text-muted-foreground">جهد التشغيل التقريبي: {Math.round(c.panels * (data?.panelVmp ?? 0))} فولت</p></div>)}</div>
          {manual && <button type="button" disabled={connections.length >= 200} onClick={() => setConnections((p) => [...p, { inverter: 1, mppt: 1, panels: 1 }])} className="mt-3 w-full rounded-lg border p-3 text-sm font-bold">إضافة استرنق</button>}
          {!manual && data && !data.plan.valid && <p className="mt-2 text-xs text-destructive">تنبيه التوزيع التلقائي: {data.plan.reason}</p>}
        </>}
      </div>
      <footer className="shrink-0 space-y-2 border-t p-3"><p className="text-sm font-bold">إجمالي المنظومة: {Number.isFinite(total) ? total.toLocaleString() : "—"} $</p>{reason ? <p role="alert" className="text-sm text-destructive">{reason}</p> : manual && <p className="text-xs text-primary">التوزيع ضمن حدود الجهد والتيار المسجلة</p>}<div className="grid grid-cols-[1fr_auto] gap-2"><button type="button" disabled={!!reason} onClick={() => onApply(editedSystemLines(draft, manual ? connections : null))} className="rounded-lg bg-primary p-3 text-sm font-bold text-primary-foreground disabled:opacity-50">تطبيق وتحديث الملف</button><button type="button" onClick={onClose} className="rounded-lg border px-4 text-sm">إلغاء</button></div></footer>
    </section>
  </div>;
}