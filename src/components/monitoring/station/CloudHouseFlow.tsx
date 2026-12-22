import type { StationOverview } from "@/lib/telemetry/solis.server";
import { useCloudLanguage } from "@/components/CloudLanguage";
import villa from "@/assets/cloud-energy-villa.webp.asset.json";
import actesMark from "@/assets/actes-wordmark-only.png.asset.json";
import { stationValue, stationText } from "./station-units";
import { flowDirection } from "./station-utils";

/** Original villa artwork with measured, directional overlays; never inferred energy values. */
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
      <image href={villa.url} x="0" y="65" width="600" height="450" />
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
