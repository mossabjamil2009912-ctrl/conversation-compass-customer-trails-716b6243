export const OFFICE_PRINT_MAX_BYTES = 15 * 1024 * 1024;

export async function validateOfficePdf(file: Blob) {
  if (file.size < 100 || file.size > OFFICE_PRINT_MAX_BYTES ||
      new TextDecoder().decode(await file.slice(0, 5).arrayBuffer()) !== "%PDF-") {
    throw new Error("اختر ملف PDF صالحاً لا يتجاوز 15 ميغابايت");
  }
}

export function officePrintAllowed(access: { mode?: string; teamId?: string; customer?: boolean; phone?: string }) {
  return access.mode === "admin" || (access.mode === "user" &&
    (Boolean(access.teamId) || Boolean(access.customer && access.phone)));
}