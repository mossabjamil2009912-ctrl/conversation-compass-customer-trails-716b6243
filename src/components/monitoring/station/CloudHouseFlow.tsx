import type { StationOverview } from "@/lib/telemetry/solis.server";
import { useCloudLanguage } from "@/components/CloudLanguage";
import actesMark from "@/assets/migrated/actes-logo-clean.png.asset.json";
import { stationValue, stationText } from "./station-units";
import { flowDirection } from "./station-utils";

/** Self-contained isometric artwork with measured overlays; never inferred energy values. */
export function CloudHouseFlow({ o, paused }: { o: StationOverview; paused: boolean }) {
  const { tr, direction } = useCloudLanguage();
  const labels = [
    { key: "solar", name: "PV", value: o.powerKw, x: 20, y: 0, width: 235, leader: "M20 62H190V170" },
    { key: "load", name: tr("الأحمال Load"), value: o.loadKw, x: 340, y: 0, width: 235, leader: "M340 62H390V268" },
    { key: "gen", name: tr("المولد"), value: o.genKw, x: 20, y: 488, width: 180, leader: "M20 488V440H152V414" },
    { key: "battery", name: `${tr("البطارية")} ${stationText(o.soc, "%")}`, value: o.batteryKw, x: 220, y: 488, width: 220, leader: "M220 488V440H264V409" },
    { key: "grid", name: tr("الشبكة"), value: o.gridKw, x: 450, y: 488, width: 145, leader: "M450 488V440H361V399" },
  ];
  const paths = [
    { key: "solar" as const, value: o.powerKw, path: "M245 175V295H308V354" },
    { key: "load" as const, value: o.loadKw, path: "M313 354V303H350V268" },
    { key: "battery" as const, value: o.batteryKw, path: "M308 377V415H264V396" },
    { key: "grid" as const, value: o.gridKw, path: "M316 377V423H361V392" },
    { key: "gen" as const, value: o.genKw, path: "M152 403V430H302V377" },
  ];
  const batteryDirection = flowDirection("battery", o.batteryKw);
  return (
    <svg className={`cloud-house-scene cloud-circular-scene${paused ? " is-paused" : ""}`} viewBox="0 0 600 590" role="img" aria-label={tr("منظومة الطاقة على منزل ثلاثي الأبعاد")}>
      <g className="cloud-house-leaders" aria-hidden="true">
        {labels.map((n) => <path key={n.key} d={n.leader} />)}
      </g>
      <g aria-hidden="true" strokeLinejoin="round">
        {/* Vector artwork stays sharp at every screen size and needs no external background. */}
        <path d="M65 345 290 222 541 350 313 474Z" fill="var(--flow-battery)" opacity=".12" />
        <path d="M65 345V357L313 487V474Z" fill="var(--muted)" />
        <path d="M313 474 541 350V362L313 487Z" fill="var(--border)" />
        <path d="M165 247 289 179 415 248V332L291 401 165 332Z" fill="var(--card)" stroke="var(--border)" strokeWidth="2" />
        <path d="M291 314 415 248V332L291 401Z" fill="var(--muted)" />
        <path d="M145 242 277 133 437 240 291 321Z" fill="var(--cloud-navy)" />
        <path d="M145 242 291 321V332L145 253Z" fill="var(--muted-foreground)" />
        <path d="M291 321 437 240V251L291 332Z" fill="var(--cloud-navy)" opacity=".75" />
        <path d="M191 223 271 158 345 207 264 273Z" fill="var(--flow-solar)" stroke="var(--card)" strokeWidth="2" />
        <g fill="none" stroke="var(--card)" strokeWidth="1" opacity=".65">
          <path d="M211 207 285 257M231 190 305 240M251 174 325 224M216 240 296 175M240 256 320 191" />
        </g>
        <path d="M184 275 219 294V332L184 313ZM236 304 267 321V359L236 342Z" fill="var(--flow-load)" opacity=".35" stroke="var(--cloud-navy)" />
        <path d="M339 309 371 292V348L339 365Z" fill="var(--cloud-navy)" opacity=".7" />
        <path d="M299 346 327 331V378L299 393Z" fill="var(--card)" stroke="var(--cloud-navy)" strokeWidth="2" />
        <path d="M240 373 264 360 283 370V404L260 417 240 406Z" fill="var(--card)" stroke="var(--border)" strokeWidth="2" />
        <path d="M260 382 283 370V404L260 417Z" fill="var(--flow-battery)" opacity=".35" />
        <path d="M121 386 150 371 181 388V413L152 430 121 411Z" fill="var(--muted)" stroke="var(--border)" strokeWidth="2" />
        <path d="M129 389 151 401V417M139 394 161 406" fill="none" stroke="var(--muted-foreground)" strokeWidth="2" />
        <g fill="none" stroke="var(--muted-foreground)" strokeWidth="3">
          <path d="M361 399V339M342 348 381 327M346 358 377 341" />
        </g>
      </g>
      <image href={actesMark.url} x="302" y="350" width="23" height="7" />
      <g aria-hidden="true">
        {paths.map((line) => {
          const d = flowDirection(line.key, line.value);
          return <g key={line.key} data-house-flow={line.key} data-direction={d}>
            <path className="cloud-house-cable" d={line.path} />
            {d !== 0 && <path d={line.path} className="cloud-flow-dashes cloud-house-current" stroke={`var(--flow-${line.key})`} style={{ animationDirection: d < 0 ? "reverse" : "normal" }} />}
          </g>;
        })}
      </g>
      {labels.map((n) => {
        const value = stationValue(n.value == null ? null : Math.abs(n.value), "kW");
        return <foreignObject key={n.key} x={n.x} y={n.y} width={n.width} height={n.key === "battery" ? 102 : 65}>
          <div className="cloud-house-reading" dir={direction}>
            <span>{n.name}</span>
            <div dir="ltr"><b>{value.v}</b> <small>{value.u}</small></div>
            {n.key === "battery" && batteryDirection !== 0 && <em className="cloud-house-battery-state">{tr(batteryDirection < 0 ? "تفريغ" : "شحن")}</em>}
          </div>
        </foreignObject>;
      })}
    </svg>
  );
}
