import { useCloudLanguage } from "@/components/CloudLanguage";
import { createFileRoute, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { z } from "zod";
import { ActesCloudDashboard, cloudHomeOptions } from "@/components/ActesCloudDashboard";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/cloud_/home")({
  validateSearch: z.object({ station: z.string().optional(), section: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "ACTES Cloud — محطاتي" },
      { name: "description", content: "محطاتك وتقارير الطاقة ومحادثة دعم أكتس في بوابة خاصة." },
      { property: "og:title", content: "ACTES Cloud" },
      { property: "og:description", content: "بوابتك الخاصة لمحطات الطاقة." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
      { name: "theme-color", content: "#08182D" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(cloudHomeOptions()),
  pendingComponent: CloudPending,

  errorComponent: CloudError,
  notFoundComponent: CloudMissing,

  component: ActesCloudDashboard,
});
function CloudError({ error, reset }: ErrorComponentProps) {
  const { tr, language, direction } = useCloudLanguage();
  const router = useRouter();
  return (
    <main dir={direction} className="grid min-h-dvh place-items-center bg-background p-6">
      <section className="grid max-w-md gap-4 rounded-2xl border border-border bg-card p-6">
        <h1 className="text-xl font-bold">{tr("افتح بوابتك الآمنة")}</h1>
        <p role="alert">{tr(error instanceof Error ? error.message : "تعذر فتح البوابة")}</p>
        <Button
          onClick={async () => {
            await router.invalidate();
            reset();
          }}
        >
          {tr("إعادة المحاولة")}
        </Button>
        <Button variant="outline" asChild>
          <Link to="/cloud">{tr("العودة للدخول")}</Link>
        </Button>
      </section>
    </main>
  );
}

function CloudPending() {
  const { tr, direction } = useCloudLanguage();
  return (
    <main dir={direction} className="grid min-h-dvh place-items-center bg-background">
      <p role="status">{tr("جارٍ فتح محطاتك…")}</p>
    </main>
  );
}
function CloudMissing() {
  const { tr, direction } = useCloudLanguage();
  return (
    <main dir={direction} className="p-6">
      {tr("المحطة غير متاحة.")}
    </main>
  );
}
