import { useCloudLanguage } from "@/components/CloudLanguage";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { cloudEnterInvitation } from "@/lib/actes-cloud.functions";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/cloud_/invite/$token")({
  head: () => ({
    meta: [
      { title: "ACTES Cloud — دعوتك الخاصة" },
      { name: "description", content: "فتح بوابة محطتك بدعوة أكتس الخاصة." },
      { property: "og:title", content: "ACTES Cloud" },
      { property: "og:description", content: "دعوة خاصة لمحطتك." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: Invitation,
});
function Invitation() {
  const { tr, language, direction } = useCloudLanguage();
  const { token } = Route.useParams();
  const navigate = Route.useNavigate();
  const enter = useServerFn(cloudEnterInvitation);
  const mutation = useMutation({
    mutationFn: () => enter({ data: { token } }),
    onSuccess: () => navigate({ to: "/cloud/home", replace: true }),
  });
  useEffect(() => {
    mutation.mutate();
  }, []);
  return (
    <main dir={direction} className="grid min-h-dvh place-items-center bg-background p-6">
      <section className="grid max-w-md gap-4 rounded-2xl border border-border bg-card p-6">
        <h1 className="text-xl font-bold">ACTES Cloud</h1>
        {mutation.isError ? (
          <>
            <p role="alert">{tr(mutation.error.message)}</p>
            <Button variant="outline" asChild>
              <Link to="/cloud">{tr("العودة للدخول")}</Link>
            </Button>
          </>
        ) : (
          <p role="status">{tr("جارٍ فتح دعوتك الخاصة…")}</p>
        )}
      </section>
    </main>
  );
}
