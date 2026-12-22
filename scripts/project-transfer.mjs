// Offline-only source packaging. Never imported by application routes.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, lstat, mkdir, writeFile } from 'node:fs/promises';
import { resolve, relative, dirname, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import JSZip from 'jszip';

export function transferablePath(path) {
  const parts = path.split('/');
  if (parts.some(p => ['.git', 'node_modules', '.output', '.oj-cache', '.tanstack', '.nitro', '.wrangler', 'dist', '__pycache__'].includes(p))) return false;
  if (parts.some(p => (p.startsWith('.env') && p !== '.env.example') || p === '.dev.vars' || p === 'session-secrets.json')) return false;
  if (parts.some(p => /\.(pem|key|p12|zip|log)$/i.test(p))) return false;
  if (path.startsWith('.lovable/') && path !== '.lovable/design.md') return false;
  if (path === 'supabase/config.toml' || path.startsWith('docs/data/')) return false;
  if (path.startsWith('data/') && !['data/backup/catalog_items.json', 'data/backup/catalogs.json'].includes(path)) return false;
  return !isAbsolute(path) && !parts.includes('..');
}

export function requireOfflineOutput(root, output) {
  const path = resolve(output);
  const rel = relative(resolve(root), path);
  if (rel !== '..' && !rel.startsWith('../') && !isAbsolute(rel)) throw new Error('احفظ حزمة النقل خارج مجلد المشروع');
  return path;
}

export function assertBlankTemplate(content) {
  for (const line of content.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s*[A-Z][A-Z0-9_]*\s*=\s*$/.test(line)) throw new Error('قالب الإعدادات يجب أن يحتوي أسماء فارغة فقط');
  }
}

export function mediaPaths(files) {
  const paths = new Set();
  for (const { path, content } of files) {
    if (path.endsWith('.local.json') || path.endsWith('.asset.json')) {
      const pointer = JSON.parse(content);
      if (typeof pointer.url === 'string' && /^\/(?:__l5e\/assets-v1|media)\//.test(pointer.url)) paths.add(pointer.url);
    }
    if (!path.startsWith('src/test/') && /\.(?:tsx?|css|webmanifest)$/.test(path)) {
      const activeContent = content.replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const match of activeContent.matchAll(/\/(?:__l5e\/assets-v1|media)\/[A-Za-z0-9_./%+-]+\.(?:png|jpe?g|webp|svg|ico|mp3|wav|woff2?|ttf|pdf)/g)) paths.add(match[0]);
    }
  }
  for (const path of paths) if (path.split('/').some(p => p === '..' || p === '.') || path.includes('%')) throw new Error('مسار وسائط غير آمن');
  return [...paths].sort();
}

export function localAssetOrigin(value) {
  const url = new URL(value);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('جمع الوسائط متاح من المعاينة المحلية فقط');
  return url.origin;
}

