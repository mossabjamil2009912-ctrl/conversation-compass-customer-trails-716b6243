// Generate once, offline; never imported by application routes or generated at runtime.
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { requireOfflineOutput } from './project-transfer.mjs';
export function generateSessionSecrets() {
  return Object.fromEntries(['QUOTE_SESSION_SECRET', 'NOC_EDIT_SESSION_SECRET', 'ACTES_CLOUD_SESSION_SECRET'].map(name => [name, randomBytes(48).toString('hex')]));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const index = process.argv.indexOf('--output');
    if (index < 0 || !process.argv[index + 1]) throw new Error('حدد --output خارج المشروع');
    const output = requireOfflineOutput(process.cwd(), process.argv[index + 1]);
    await writeFile(output, JSON.stringify(generateSessionSecrets(), null, 2), { mode: 0o600, flag: 'wx' });
    console.log('تم إنشاء مفاتيح جلسات جديدة في ملف خاص خارج المشروع؛ أضفها إلى أسرار الوجهة، ولا ترفقها بحزمة الكود.');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}