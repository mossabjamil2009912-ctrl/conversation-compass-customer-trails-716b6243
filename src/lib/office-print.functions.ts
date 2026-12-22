import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const sendOfficePrint = createServerFn({ method: "POST" })
  .inputValidator((input: FormData) => {
    if (!(input instanceof FormData)) throw new Error("طلب غير صالح");
    const file = input.get("file");
    if (!(file instanceof Blob) || file.size > 15 * 1024 * 1024) throw new Error("الملف غير صالح أو حجمه يتجاوز 15 ميغابايت");
    return { file, pw: z.string().max(200).parse(input.get("pw") ?? "") };
  })
  .handler(async ({ data }) => {
    const { quoteSession, requireQuoteAccess, passwordMatches } = await import("./quote-access.server");
    const { officePrintAllowed, validateOfficePdf } = await import("./office-print");
    const session = await quoteSession(process.env["QUOTE_SESSION_SECRET"]);
    const isAdmin = session.data.mode === "admin" || passwordMatches(data.pw, process.env["DASHBOARD_PASSWORD"]);
    if (!isAdmin) {
      const access = await requireQuoteAccess(data.pw, process.env["DASHBOARD_PASSWORD"], process.env["QUOTE_SESSION_SECRET"]).catch(() => {
        throw new Error("ادخل إلى مسار المستخدم أولاً للطباعة على طابعة المكتب");
      });
      if (!officePrintAllowed(access.session?.data ?? {})) {
        throw new Error("طابعة المكتب متاحة لفريق أكتس والعملاء ذوي رابط موثّق");
      }
    }
    await validateOfficePdf(data.file);
    const { officePrintFetch } = await import("./office-print.server");
    const body = new FormData();
    body.append("data", data.file, "ACTES-document.pdf");
    const response = await officePrintFetch(body);
    if (!response.ok) {
      console.error(`Office print workflow failed [${response.status}]`);
      throw new Error(`تعذر إرسال الملف إلى طابعة المكتب (${response.status})؛ لم يتم تأكيد الطباعة. راجع سجل سير عمل الطباعة في n8n`);
    }
    const result = await response.json().catch(() => null) as { submitted?: boolean } | null;
    if (result?.submitted !== true) throw new Error("لم يؤكد بريد الطابعة استلام الطلب؛ راجع سجل الطباعة قبل إعادة المحاولة");
    return { submitted: true, printed: false, message: "تم إرسال الملف إلى بريد طابعة المكتب؛ خروج الورق لم يُؤكّد بعد" };
  });