// Offline only: compile owner-reviewed reference rows, never read or write live Cloud.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { prepareMerge } from './actes-backup.ts';
import { requireOfflineOutput } from './project-transfer.mjs';
const allowed = new Set(['catalog_items', 'acts_options', 'bot_texts', 'bot_steps']);
export function reviewedSeed(tables) {
  if (!Array.isArray(tables) || !tables.length) throw new Error('بيانات التهيئة فارغة');
  for (const table of tables) {
    if (!allowed.has(table?.name)) throw new Error('لا تضمّن العملاء أو الحسابات أو إعدادات الربط في بذور الكود');
    if (!Array.isArray(table.columns) || !table.columns.length || new Set(table.columns).size !== table.columns.length || table.columns.some(c => typeof c !== 'string' || !/^\w+$/.test(c))) throw new Error('أعمدة بيانات التهيئة غير صالحة');
    if (!Array.isArray(table.rows) || table.rows.some(row => !Array.isArray(row) || row.length !== table.columns.length || row.some(v => v !== null && typeof v !== 'string'))) throw new Error('صفوف بيانات التهيئة غير صالحة');
  }
  if (new Set(tables.map(t => t.name)).size !== tables.length) throw new Error('جدول تهيئة مكرر');
  return prepareMerge(tables).sql;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (!process.argv.includes('--approved')) throw new Error('تحتاج بيانات مرجعية راجعها المالك وخيار --approved؛ لا تستخدم أسعار الاختبارات');
    const arg = name => process.argv[process.argv.indexOf(name) + 1];
    if (!process.argv.includes('--input') || !process.argv.includes('--output')) throw new Error('حدد --input و --output');
    const output = requireOfflineOutput(process.cwd(), arg('--output'));
    const sql = reviewedSeed(JSON.parse(await readFile(arg('--input'), 'utf8')));
    await writeFile(output, `BEGIN;\n${sql}\nCOMMIT;\n`, { mode: 0o600, flag: 'wx' });
    console.log('جهزت بذور إدراج فقط للمراجعة؛ لم تُطبق على أي بيانات حالية.');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
