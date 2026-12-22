import { useCloudLanguage, CloudLanguageSwitch } from "@/components/CloudLanguage";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChevronLeft, ChevronRight, RefreshCw, FileText, CalendarIcon } from "lucide-react";
import { format, parseISO } from "date-fns";
import { ar, enUS } from "date-fns/locale";
import logoAsset from "@/assets/actes-logo.png.local.json";
const logo = logoAsset.url;
import { stationView } from "@/lib/monitoring.functions";
import type { StationOverview } from "@/lib/telemetry/solis.server";
import { useBackLayer } from "@/lib/use-back-layer";
import { CloudEnergyFlow } from "./CloudEnergyFlow";
import { PowerFlow } from "./PowerFlow";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { StationReport } from "./StationReport";
import { InverterReadings } from "./InverterReadings";
import { compareProduction, measuredTotal, sourceAnalysis } from "./station-analytics";
import { alarmAr, shiftDate, stationAddress, todayFor, type Range } from "./station-utils";

const STATE: Record<number, { t: string; c: string }> = {
  1: { t: "متصلة", c: "bg-emerald-100 text-emerald-800" },
  2: { t: "غير متصلة", c: "bg-muted text-muted-foreground" },
  3: { t: "تنبيه", c: "bg-amber-100 text-amber-800" },
};

import { stationText, stationValue } from "./station-units";
import { isLoadSupplied, stationState } from "@/lib/telemetry/alerts";

type Tab = "overview" | "charts" | "devices" | "battery" | "alarms" | "info" | "sim";
const TABS: { id: Tab; l: string }[] = [
  { id: "overview", l: "نظرة عامة" },
  { id: "charts", l: "الرسوم" },
  { id: "sim", l: "المحاكاة" },
  { id: "devices", l: "الأجهزة" },
  { id: "battery", l: "البطارية" },
  { id: "alarms", l: "التنبيهات" },
  { id: "info", l: "معلومات" },
];
const f = (n: number | null | undefined, d = 1) =>
  n == null ? "—" : Number(n).toLocaleString("en", { maximumFractionDigits: d });
const C = {
  pv: "var(--flow-solar)",
  load: "var(--flow-load)",
  grid: "var(--flow-grid)",
  battery: "var(--flow-battery)",
  gen: "var(--flow-gen)",
  soc: "var(--flow-soc)",
};

