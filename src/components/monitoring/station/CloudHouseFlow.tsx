import type { StationOverview } from "@/lib/telemetry/solis.server";
import { useCloudLanguage } from "@/components/CloudLanguage";
import villa from "@/assets/station-realistic-villa.png.asset.json";
import actesMark from "@/assets/actes-flow-wordmark.png.asset.json";
import { stationValue, stationText } from "./station-units";
import { flowDirection } from "./station-utils";

/** Self-contained isometric artwork with measured overlays; never inferred energy values. */
export function CloudHouseFlow({ o, paused }: { o: StationOverview; paused: boolean }) {
  const { tr, direction } = useCloudLanguage();
  const labels = [
    { key: "solar", name: "PV", value: o.powerKw, x: 20, y: 0, width: 235, leader: "M20 62H190V170" },
    { key: "load", name: tr("الأحمال Load"), value: o.loadKw, x: 235, y: 0, width: 340, leader: "M235 62H390V268" },
    { key: "gen", name: tr("المولد"), value: o.genKw, x: 20, y: 515, width: 180, leader: "M20 515V440H30" },
    { key: "battery", name: `${tr("البطارية")} ${stationText(o.soc, "%")}`, value: o.batteryKw, x: 220, y: 515, width: 220, leader: "M220 515V468H255" },
    { key: "grid", name: tr("الشبكة"), value: o.gridKw, x: 450, y: 515, width: 145, leader: "M450 515V480L400 460V430" },
  ];
  const paths = [
    { key: "solar" as const, value: o.powerKw, path: "M245 175V285H318V355" },
    { key: "load" as const, value: o.loadKw, path: "M328 355V303H350V268" },
    { key: "battery" as const, value: o.batteryKw, path: "M318 390V460H255" },
    { key: "grid" as const, value: o.gridKw, path: "M328 390V450H400V430" },
    { key: "gen" as const, value: o.genKw, path: "M30 440V475H308V390" },
  ];
  const batteryDirection = flowDirection("battery", o.batteryKw);
  return (
    <svg className={`cloud-house-scene cloud-circular-scene${paused ? " is-paused" : ""}`} viewBox="0 0 600 590" role="img" aria-label={tr("منظومة الطاقة على منزل ثلاثي الأبعاد")}>
      <g className="cloud-house-leaders" aria-hidden="true">
        {labels.map((n) => <path key={n.key} d={n.leader} />)}
      </g>
      <image href={villa.url} x="0" y="105" width="600" height="400" />
      <image href={actesMark.url} x="302" y="340" width="31" height="9" />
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
