import { createFileRoute } from "@tanstack/react-router";
import { ActesCloudWelcome } from "@/components/ActesCloudWelcome";
export const Route = createFileRoute("/cloud")({
  head: () => ({
    meta: [
      { title: "ACTES Cloud — محطتك معك، أينما كنت" },
      {
        name: "description",
        content: "بوابة أكتس الخاصة لمتابعة محطات الطاقة والبطارية والتواصل مع الدعم الفني.",
      },
      { property: "og:title", content: "ACTES Cloud" },
      {
        property: "og:description",
        content: "محطتك معك، أينما كنت. متابعة الطاقة وعناية مستمرة من أكتس.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "theme-color", content: "#08182D" },
      { name: "apple-mobile-web-app-title", content: "ACTES Cloud" },
    ],
  }),
  component: ActesCloudWelcome,
});
