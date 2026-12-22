import { useCloudLanguage } from "@/components/CloudLanguage";
import { useState, useEffect } from "react";
import { Box, Network, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CloudCircularFlow } from "./CloudCircularFlow";
import { CloudHouseFlow } from "./CloudHouseFlow";
import { stationText } from "./station-units";
import type { StationOverview } from "@/lib/telemetry/solis.server";
export function CloudEnergyFlow({ o }: { o: StationOverview }) {
  const { tr } = useCloudLanguage();
  const [threeD, setThreeD] = useState(false);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    setPaused(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  return (
    <section className="cloud-energy-block" aria-label={tr("تدفق طاقة المحطة")}>
      <div className="cloud-flow-tools">
        <span>{tr("تدفق الطاقة")}</span>
        <Button
          variant="ghost"
          size="icon"
          aria-label={threeD ? tr("عرض ثنائي الأبعاد") : tr("عرض ثلاثي الأبعاد")}
          onClick={() => setThreeD(!threeD)}
        >
          {threeD ? <Network className="size-5" /> : <Box className="size-5" />}
        </Button>
      </div>
      {threeD ? (
        <CloudHouseFlow o={o} paused={paused} />
      ) : (
        <CloudCircularFlow o={o} paused={paused} />
      )}
      <div className="cloud-battery-strip">
        <strong>{tr("البطارية")}</strong>
        <ChevronRight className="cloud-battery-chevron size-4" aria-hidden="true" />
        <div aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} data-filled={o.soc != null && i < Math.round(Math.min(100, Math.max(0, o.soc)) / 10)} />
          ))}
        </div>
        <b dir="ltr">{stationText(o.soc, "%")}</b>
      </div>
    </section>
  );
}
