/** Explicit owner-approved destination only; no imported repository fallback. */
export function approvedBackupRepository(value: string | undefined): string | null {
  const repo = value?.trim();
  if (!repo || !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9_.-]{1,100}$/.test(repo)) return null;
  const name = repo.split("/")[1];
  return name === "." || name === ".." ? null : repo;
}