// Offline archive verification. No extraction or calls to external services.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import JSZip from 'jszip';
import { transferablePath, assertBlankTemplate } from './project-transfer.mjs';

export async function verifyTransfer(bytes) {
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const entry = zip.file('TRANSFER-MANIFEST.json');
  if (!entry) throw new Error('قائمة تحقق الحزمة غير موجودة');
  const manifest = JSON.parse(await entry.async('string'));
  if (manifest.version !== 2 || manifest.file_count !== manifest.files?.length || !manifest.media_bytes_included) throw new Error('قائمة تحقق الحزمة غير مكتملة');
  const seen = new Set();
  for (const file of manifest.files) {
    if (typeof file.path !== 'string' || !transferablePath(file.path) || seen.has(file.path)) throw new Error('ملف ممنوع أو مكرر في الحزمة');
    seen.add(file.path);
    const item = zip.file(file.path);
    if (!item || item.unsafeOriginalName !== undefined && item.unsafeOriginalName !== file.path) throw new Error(`ملف مفقود أو مساره غير آمن: ${file.path}`);
    const data = await item.async('nodebuffer');
    if (file.path.split('/').at(-1) === '.env.example') assertBlankTemplate(data.toString('utf8'));
    if (data.length !== file.bytes || createHash('sha256').update(data).digest('hex') !== file.sha256) throw new Error(`بصمة ملف لا تطابق الحزمة: ${file.path}`);
  }
  for (const item of Object.values(zip.files)) if (!item.dir && item.name !== 'TRANSFER-MANIFEST.json' && !seen.has(item.name)) throw new Error(`ملف غير مدرج: ${item.name}`);
  for (const path of manifest.migrations_in_order ?? []) if (!seen.has(path)) throw new Error('تاريخ البنية ناقص');
  for (const path of manifest.bundled_media ?? []) if (!seen.has(`public${path}`)) throw new Error('بايتات الوسائط ناقصة');
  if (!seen.has(manifest.schema_reference)) throw new Error('مرجع البنية مفقود');
  return { files: seen.size, media: manifest.bundled_media.length, migrations: manifest.migrations_in_order.length };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const index = process.argv.indexOf('--input');
    if (index < 0 || !process.argv[index + 1]) throw new Error('حدد --input لحزمة النقل');
    console.log(JSON.stringify(await verifyTransfer(await readFile(process.argv[index + 1]))));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}