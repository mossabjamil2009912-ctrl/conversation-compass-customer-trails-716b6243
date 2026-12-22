import { useCloudLanguage, CloudLanguageSwitch } from "@/components/CloudLanguage";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQueries } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Search, SlidersHorizontal, ChevronLeft, PanelsTopLeft } from "lucide-react";
import { stationView } from "@/lib/monitoring.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { stationText } from "@/components/monitoring/station/station-units";
type Plant = { id: string; customer_name: string | null; station_id: string };
export function CloudPlantList({ systems }: { systems: Plant[] }) {
  const { tr, language, direction } = useCloudLanguage();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState(0);
  const get = useServerFn(stationView);
  const matching = systems.filter((s) =>
    `${s.customer_name} ${s.station_id}`.toLowerCase().includes(search.toLowerCase()),
  );
  const visible = matching.slice(page * 10, page * 10 + 10);
  const queries = useQueries({
    queries: visible.map((s) => ({
      queryKey: ["st-ov", `cloud:${s.id}`],
      queryFn: () => get({ data: { systemId: s.id, part: "overview", cloudAccess: true } }),
      staleTime: 30_000,
      meta: { private: true },
    })),
  });
  const counts = [
    visible.length,
    ...[1, 3, 2].map(
      (state) => queries.filter((q) => q.data?.ok && q.data.overview?.state === state).length,
    ),
  ];
  return (
    <section className="cloud-plant-list" aria-label={tr("قائمة المحطات")}>
      <div className="cloud-plant-tabs">
        <strong>{tr("المحطات")}</strong>
        {[
          { label: tr("العاكس"), kind: "inverter" },
          { label: tr("البطارية"), kind: "battery" },
          { label: tr("مسجل البيانات"), kind: "logger" },
        ].map((item) => (
          <Link
            key={item.kind}
            to="/cloud/home"
            search={{ station: systems[0]?.id, section: "devices" }}
          >
            {item.label}
          </Link>
        ))}
      </div>
      <div className="cloud-plant-search">
        <Search className="size-5" />
        <Input
          aria-label={tr("بحث المحطات")}
          placeholder={tr("بحث باسم المحطة أو رقمها")}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
        <SlidersHorizontal className="size-5" />
      </div>
      <div className="cloud-plant-status" role="group" aria-label={tr("حالة المحطات في الصفحة")}>
        {[tr("الكل"), tr("متصلة"), tr("تنبيه"), tr("غير متصلة")].map((label, i) => (
          <button key={label} aria-pressed={filter === i} onClick={() => setFilter(i)}>
            <b>{counts[i]}</b>
            <span>{label}</span>
          </button>
        ))}
      </div>
      <p className="cloud-plant-count">
        {matching.length} {tr("محطة · الحالات حسب القراءات المحملة في هذه الصفحة")}
      </p>
      {visible.map((s, i) => {
        const q = queries[i],
          o = q?.data?.ok ? q.data.overview : undefined;
        if (filter !== 0 && o?.state !== [0, 1, 3, 2][filter]) return null;
        return (
          <Link
            key={s.id}
            to="/cloud/home"
            search={{ station: s.id, section: "station" }}
            className="cloud-plant-card"
          >
            <div className="cloud-plant-card-top">
              <div>
                <h2>{s.customer_name || s.station_id}</h2>
                <p>{o?.address || tr("الموقع غير متاح")}</p>
              </div>
              <span className={`cloud-state state-${o?.state ?? 0}`}>
                {o?.state === 1
                  ? tr("متصلة")
                  : o?.state === 3
                    ? tr("تنبيه")
                    : o?.state === 2
                      ? tr("غير متصلة")
                      : "—"}
              </span>
            </div>
            <div className="cloud-plant-metrics">
              <div>
                <b dir="ltr">{stationText(o?.dayKwh, "kWh")}</b>
                <span>{tr("إنتاج اليوم")}</span>
              </div>
              <div>
                <b dir="ltr">{stationText(o?.powerKw, "kW")}</b>
                <span>{tr("القدرة")}</span>
              </div>
              <div>
                <b dir="ltr">{stationText(o?.capacityKwp, "kWp")}</b>
                <span>{tr("القدرة المركبة")}</span>
              </div>
            </div>
            <div className="cloud-plant-card-foot">
              <PanelsTopLeft className="size-4" />
              <span dir="ltr">{s.station_id}</span>
              <strong>{q?.isError ? tr("تعذر تحميل القراءات") : tr("المزيد")}</strong>
              <ChevronLeft className="size-4" />
            </div>
          </Link>
        );
      })}
      {matching.length === 0 && <p>{tr("لا توجد محطات مطابقة")}</p>}
      {matching.length > 10 && (
        <div className="flex justify-between">
          <Button variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>
            {tr("الصفحة السابقة")}
          </Button>
          <Button
            variant="outline"
            disabled={(page + 1) * 10 >= matching.length}
            onClick={() => setPage(page + 1)}
          >
            {tr("الصفحة التالية")}
          </Button>
        </div>
      )}
    </section>
  );
}
