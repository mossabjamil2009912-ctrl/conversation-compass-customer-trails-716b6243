import { Battery, Fuel, Home, UtilityPole, Sun, Zap } from "lucide-react";
import type { StationOverview } from "@/lib/telemetry/solis.server";
import { useCloudLanguage } from "@/components/CloudLanguage";
import { stationText } from "./station-units";
import { flowDirection } from "./station-utils";
import actesMark from "@/assets/migrated/actes-logo-clean.png.asset.json";
/** Same six-node arrangement as the supplied reference; unknown grid-load stays unknown. */
export function CloudCircularFlow({ o, paused }: { o: StationOverview; paused: boolean }) {
  const { tr, language } = useCloudLanguage();
  const nodes = [
    {
      key: "solar" as const,
      x: 86,
      y: 66,
      label: "PV",
      value: o.powerKw,
      Icon: Sun,
      path: "M146 66H190Q222 66 222 100V190",
      input: true,
    },
    {
      key: "grid" as const,
      x: 414,
      y: 66,
      label: tr("الشبكة"),
      value: o.gridKw,
      Icon: UtilityPole,
      path: "M354 66H310Q278 66 278 100V190",
      input: false,
    },
    {
      key: "gen" as const,
      x: 86,
      y: 224,
      label: tr("المولد"),
      value: o.genKw,
      Icon: Fuel,
      path: "M146 224H190",
      input: true,
    },
    {
      key: "gridLoad",
      x: 414,
      y: 224,
      label: tr("أحمال الشبكة"),
      value: null,
      Icon: Home,
      path: "M310 224H354",
      input: false,
    },
    {
      key: "battery" as const,
      x: 86,
      y: 382,
      label: tr("البطارية"),
      value: o.batteryKw,
      Icon: Battery,
      path: "M222 280V352Q222 382 190 382H146",
      input: false,
    },
    {
      key: "load" as const,
      x: 414,
      y: 382,
      label: language === "en" ? "Total Load" : "إجمالي الأحمال",
      value: o.loadKw,
      Icon: Home,
      path: "M278 280V352Q278 382 310 382H354",
      input: false,
    },
  ];
  return (
    <svg
      viewBox="0 0 500 456"
      role="img"
      aria-label={tr("تدفق طاقة المحطة")}
      className={`cloud-circular-scene ${paused ? "is-paused" : ""}`}
    >
      {nodes.map((n) => {
        const dir =
          n.key === "gridLoad"
            ? 0
            : flowDirection(n.key as "solar" | "grid" | "gen" | "battery" | "load", n.value);
        // Paths for solar/genset go into the inverter; grid/battery/load go out.
        const reverse = n.key === "grid" ? dir === 1 : n.key === "battery" ? dir === -1 : false;
        const color = dir === 0 ? "var(--muted-foreground)" : `var(--flow-${n.key})`;
        return (
          <g key={n.key} data-flow={n.key} data-direction={dir}>
            <path d={n.path} fill="none" stroke={color} strokeWidth="1.6" opacity=".5" />
            {dir !== 0 && (
              <path
                className="cloud-flow-dashes"
                style={{ animationDirection: reverse ? "reverse" : "normal" }}
                d={n.path}
                fill="none"
                stroke={color}
                strokeWidth="3"
                strokeDasharray="5 18"
              />
            )}
            <circle
              cx={n.x}
              cy={n.y}
              r="57"
              stroke={color}
              strokeWidth="1.5"
              fill="var(--card)"
              fillOpacity=".65"
            />
            <foreignObject x={n.x - 51} y={n.y - 50} width="102" height="100">
              <div className="cloud-circle-reading" style={{ color }}>
                <n.Icon size={26} strokeWidth={1.4} />
                {n.key === "battery" && <small>{stationText(o.soc, "%")}</small>}
                <b>
                  {n.value == null
                    ? "—"
                    : stationText(Math.abs(n.value), "kW").replace(/\s*kW$/, "")}
                </b>
                <span>kW</span>
              </div>
            </foreignObject>
            <text x={n.x} y={n.y + 78} textAnchor="middle" fontSize="14" fill="var(--foreground)">
              {n.label}
            </text>
          </g>
        );
      })}
      <circle
        cx="250"
        cy="224"
        r="58"
        stroke="var(--cloud-navy)"
        strokeWidth="1.7"
        fill="var(--card)"
      />
      <foreignObject x="200" y="178" width="100" height="94">
        <div className="cloud-circle-reading cloud-circle-inverter">
          <Zap size={36} strokeWidth={1.4} />
          <img src={actesMark.url} alt="ACTES" width={78} height={35} className="cloud-circle-inverter-mark" />
        </div>
      </foreignObject>
    </svg>
  );
}
