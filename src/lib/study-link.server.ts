import { outboundAppOrigin } from "./server-url-rules";
/** Link to this deployment, never a signed storage URL or an old redirector. */
export function buildStudyLink(code: string, origin: string): string {
  if (!/^[a-z0-9]{8}$/.test(code)) throw new Error("رمز الملف غير صالح");
  return `${outboundAppOrigin(origin)}/s/${code}`;
}
