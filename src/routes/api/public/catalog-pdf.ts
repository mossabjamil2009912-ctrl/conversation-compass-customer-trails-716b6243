import { createFileRoute } from "@tanstack/react-router";

// Public read-only product PDFs, verified against the approved public library by ID.
export const Route = createFileRoute("/api/public/catalog-pdf")({
  server: { handlers: {
    GET: async ({ request }) => {
      const { serveCatalogPdf } = await import("@/lib/catalog-pdf.server");
      return serveCatalogPdf(request);
    },
  } },
});