export async function buildTransfer(root, env = {}, options = {}) {
  const zip = new JSZip();
  const names = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root }).toString().split('\0');
  const secrets = Object.entries(env).filter(([name, value]) => /PASSWORD|SECRET|API_KEY|KEY_SECRET|SERVICE_ROLE_KEY|ACCESS_TOKEN/.test(name) && !/PUBLISHABLE|^VITE_/.test(name) && typeof value === 'string' && value.length >= 12).map(([, value]) => value);
  const files = [];
  for (const name of [...new Set(names)].filter(n => n && transferablePath(n)).sort()) {
    const path = resolve(root, name);
    if (!(await lstat(path)).isFile()) throw new Error(`ملف غير عادي لا يسمح بنقله: ${name}`);
    const bytes = await readFile(path);
    if (name.split('/').at(-1) === '.env.example') assertBlankTemplate(bytes.toString('utf8'));
    if (secrets.some(secret => bytes.includes(Buffer.from(secret)))) throw new Error(`أوقف النقل: توجد قيمة سرية في ${name}`);
    zip.file(name, bytes);
    files.push({ path: name, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
  }
  const journal = JSON.parse(await readFile(resolve(root, 'drizzle/migrations/meta/_journal.json'), 'utf8'));
  const migrations = journal.entries.map(entry => `drizzle/migrations/${entry.tag}.sql`);
  for (const migration of migrations) if (!files.some(file => file.path === migration)) throw new Error(`ملف هجرة مفقود: ${migration}`);
  const textFiles = [];
  for (const file of files.filter(f => /\.(?:local\.json|asset\.json|tsx?|css|webmanifest)$/.test(f.path))) textFiles.push({ path: file.path, content: await readFile(resolve(root, file.path), 'utf8') });
  const media = mediaPaths(textFiles);
  const missingMedia = media.filter(url => !files.some(f => f.path === `public${url}`));
  if (missingMedia.length && !options.assetOrigin) throw new Error(`يلزم --asset-origin لجمع ${missingMedia.length} ملف وسائط فعلي؛ المؤشرات وحدها ليست نسخة مستقلة`);
  const origin = options.assetOrigin ? localAssetOrigin(options.assetOrigin) : null;
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(4, missingMedia.length) }, async () => {
    while (next < missingMedia.length) {
      const url = missingMedia[next++];
      const response = await fetch(new URL(url, origin), { redirect: 'error', signal: AbortSignal.timeout(30000) });
      if (!response.ok || /text\/html|application\/json/.test(response.headers.get('content-type') ?? '')) throw new Error(`تعذر جمع ملف الوسائط: ${url}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (!bytes.length || /^\s*<!doctype html/i.test(bytes.subarray(0, 100).toString())) throw new Error(`وسائط فارغة أو غير صحيحة: ${url}`);
      const path = `public${url}`;
      zip.file(path, bytes);
      files.push({ path, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
    }
  }));
  // Read-only consolidated reference; the destination still applies its ordered migration history once.
  const schema = ['-- ACTES schema reference. Do not apply in addition to the ordered migrations.\n'];
  for (const migration of migrations) schema.push(`-- Source: ${migration}\n${await readFile(resolve(root, migration), 'utf8')}\n`);
  const schemaBytes = Buffer.from(schema.join('\n'));
  zip.file('db/schema-reference.sql', schemaBytes);
  files.push({ path: 'db/schema-reference.sql', bytes: schemaBytes.length, sha256: createHash('sha256').update(schemaBytes).digest('hex') });
  files.sort((a, b) => a.path.localeCompare(b.path));
  const workflow = await readFile(resolve(root, 'docs/n8n/actes-bot-workflow.json'), 'utf8');
  const legacyWorkflowAssetLinks = [...new Set(workflow.match(/https:\/\/project--[^\s"\\]+\.lovable\.app\/__l5e\/assets-v1\/[^\s"\\]+/g) ?? [])];
  const archivedWorkflowReview = [];
  for (const file of files.filter(f => /^(?:n8n\/|docs\/n8n\/).*\.json$/.test(f.path))) {
    const content = await readFile(resolve(root, file.path), 'utf8');
    const links = [...new Set(content.match(/https:\/\/[^\s"\\]*(?:lovable\.app|vercel\.app)[^\s"\\]*/g) ?? [])];
    if (links.length) archivedWorkflowReview.push({ path: file.path, links });
  }
  const manifest = {
    version: 2, kind: 'source-transfer-not-live-data-backup', file_count: files.length,
    bundled_media: media, media_bytes_included: true, schema_reference: 'db/schema-reference.sql',
    migrations_in_order: migrations, storage_requirements: 'docs/TRANSFER-REQUIREMENTS.json',
    catalog: 'approved-external-service', secret_files_excluded: true, configured_secret_values_scan: true,
    archived_workflow_legacy_asset_urls_needing_cutover_review: legacyWorkflowAssetLinks,
    archived_workflows_never_auto_activate: archivedWorkflowReview,
    requires_before_cutover: ['current-official-database-export', 'account-and-membership-restore', 'private-storage-file-bytes', 'destination-managed-cloud-configuration', 'provider-connections-and-secrets', 'scheduled-jobs-and-callback-cutover', 'destination-browser-verification'],
    files,
  };
  zip.file('TRANSFER-MANIFEST.json', JSON.stringify(manifest, null, 2));
  return { zip, manifest };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const index = process.argv.indexOf('--output');
    if (index < 0 || !process.argv[index + 1]) throw new Error('حدد --output بمسار خارج المشروع');
    const output = requireOfflineOutput(process.cwd(), process.argv[index + 1]);
    const assetIndex = process.argv.indexOf('--asset-origin');
    const { zip, manifest } = await buildTransfer(process.cwd(), process.env, { assetOrigin: assetIndex >= 0 ? process.argv[assetIndex + 1] : undefined });
    const bytes = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, bytes, { mode: 0o600, flag: 'wx' });
    console.log(`جهزت حزمة الكود: ${manifest.file_count} ملفاً، ${manifest.migrations_in_order.length} هجرات. لا تشمل بيانات العملاء الحالية أو الأسرار أو الملفات الخاصة.`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
