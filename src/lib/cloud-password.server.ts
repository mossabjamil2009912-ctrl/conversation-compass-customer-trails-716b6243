const iterations = 100_000;
const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
async function derive(password: string, salt: Uint8Array) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return hex(
    new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: "PBKDF2", salt: new Uint8Array(salt), iterations, hash: "SHA-256" },
        key,
        256,
      ),
    ),
  );
}
export async function hashCloudPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2:${hex(salt)}:${await derive(password, salt)}`;
}
export async function verifyCloudPassword(password: string, stored: string) {
  const match = /^pbkdf2:([a-f0-9]{32}):([a-f0-9]{64})$/.exec(stored);
  if (!match?.[1] || !match[2]) return false;
  const salt = new Uint8Array(match[1].match(/../g)!.map((p) => parseInt(p, 16)));
  const actual = await derive(password, salt);
  let difference = 0;
  for (let i = 0; i < actual.length; i++)
    difference |= actual.charCodeAt(i) ^ match[2].charCodeAt(i);
  return difference === 0;
}
export function freshCloudVerification(
  data: { phone?: string; verifiedAt?: string; portalToken?: string; accountVersion?: number },
  now = Date.now(),
) {
  const age = now - Date.parse(data.verifiedAt ?? "");
  return Boolean(
    data.phone && !data.portalToken && data.accountVersion == null && age >= 0 && age <= 300_000,
  );
}