/** SolisCloud-equivalent station screen in the ACTES identity. `pw` absent = customer read-only. */
export function StationView({
  systemId,
  pw,
  name,
  expectedDaily,
  customer,
  publicRead = false,
  brand = "solis",
  portalToken,
  cloudAccess = false,
  activeTab,
  serviceAction,
}: {
  brand?: "solis" | "deye" | "huawei";
  systemId: string;
  pw?: string;
  name: string;
  expectedDaily: number | null;
  tariff: number;
  customer?: string | undefined;
  publicRead?: boolean;
  portalToken?: string;
  cloudAccess?: boolean;
  activeTab?: "devices" | "alarms" | "info" | undefined;
  serviceAction?: React.ReactNode;
}) {
  const { tr, language, direction } = useCloudLanguage();
  const source =
    brand === "huawei"
      ? tr("Huawei FusionSolar (تحديث يدوي تجريبي)")
      : brand === "deye"
        ? "Deye Cloud"
        : "SolisCloud";
  const [localTab, setTab] = useState<Tab>("overview");
  const tab = activeTab ?? localTab;
  useBackLayer(tab !== "overview", () => setTab("overview"));
  const fn = useServerFn(stationView);
  const cacheId = cloudAccess
    ? `cloud:${systemId}`
    : portalToken
      ? `portal:${portalToken}:${systemId}`
      : publicRead
        ? `public:${systemId}`
        : systemId;
  const get = (
    part: "overview" | "chart" | "devices" | "alarms",
    range: Range = "day",
    date = "",
  ) =>
    fn({
      data: {
        pw,
        ...(portalToken ? { portalToken } : {}),
        publicRead,
        cloudAccess,
        systemId,
        part,
        range,
        date,
      },
    });
  const ov = useQuery({
    queryKey: ["st-ov", cacheId],
    meta: { private: cloudAccess || Boolean(portalToken) },
    queryFn: () => get("overview"),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  const overview = ov.data?.ok ? ov.data.overview : undefined;
  const stationName = name.trim() || overview?.name || "—";
  const o = overview
    ? { ...overview, name: stationName, address: stationAddress(systemId, overview.address) }
    : undefined;
  const al = useQuery({
    queryKey: ["st-al", cacheId],
    meta: { private: cloudAccess || Boolean(portalToken) },
    queryFn: () => get("alarms"),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  const dev = useQuery({
    queryKey: ["st-dev", cacheId],
    meta: { private: cloudAccess || Boolean(portalToken) },
    queryFn: () => get("devices"),
    refetchInterval: 300_000,
    staleTime: 60_000,
  });
  const openAl = (al.data?.ok ? (al.data.alarms ?? []) : []).filter((a) => a.open);
  const supplied = isLoadSupplied(o?.loadKw, o?.updatedAt);
  const danger = !supplied && openAl.some((a) => a.level >= 3);
  const [why, setWhy] = useState(false);
  useBackLayer(why, () => setWhy(false));
  const status = stationState(
    o
      ? {
          ts: o.updatedAt || "",
          load_kw: o.loadKw,
          pv_kw: o.powerKw,
          grid_kw: o.gridKw,
          battery_kw: o.batteryKw,
          gen_kw: o.genKw,
        }
      : null,
    o?.updatedAt ?? null,
    danger,
  );
  const st =
    status === "ok"
      ? { t: tr("تعمل"), c: "station-working" }
      : status === "alert"
        ? { t: tr("تنبيه"), c: "bg-red-600/10 text-red-600" }
        : { t: tr("غير مؤكدة"), c: "bg-muted text-muted-foreground" };
  const [report, setReport] = useState<{
    o: O;
    alarms: { message: string; level: number }[];
    alarmsKnown: boolean;
  } | null>(null);
  const hasIssue = danger || openAl.length > 0 || o?.state === 3;
  return (
    <div
      dir={direction}
      data-station-brand={brand}
      className={`station-view station-${brand} grid gap-3`}
    >
      <div className="sticky top-0 z-10 -mx-1 grid gap-2 bg-background/95 px-1 pb-2 pt-1 backdrop-blur lg:mx-0">
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2 station-header rounded-xl border border-border bg-card px-3 py-2">
          <img src={logo} alt="ACTES" className="h-8 w-auto shrink-0" />
          <div className="min-w-0">
            <p className="break-words text-sm font-bold">{stationName}</p>
            <span className="text-[10px] font-bold text-primary" dir="ltr">
              {source}
            </span>
            <p className="truncate text-[11px] text-muted-foreground">
              <span dir="ltr">{stationText(o?.capacityKwp, "kWp")}</span> {tr("· آخر تحديث")}{" "}
              {o?.updatedAt
                ? new Date(o.updatedAt).toLocaleString(language, {
                    dateStyle: "short",
                    timeStyle: "short",
                  })
                : "—"}
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            type="button"
            disabled={!hasIssue}
            aria-expanded={why}
            onClick={() => setWhy(!why)}
            className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${st.c}`}
          >
            {tr(st.t)}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            type="button"
            aria-label={tr("تحديث")}
            onClick={() => void ov.refetch()}
            className="shrink-0 rounded-full p-1.5 hover:bg-muted"
          >
            <RefreshCw className={`h-4 w-4 ${ov.isFetching ? "animate-spin" : ""}`} />
          </Button>
        </div>
        {why && hasIssue && (
          <div
            role="status"
            className={`rounded-lg border px-2 py-1 text-[11px] leading-5 ${danger ? "border-red-600/30 text-red-700" : "border-orange-500/30 text-orange-700"}`}
          >
            {openAl.length ? (
              openAl.map((a, i) => (
                <p key={i}>
                  • {language === "en" ? a.msg : alarmAr(a.msg)}
                  {a.device ? (
                    <span className="text-muted-foreground" dir="ltr">
                      {" "}
                      · {a.device}
                    </span>
                  ) : null}
                </p>
              ))
            ) : (
              <p>
                {tr("• المحطة في حالة تنبيه في")}
                {source} {tr("دون تفاصيل إضافية")}
              </p>
            )}
          </div>
        )}
        {!activeTab && !cloudAccess && (
          <div
            className="station-tabs flex gap-1 overflow-x-auto border-b border-border"
            role="tablist"
          >
            {TABS.filter(
              (t) =>
                (!portalToken || ["overview", "charts", "battery", "alarms"].includes(t.id)) &&
                (!cloudAccess || !["devices", "alarms"].includes(t.id)),
            ).map((t) => (
              <Button
                variant="ghost"
                size="sm"
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`shrink-0 border-b-2 px-3 py-1.5 text-xs font-bold ${tab === t.id ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}
              >
                {tr(t.l)}
              </Button>
            ))}
          </div>
        )}
      </div>
      <div className="station-actions flex flex-wrap justify-end gap-2">
        <Button
          variant={portalToken ? "default" : "outline"}
          size="sm"
          disabled={!o}
          onClick={() => {
            if (o)
              setReport({
                o,
                alarms: openAl.map((a) => ({ message: alarmAr(a.msg), level: a.level })),
                alarmsKnown: al.data?.ok === true,
              });
          }}
        >
          <FileText className="h-4 w-4" />
          {portalToken ? tr("تحميل تقرير اليوم") : tr("تقرير المحطة")}
        </Button>
        {serviceAction}
      </div>
      {report && (
        <StationReport
          {...report}
          autoDownload={Boolean(portalToken)}
          devices={dev.data?.ok ? (dev.data.devices ?? []) : []}
          devicesKnown={dev.data?.ok === true}
          source={source}
          onClose={() => setReport(null)}
        />
      )}
      {ov.isLoading ? (
        <p role="status" className="text-sm text-muted-foreground">
          {tr("جارٍ التحميل...")}
        </p>
      ) : ov.data && !ov.data.ok ? (
        <p role="alert" className="text-sm text-destructive">
          {ov.data.error}
        </p>
      ) : ov.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {tr("تعذر التحميل")}
        </p>
      ) : (
        o && (
          <>
            {tab === "overview" && (
              <>
                {cloudAccess && <CloudEnergyFlow o={o} />}
                {!cloudAccess && (
                  <Overview
                    o={o}
                    source={source}
                    alarm={
                      openAl[0]
                        ? {
                            message: alarmAr(
                              openAl.reduce(
                                (highest, a) => (a.level > highest.level ? a : highest),
                                openAl[0],
                              ).msg,
                            ),
                            level: danger ? 3 : openAl[0].level,
                          }
                        : undefined
                    }
                    alarmsKnown={al.data?.ok === true}
                  />
                )}
                {cloudAccess && (
                  <section className="cloud-yield-chart" aria-label={tr("منحنيات الطاقة")}>
                    <Charts get={get} id={cacheId} cloud overview={o} />
                  </section>
                )}
                {cloudAccess && (
                  <section className="cloud-weather">
                    <h3>{tr("الطقس")}</h3>
                    <p>{tr("بيانات الطقس غير متصلة")}</p>
                  </section>
                )}
                {cloudAccess && (
                  <section className="cloud-environment">
                    <h3>{tr("الفوائد البيئية")}</h3>
                    <div>
                      <div>
                        <span>{tr("الأشجار المكافئة")}</span>
                        <b>{f(o.trees)}</b>
                      </div>
                      <div>
                        <span>{tr("خفض ثاني أكسيد الكربون")}</span>
                        <b dir="ltr">{o.co2Ton == null ? "—" : `${f(o.co2Ton)} t`}</b>
                      </div>
                      <div>
                        <span>{tr("الفحم الموفر")}</span>
                        <b>—</b>
                      </div>
                    </div>
                  </section>
                )}
                {!cloudAccess && (
                  <InverterReadings
                    devices={dev.data?.ok ? (dev.data.devices ?? []) : []}
                    source={source}
                    known={dev.data?.ok === true}
                  />
                )}
              </>
            )}
            {tab === "charts" && <Charts get={get} id={cacheId} />}
            {tab === "devices" && <Devices get={get} id={cacheId} only="all" cloud={cloudAccess} />}
            {tab === "battery" && (
              <>
                <BatteryDay get={get} id={cacheId} />
                <Devices get={get} id={cacheId} only="battery" />
              </>
            )}
            {tab === "alarms" && <Alarms get={get} id={cacheId} cloud={cloudAccess} />}
            {tab === "sim" && (
              <Sim source={source} get={get} id={cacheId} expectedDaily={expectedDaily} />
            )}
            {tab === "info" &&
              (cloudAccess ? (
                <CloudSettings o={o} get={get} id={cacheId} />
              ) : (
                <Info o={o} customer={customer} expectedDaily={expectedDaily} />
              ))}
          </>
        )
      )}
    </div>
  );
}
type Get = (
  part: "overview" | "chart" | "devices" | "alarms",
  range?: Range,
  date?: string,
) => ReturnType<ReturnType<typeof useServerFn<typeof stationView>>>;
type O = StationOverview;

