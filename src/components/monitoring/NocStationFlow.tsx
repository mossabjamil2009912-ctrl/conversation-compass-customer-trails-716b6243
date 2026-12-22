import { PowerFlow } from "./station/PowerFlow";
import type { nocSummary } from "@/lib/noc";

type Row = ReturnType<typeof nocSummary>["rows"][number];

export function NocStationFlow({ station: s }: { station: Row }) {
  const r = s.displayReading;
  return (
    <section className="noc-flow-expanded station-screen station-view" aria-label={`تدفق الطاقة في ${s.name}`}>
      <PowerFlow
        source="المحطة"
        animate={s.fresh}
        pvKw={r?.pv_kw ?? null}
        loadKw={r?.load_kw ?? null}
        gridKw={r?.grid_kw ?? null}
        batteryKw={r?.battery_kw ?? null}
        genKw={null}
        soc={r?.soc ?? null}
        updatedAt={r?.ts ?? null}
      />
      {!s.fresh && <p>القياسات قديمة أو غير متاحة · حركة التدفق متوقفة</p>}
    </section>
  );
}