function Section({ t, children }: { t: string; children: React.ReactNode }) {
  const { tr, language, direction } = useCloudLanguage();
  return (
    <section className="grid gap-2">
      <h3 className="text-xs font-bold text-muted-foreground">{t}</h3>
      {children}
    </section>
  );
}
function Stat({ l, v, u, icon }: { l: string; v: string; u?: string; icon?: React.ReactNode }) {
  const { tr, language, direction } = useCloudLanguage();
  return (
    <div className="rounded-lg border border-border bg-card px-2 py-1.5">
      <p className="flex items-center gap-1 truncate text-[10px] text-muted-foreground">
        {icon}
        {l}
      </p>
      <p className="truncate text-sm font-bold" dir="ltr">
        {v}
        {u && v !== "—" && (
          <span className="ms-1 text-[11px] font-normal text-muted-foreground">{u}</span>
        )}
      </p>
    </div>
  );
}
const G = "grid grid-cols-3 gap-1.5 sm:grid-cols-4";
function Overview({
  o,
  alarm,
  alarmsKnown,
  source,
}: {
  source: string;
  o: O;
  alarm: { message: string; level: number } | undefined;
  alarmsKnown: boolean;
}) {
  const { tr, language, direction } = useCloudLanguage();
  return (
    <div className="station-overview grid gap-4">
      <PowerFlow
        source={source}
        updatedAt={o.updatedAt}
        pvKw={o.powerKw}
        loadKw={o.loadKw}
        gridKw={o.gridKw}
        batteryKw={o.batteryKw}
        genKw={o.genKw}
        soc={o.soc}
        state={o.state}
        alarm={alarm}
        alarmsKnown={alarmsKnown}
      />
      <div className="grid min-w-0 content-start gap-4">
        <Section t={tr("القراءة الحالية للمنظومة")}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat l={tr("قدرة الألواح الآن")} {...stationValue(o.powerKw, "kW")} />
            <Stat l={tr("القدرة المغذية للأحمال الآن")} {...stationValue(o.loadKw, "kW")} />
            <Stat l={tr("إنتاج الألواح اليوم")} {...stationValue(o.dayKwh, "kWh")} />
            <Stat l={tr("شحن البطارية الآن")} {...stationValue(o.soc, "%")} />
          </div>
          <p className="text-[10px] text-muted-foreground">
            {tr(
              "القدرة اللحظية بالكيلوواط؛ إنتاج اليوم طاقة متراكمة بالكيلوواط ساعة. القيم تخص وقت آخر قراءة، وليست بثاً مباشراً.",
            )}
          </p>
        </Section>
        <Section t={tr("الإنتاج")}>
          <div className="flow-production grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat l={tr("اليوم")} {...stationValue(o.dayKwh, "kWh")} />
            <Stat l={tr("الشهر")} {...stationValue(o.monthKwh, "kWh")} />
            <Stat l={tr("السنة")} {...stationValue(o.yearKwh, "kWh")} />
            <Stat l={tr("الإجمالي")} {...stationValue(o.totalKwh, "kWh")} />
          </div>
        </Section>
        <Section t={tr("اليوم")}>
          <div className={G}>
            <Stat l={tr("الاستهلاك")} {...stationValue(o.dayLoadKwh, "kWh")} />
            <Stat l={tr("شراء من الشبكة")} {...stationValue(o.dayGridBuyKwh, "kWh")} />
            <Stat l={tr("تصدير للشبكة")} {...stationValue(o.dayGridSellKwh, "kWh")} />
            <Stat l={tr("شحن البطارية")} {...stationValue(o.dayBatChargeKwh, "kWh")} />
            <Stat l={tr("تفريغ البطارية")} {...stationValue(o.dayBatDischargeKwh, "kWh")} />
            <Stat l={tr("سعة البطارية")} {...stationValue(o.batteryCapacityKwh, "kWh")} />
          </div>
        </Section>
      </div>
    </div>
  );
}
function Charts({
  get,
  id,
  cloud = false,
  overview,
}: {
  get: Get;
  id: string;
  cloud?: boolean;
  overview?: O;
}) {
  const { tr, language, direction } = useCloudLanguage();
  const [range, setRange] = useState<Range>("day");
  const [date, setDate] = useState(todayFor("day"));
  const [show, setShow] = useState({
    pv: true,
    load: true,
    battery: true,
    grid: true,
    gen: true,
    soc: true,
  });
  const q = useQuery({
    queryKey: ["st-ch", id, range, date],
    queryFn: () => get("chart", range, range === "total" ? "" : date),
  });
  const pts = q.data?.ok ? (q.data.chart ?? []) : [];
  const [compare, setCompare] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const previousDate = shiftDate("day", date, -1);
  const previous = useQuery({
    queryKey: ["st-ch", id, "day", previousDate],
    queryFn: () => get("chart", "day", previousDate),
    enabled: compare && range === "day",
  });
  const previousPoints = previous.data?.ok ? (previous.data.chart ?? []) : [];
  const chartPoints = compare && range === "day" ? compareProduction(pts, previousPoints) : pts;
  const analysis = sourceAnalysis(pts);
  const pick = (r: Range) => {
    setRange(r);
    setDate(todayFor(r));
  };
  const L: Record<keyof typeof show, string> = {
    pv: tr("الإنتاج"),
    load: cloud && language === "en" ? "Total Load" : tr("الاستهلاك"),
    battery: tr("البطارية"),
    grid: tr("الشبكة"),
    gen: tr("المولد"),
    soc: "SOC",
  };
  const keys = (Object.keys(show) as (keyof typeof show)[]).filter(
    (k) => show[k] && (range === "day" || (k !== "gen" && k !== "soc")) && (cloud || k !== "soc"),
  );
  return (
    <div className={cloud ? "cloud-chart-controls grid gap-2" : "grid gap-2"}>
      <div className="grid grid-cols-4 gap-1">
        {(["day", "month", "year", "total"] as const).map((r) => (
          <Button
            variant="ghost"
            key={r}
            type="button"
            onClick={() => pick(r)}
            className={`rounded-md py-1 text-xs font-bold ${range === r ? "bg-primary text-primary-foreground" : "bg-muted"}`}
          >
            {{ day: tr("يوم"), month: tr("شهر"), year: tr("سنة"), total: tr("الإجمالي") }[r]}
          </Button>
        ))}
      </div>
      {range !== "total" && (
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            type="button"
            aria-label={tr("السابق")}
            onClick={() => setDate(shiftDate(range, date, -1))}
            className="rounded-full p-2 hover:bg-muted"
          >
            <ChevronRight className="h-5 w-5" />
          </Button>
          {range === "day" ? (
            <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  type="button"
                  aria-label={tr("التاريخ")}
                  className="h-9 min-w-0 gap-2 px-3 font-normal"
                >
                  <CalendarIcon className="h-4 w-4 shrink-0" />
                  <span dir={direction} className="whitespace-nowrap [unicode-bidi:isolate]">
                    {format(parseISO(date), "d MMMM yyyy", {
                      locale: language === "ar" ? ar : enUS,
                    })}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent
                aria-label={tr("اختيار التاريخ")}
                dir={direction}
                className="pointer-events-auto w-auto max-w-[calc(100vw-2rem)] p-0"
                align="center"
              >
                <Calendar
                  mode="single"
                  locale={language === "ar" ? ar : enUS}
                  dir={direction}
                  selected={parseISO(date)}
                  defaultMonth={parseISO(date)}
                  onSelect={(selected) => {
                    if (selected) {
                      setDate(format(selected, "yyyy-MM-dd"));
                      setCalendarOpen(false);
                    }
                  }}
                  className="pointer-events-auto"
                />
              </PopoverContent>
            </Popover>
          ) : (
            <input
              aria-label={tr("التاريخ")}
              type={range === "month" ? "month" : "number"}
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="h-9 min-w-0 rounded-md border border-input bg-background px-2 text-sm [unicode-bidi:isolate]"
              dir="ltr"
            />
          )}
          <Button
            variant="ghost"
            size="sm"
            type="button"
            aria-label={tr("التالي")}
            onClick={() => setDate(shiftDate(range, date, 1))}
            className="rounded-full p-2 hover:bg-muted"
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>
        </div>
      )}
      {cloud && overview && (
        <div className="cloud-yield-metrics">
          {[
            {
              l: tr("إنتاج اليوم"),
              v:
                range === "day"
                  ? date === todayFor("day")
                    ? overview.dayKwh
                    : null
                  : measuredTotal(pts.map((p) => p.pv)),
            },
            {
              l: tr("الاستهلاك"),
              v:
                range === "day"
                  ? date === todayFor("day")
                    ? overview.dayLoadKwh
                    : null
                  : measuredTotal(pts.map((p) => p.load)),
            },
            {
              l: tr("تفريغ البطارية"),
              v: range === "day" && date === todayFor("day") ? overview.dayBatDischargeKwh : null,
            },
            {
              l: tr("شحن البطارية"),
              v: range === "day" && date === todayFor("day") ? overview.dayBatChargeKwh : null,
            },
            {
              l: tr("شراء من الشبكة"),
              v: range === "day" && date === todayFor("day") ? overview.dayGridBuyKwh : null,
            },
            {
              l: tr("تصدير للشبكة"),
              v: range === "day" && date === todayFor("day") ? overview.dayGridSellKwh : null,
            },
          ].map((n) => (
            <div key={n.l}>
              <span>{n.l}</span>
              <b dir="ltr">{stationText(n.v, "kWh")}</b>
            </div>
          ))}
        </div>
      )}
      {cloud && <h3 className="cloud-analysis-title">{tr("منحنيات الطاقة")}</h3>}
      <div className="flex flex-wrap gap-1">
        {(Object.keys(show) as (keyof typeof show)[])
          .filter(
            (k) => (range === "day" || (k !== "gen" && k !== "soc")) && (cloud || k !== "soc"),
          )
          .map((k) => (
            <Button
              variant="ghost"
              size="sm"
              key={k}
              type="button"
              aria-pressed={show[k]}
              onClick={() => setShow({ ...show, [k]: !show[k] })}
              className={`rounded-full border px-2 py-0.5 text-xs ${show[k] ? "border-primary" : "border-border opacity-50"}`}
            >
              <span
                className="me-1 inline-block h-2 w-2 rounded-full"
                style={{ background: C[k] }}
              />
              {L[k]}
            </Button>
          ))}
      </div>
      {range === "day" && !cloud && (
        <>
          <Button
            variant="outline"
            size="sm"
            aria-pressed={compare}
            onClick={() => setCompare((v) => !v)}
          >
            {tr("مقارنة باليوم السابق")}
            {compare ? tr(" · مفعّلة") : ""}
          </Button>
          {compare && (
            <p role="status" className="text-xs text-muted-foreground">
              {previous.isFetching
                ? tr("جارٍ تحميل اليوم السابق...")
                : previous.isError || (previous.data && !previous.data.ok)
                  ? tr("تعذر تحميل اليوم السابق")
                  : previousPoints.length === 0
                    ? tr("لا توجد قراءات لليوم السابق")
                    : `${tr("اليوم السابق: ")}${previousDate}${tr(" · الخط المتقطع")}`}
            </p>
          )}
          <section
            className="grid gap-2 border-y border-border py-3"
            aria-label={tr("تحليل مصادر التغذية")}
          >
            <h3 className="text-sm font-bold">
              {tr("حصة الشمس والبطارية في متوسط مصادر التغذية")}
            </h3>
            <p className="text-sm">
              {tr("حصة المصادر")}
              <b dir="ltr">{analysis.share == null ? "—" : `${f(analysis.share)}%`}</b>
            </p>
            <p className="text-xs leading-5 text-muted-foreground">
              {analysis.share == null
                ? tr("القراءات غير كافية لتحليل جميع المصادر دون تقدير.")
                : `${tr("متوسط ")}${analysis.count}${tr(" قراءة · الشمس ")}${stationText(analysis.solar, "kW")}${tr("  · تفريغ البطارية ")}${stationText(analysis.battery, "kW")}${tr("  · الشبكة والمولد ")}${stationText(analysis.external, "kW")}${tr(" ")}`}
            </p>
            <p className="text-xs leading-5 text-muted-foreground">
              {tr(
                "ليست نسبة شحن البطارية أو تغطية الأحمال؛ الاكتفاء الذاتي اليومي غير محدد من القراءات المتاحة.",
              )}
            </p>
          </section>
        </>
      )}
      <div className="h-72 rounded-xl border border-border p-1" dir="ltr">
        {q.isLoading ? (
          <p role="status" className="p-4 text-sm text-muted-foreground">
            {tr("جارٍ التحميل...")}
          </p>
        ) : q.data && !q.data.ok ? (
          <p role="alert" className="p-4 text-sm text-destructive">
            {q.data.error}
          </p>
        ) : q.isError ? (
          <p role="alert" className="p-4 text-sm text-destructive">
            {tr("تعذر تحميل الرسم")}
          </p>
        ) : pts.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">{tr("لا توجد بيانات لهذه الفترة")}</p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            {range === "day" ? (
              <ComposedChart data={chartPoints}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey="t" fontSize={10} minTickGap={20} />
                <YAxis
                  yAxisId="power"
                  fontSize={10}
                  width={50}
                  tickFormatter={(v: number) => stationText(v, "kW")}
                />
                {cloud && show.soc && (
                  <YAxis
                    yAxisId="soc"
                    orientation="right"
                    domain={[0, 100]}
                    unit="%"
                    width={40}
                    fontSize={10}
                  />
                )}
                <Tooltip
                  formatter={(v: number, label: string) =>
                    label === "SOC" ? stationText(v, "%") : stationText(v, "kW")
                  }
                />
                {keys.map((k) =>
                  k === "soc" ? (
                    <Line
                      key={k}
                      dataKey="soc"
                      yAxisId="soc"
                      name="SOC"
                      stroke={C.soc}
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  ) : cloud ? (
                    <Line
                      key={k}
                      yAxisId="power"
                      dataKey={k}
                      name={k === "load" && language === "en" ? "Total Load" : L[k]}
                      stroke={C[k]}
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  ) : (
                    <Area
                      yAxisId="power"
                      key={k}
                      type="monotone"
                      dataKey={k}
                      name={L[k]}
                      stroke={C[k]}
                      fill={C[k]}
                      fillOpacity={k === "pv" ? 0.25 : 0.05}
                      strokeWidth={2}
                      dot={false}
                    />
                  ),
                )}
                {compare && (
                  <Line
                    yAxisId="power"
                    dataKey="yesterday"
                    name={tr("إنتاج اليوم السابق")}
                    stroke="var(--muted-foreground)"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={false}
                    connectNulls={false}
                  />
                )}
              </ComposedChart>
            ) : (
              <BarChart data={pts}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis
                  dataKey="t"
                  fontSize={10}
                  tickFormatter={(t: string) =>
                    range === "month" ? t.slice(8) : range === "year" ? t.slice(5) : t
                  }
                />
                <YAxis
                  fontSize={10}
                  width={80}
                  tickFormatter={(v: number) => stationText(v, "kWh")}
                />
                <Tooltip formatter={(v: number) => `${stationText(v, "kWh")} `} />
                {keys.map((k) => (
                  <Bar key={k} dataKey={k} name={L[k]} fill={C[k]} radius={[3, 3, 0, 0]} />
                ))}
              </BarChart>
            )}
          </ResponsiveContainer>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {range === "day" ? tr("القدرة خلال اليوم (kW / MW)") : tr("الطاقة (kWh / MWh)")}
      </p>
    </div>
  );
}
function BatteryDay({ get, id }: { get: Get; id: string }) {
  const { tr, language, direction } = useCloudLanguage();
  const q = useQuery({
    queryKey: ["st-ch", id, "day", todayFor("day")],
    queryFn: () => get("chart", "day", todayFor("day")),
  });
  const pts = q.data?.ok ? (q.data.chart ?? []) : [];
  return (
    <div className="h-56 rounded-2xl border border-border p-1" dir="ltr">
      <p className="px-2 text-sm font-bold" dir={direction}>
        {tr("شحن البطارية وقدرتها اليوم")}
      </p>
      {pts.length > 0 && (
        <ResponsiveContainer width="100%" height="88%">
          <ComposedChart data={pts}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
            <XAxis dataKey="t" fontSize={10} minTickGap={20} />
            <YAxis yAxisId="a" fontSize={10} width={32} domain={[0, 100]} />
            <YAxis
              yAxisId="b"
              orientation="right"
              fontSize={10}
              width={70}
              tickFormatter={(v: number) => stationText(v, "kW")}
            />
            <Tooltip
              formatter={(v: number, name: string) =>
                stationText(v, name === tr("قدرة البطارية") ? "kW" : "%")
              }
            />
            <Legend />
            <Area
              yAxisId="b"
              dataKey="battery"
              name={tr("قدرة البطارية")}
              stroke={C.battery}
              fill={C.battery}
              fillOpacity={0.15}
              dot={false}
            />
            <Line
              yAxisId="a"
              dataKey="soc"
              name={tr("الشحن %")}
              stroke={C.pv}
              strokeWidth={2}
              dot={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
function Devices({
  get,
  id,
  only,
  cloud = false,
}: {
  get: Get;
  id: string;
  only: "all" | "battery";
  cloud?: boolean;
}) {
  const { tr, language, direction } = useCloudLanguage();
  const [kind, setKind] = useState("all");
  const q = useQuery({
    queryKey: ["st-dev", id],
    queryFn: () => get("devices"),
    refetchInterval: 300_000,
  });
  if (q.isLoading)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {tr("جارٍ تحميل الأجهزة...")}
      </p>
    );
  if (q.data && !q.data.ok)
    return (
      <p role="alert" className="text-sm text-destructive">
        {q.data.error}
      </p>
    );
  const list = (q.data?.ok ? (q.data.devices ?? []) : []).filter(
    (d) =>
      (only === "all" || d.battery) &&
      (kind === "all" || (kind === "battery" ? Boolean(d.battery) : d.kind === kind)),
  );
  if (!list.length && !cloud)
    return (
      <p className="text-sm text-muted-foreground">
        {only === "battery" ? tr("لا توجد بطاريات") : tr("لا توجد أجهزة")}
      </p>
    );
  return (
    <div className={cloud ? "cloud-device-list grid gap-2" : "grid gap-2"}>
      {cloud && (
        <div className="cloud-device-tabs" role="tablist" aria-label={tr("نوع الجهاز")}>
          {[
            { id: "all", l: tr("الكل") },
            { id: "inverter", l: tr("العاكس") },
            { id: "battery", l: tr("البطارية") },
            { id: "logger", l: tr("مسجل البيانات") },
          ].map((k) => (
            <button
              key={k.id}
              role="tab"
              aria-selected={kind === k.id}
              onClick={() => setKind(k.id)}
            >
              {k.l}
            </button>
          ))}
        </div>
      )}
      {!list.length && <p>{tr("لا توجد أجهزة من هذا النوع")}</p>}
      <div className={cloud ? "cloud-device-grid" : "grid gap-2"}>
        {list.map((d) => (
          <details key={d.sn} className="rounded-xl border border-border bg-card px-3 py-2">
            <summary className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
              <span className="min-w-0">
                {cloud && (
                  <div
                    className={`cloud-device-art ${kind === "battery" ? "battery-art" : "inverter-art"}`}
                    aria-hidden="true"
                  >
                    <i />
                    <span>ACTES</span>
                    <i />
                  </div>
                )}
                <b className="block truncate">
                  {only === "battery" || kind === "battery"
                    ? `${tr("بطارية ")}${d.battery?.type ?? ""}${tr("")}`
                    : d.kind === "logger"
                      ? tr("جهاز الاتصال (Datalogger)")
                      : `${tr("إنفرتر ")}${d.model}${tr("")}`}
                </b>
                <span className="block text-xs text-muted-foreground" dir="ltr">
                  {d.sn}
                </span>
              </span>
              <span
                className={`${tr("shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ")}${(STATE[d.state] ?? { t: "غير متصلة", c: "bg-muted text-muted-foreground" }).c}${tr("")}`}
              >
                {tr((STATE[d.state] ?? { t: "غير متصلة", c: "bg-muted text-muted-foreground" }).t)}
              </span>
            </summary>
            <div className="mt-2 grid grid-cols-2 gap-1.5 text-sm sm:grid-cols-3">
              {(only === "battery" || kind === "battery") && d.battery ? (
                <>
                  <Row l={tr("الشحن")} v={`${f(d.battery.soc, 0)}%`} />
                  <Row l={tr("الصحة")} v={`${f(d.battery.soh, 0)}%`} />
                  <Row l={tr("الجهد")} v={`${f(d.battery.v)} V`} />
                  <Row l={tr("التيار")} v={`${f(d.battery.a)} A`} />
                  <Row l={tr("القدرة")} v={`${stationText(d.battery.kw, "kW")} `} />
                  <Row l={tr("الحرارة")} v={`${f(d.battery.tempC)} °C`} />
                </>
              ) : (
                d.kind === "inverter" && (
                  <>
                    <Row l={tr("القدرة الآن")} v={`${stationText(d.powerKw, "kW")} `} />
                    <Row l={tr("إنتاج اليوم")} v={`${stationText(d.dayKwh, "kWh")} `} />
                    <Row l={tr("الإنتاج الكلي")} v={`${stationText(d.totalKwh, "kWh")} `} />
                    <Row l={tr("الحرارة")} v={`${f(d.tempC)} °C`} />
                    <Row l={tr("التردد")} v={`${f(d.freq, 2)} Hz`} />
                    {d.phases.map((p) => (
                      <Row
                        key={p.n}
                        l={`${tr("الطور ")}${p.n}${tr("")}`}
                        v={`${f(p.v)} V · ${f(p.a)} A`}
                      />
                    ))}
                    {d.strings.map((s) => (
                      <Row
                        key={s.n}
                        l={`${tr("سلسلة PV")}${s.n}${tr("")}`}
                        v={`${f(s.v)} V · ${f(s.a)} A`}
                      />
                    ))}
                    {d.battery && (
                      <Row
                        l={tr("البطارية")}
                        v={`${f(d.battery.soc, 0)}% · ${stationText(d.battery.kw, "kW")} `}
                      />
                    )}
                  </>
                )
              )}
            </div>
            {d.measurements?.length ? (
              <details className="mt-3">
                <summary className="cursor-pointer text-xs font-bold">
                  {tr("جميع القراءات المقاسة (")}
                  {d.measurements.length})
                </summary>
                <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {d.measurements.map((m) => (
                    <Row key={m.key} l={m.key} v={m.value ? `${m.value} ${m.unit}` : "—"} />
                  ))}
                </div>
              </details>
            ) : null}
          </details>
        ))}
      </div>
    </div>
  );
}
function Row({ l, v }: { l: string; v: string }) {
  const { tr, language, direction } = useCloudLanguage();
  return (
    <div className="min-w-0 rounded-lg bg-muted/50 px-2 py-1.5">
      <p className="truncate text-[11px] text-muted-foreground">{l}</p>
      <p className="truncate text-sm font-bold" dir="ltr">
        {v}
      </p>
    </div>
  );
}
function Alarms({ get, id, cloud = false }: { get: Get; id: string; cloud?: boolean }) {
  const { tr, language, direction } = useCloudLanguage();
  const [history, setHistory] = useState(false);
  const q = useQuery({
    queryKey: ["st-al", id],
    queryFn: () => get("alarms"),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  if (q.isLoading)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {tr("جارٍ التحميل...")}
      </p>
    );
  if (q.data && !q.data.ok)
    return (
      <p role="alert" className="text-sm text-destructive">
        {q.data.error}
      </p>
    );
  const list = [...(q.data?.ok ? (q.data.alarms ?? []) : [])].sort(
    (x, y) => Number(y.open) - Number(x.open) || Date.parse(y.at) - Date.parse(x.at),
  );
  const shown = cloud ? list.filter((a) => (history ? !a.open : a.open)) : list;
  if (!list.length && !cloud)
    return <p className="text-sm text-muted-foreground">{tr("لا توجد تنبيهات")}</p>;
  return (
    <div className="cloud-alarm-list grid gap-2">
      {cloud && (
        <div className="cloud-alarm-tabs">
          <button aria-pressed={!history} onClick={() => setHistory(false)}>
            {tr("الحالية")}
          </button>
          <button aria-pressed={history} onClick={() => setHistory(true)}>
            {tr("السجل")}
          </button>
        </div>
      )}
      {!shown.length && <p>{tr("لا توجد تنبيهات")}</p>}
      {shown.map((a, i) => (
        <div
          key={i}
          className={`rounded-xl border px-3 py-2 text-sm ${!a.open ? "border-border opacity-70" : a.level >= 3 ? "border-red-600/40" : "border-orange-500/40"}`}
        >
          <div className="flex items-center justify-between gap-2">
            <b>{language === "en" ? a.msg : alarmAr(a.msg)}</b>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${!a.open ? "bg-muted text-muted-foreground" : a.level >= 3 ? "bg-red-600/10 text-red-600" : "bg-orange-500/10 text-orange-600"}`}
            >
              {!a.open ? tr("انتهى") : tr("نشط")}
            </span>
          </div>
          <p className="text-xs text-muted-foreground" dir="ltr">
            {a.code} · {a.device} · {new Date(a.at).toLocaleString(language)}
          </p>
        </div>
      ))}
    </div>
  );
}
function Sim({
  get,
  id,
  expectedDaily,
  source,
}: {
  source: string;
  get: Get;
  id: string;
  expectedDaily: number | null;
}) {
  const { tr, language, direction } = useCloudLanguage();
  const year = todayFor("year");
  const q = useQuery({
    queryKey: ["st-ch", id, "year", year],
    queryFn: () => get("chart", "year", year),
  });
  const pts = (q.data?.ok ? (q.data.chart ?? []) : []).map((p) => {
    const [y, m] = p.t.split("-").map(Number);
    const days = new Date(y ?? 0, m ?? 1, 0).getDate();
    const exp = expectedDaily == null ? null : Math.round(expectedDaily * days);
    return { t: p.t.slice(5), actual: p.pv, expected: exp };
  });
  const tA = measuredTotal(pts.map((p) => p.actual)),
    tE = measuredTotal(pts.map((p) => p.expected));
  return (
    <div className="grid gap-2">
      <div className="grid grid-cols-3 gap-2">
        <Stat l={tr("الفعلي هذه السنة")} {...stationValue(tA, "kWh")} />
        <Stat l={tr("المتوقع")} {...stationValue(expectedDaily == null ? null : tE, "kWh")} />
        <Stat
          l={tr("نسبة الأداء")}
          v={tA != null && expectedDaily != null && tE ? f((tA / tE) * 100, 0) : "—"}
          u="%"
        />
      </div>
      <div className="h-72 rounded-xl border border-border p-1" dir="ltr">
        {pts.length > 0 && (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={pts}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="t" fontSize={10} />
              <YAxis
                fontSize={10}
                width={80}
                tickFormatter={(v: number) => stationText(v, "kWh")}
              />
              <Tooltip formatter={(v: number) => stationText(v, "kWh")} />
              <Legend />
              <Bar dataKey="actual" name={tr("الفعلي")} fill={C.pv} radius={[3, 3, 0, 0]} />
              {expectedDaily != null && (
                <Line
                  dataKey="expected"
                  name={tr("المتوقع (دراسة الأداء)")}
                  stroke={C.load}
                  strokeDasharray="5 4"
                  strokeWidth={2}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {expectedDaily == null
          ? `${tr("الإنتاج الفعلي من ")}${source}${tr(". يظهر المتوقع عند إضافة دراسة أداء سنوي للمحطة.")}`
          : `${tr("المتوقع من «دراسة الأداء السنوي» للمحطة: ")}${stationText(expectedDaily, "kWh")}${tr("  يومياً.")}`}
      </p>
    </div>
  );
}
function Info({
  o,
  customer,
  expectedDaily,
}: {
  o: O;
  customer?: string | undefined;
  expectedDaily: number | null;
}) {
  const { tr, language, direction } = useCloudLanguage();
  return (
    <div className="grid grid-cols-2 gap-2 text-sm">
      <Row l={tr("اسم المحطة")} v={o.name} />
      <Row l={tr("القدرة المركبة")} v={`${stationText(o.capacityKwp, "kWp")} `} />
      <Row l={tr("الموقع")} v={o.address || "—"} />
      <Row l={tr("تاريخ التشغيل")} v={o.installDate || "—"} />
      {customer && <Row l={tr("العميل")} v={customer} />}
      {o.lat != null && o.lng != null && (
        <iframe
          title={tr("موقع المحطة")}
          className="col-span-2 h-56 w-full rounded-2xl border border-border"
          src={`https://www.openstreetmap.org/export/embed.html?bbox=${o.lng - 0.01},${o.lat - 0.01},${o.lng + 0.01},${o.lat + 0.01}&marker=${o.lat},${o.lng}`}
        />
      )}
    </div>
  );
}

function CloudSettings({ o, get, id }: { o: O; get: Get; id: string }) {
  const { tr, language, direction } = useCloudLanguage();
  const [open, setOpen] = useState("");
  return (
    <section className="cloud-settings-list">
      <h2 className="sr-only">{tr("إعدادات المحطة")}</h2>
      {[
        { id: "info", l: tr("المعلومات الأساسية") },
        { id: "inverter", l: tr("العاكس") },
        { id: "tariff", l: tr("التعرفة") },
        { id: "firmware", l: tr("ترقية البرنامج الثابت") },
      ].map((item) => (
        <div key={item.id}>
          <button
            aria-expanded={open === item.id}
            onClick={() => setOpen(open === item.id ? "" : item.id)}
          >
            <FileText className="size-5" />
            <span>{item.l}</span>
            <ChevronLeft className="size-5" />
          </button>
          {open === item.id && (
            <div className="cloud-settings-content">
              {item.id === "info" ? (
                <Info o={o} expectedDaily={null} />
              ) : item.id === "inverter" ? (
                <Devices get={get} id={id} only="all" />
              ) : (
                <p>
                  {item.id === "tariff"
                    ? tr(
                        "تعديل التعرفة عن طريق فريق أكتس. الإيرادات تُعرض فقط عند توفرها من المحطة.",
                      )
                    : tr(
                        "ترقية البرنامج الثابت غير متاحة في اتصال المحطة الحالي؛ تواصل مع فريق أكتس.",
                      )}
                </p>
              )}
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
