// Offline scripts run in Bun rather than the browser/test DOM.
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
function run(code: string) {
  const result = spawnSync("bun", ["--eval", code], { encoding: "utf8", env: { PATH: process.env["PATH"] ?? "" } });
  expect(result.status, result.stderr).toBe(0);
  return JSON.parse(result.stdout) as unknown;
}
describe("Safe transfer preparation", () => {
  it("excludes secrets, repository metadata and private exports at every depth", () => {
    expect(run(`const {transferablePath:f}=await import('./scripts/project-transfer.mjs'); console.log(JSON.stringify(['.env','nested/.env.production','nested/.git/config','docs/data/customers.csv','data/backup/customers.json','key.pem','supabase/config.toml','.lovable/project.json'].map(f)));`)).toEqual(Array(8).fill(false));
    expect(run(`const {transferablePath:f}=await import('./scripts/project-transfer.mjs'); console.log(JSON.stringify(['src/routes/index.tsx','public/media/imported/ea92e157-e529-482e-923f-3d7d7a508957/actes-logo.png','drizzle/migrations/meta/_journal.json','data/backup/catalog_items.json'].map(f)));`)).toEqual(Array(4).fill(true));
  });
  it("does not write output inside the source project", () => {
    expect(run(`const {requireOfflineOutput:f}=await import('./scripts/project-transfer.mjs'); let blocked=false;try{f('/project','/project/export.zip')}catch{blocked=true};console.log(JSON.stringify([blocked,f('/project','/tmp/export.zip')]));`)).toEqual([true, "/tmp/export.zip"]);
    expect(run(`const {requireOfflineOutput:f}=await import('./scripts/project-transfer.mjs'); let blocked=false;try{f('/project','/project/..hidden.zip')}catch{blocked=true};console.log(JSON.stringify(blocked));`)).toBe(true);
  });
  it("generates insert-only reviewed reference seeds with no customer/account rows", () => {
    const sql = run(`const {reviewedSeed:f}=await import('./scripts/prepare-reviewed-seed.mjs');console.log(JSON.stringify(f([{name:'catalog_items',columns:['key','name'],rows:[['fixture-only',"O'Reilly"]]}])));`);
    expect(sql).toContain("ON CONFLICT DO NOTHING");
    expect(sql).toContain("O''Reilly");
    expect(sql).not.toMatch(/DO UPDATE|TRUNCATE|DELETE FROM/);
    expect(run(`const {reviewedSeed:f}=await import('./scripts/prepare-reviewed-seed.mjs');console.log(JSON.stringify(['customers','user_team','app_settings'].map(name=>{try{f([{name,columns:['id'],rows:[['private']]}]);return false}catch{return true}})));`)).toEqual([true, true, true]);
  });
  it("rejects invalid row lengths and duplicate seed tables", () => {
    expect(run(`const {reviewedSeed:f}=await import('./scripts/prepare-reviewed-seed.mjs');const t={name:'acts_options',columns:['kind'],rows:[['fixture']]};console.log(JSON.stringify([[{...t,rows:[['a','b']]}],[t,t]].map(tables=>{try{f(tables);return false}catch{return true}})));`)).toEqual([true, true]);
  });
  it("keeps only the blank environment template and blocks generated session files", () => {
    expect(run(`const {transferablePath:f}=await import('./scripts/project-transfer.mjs'); console.log(JSON.stringify(['.env.example','.env.production','session-secrets.json','nested/session-secrets.json'].map(f)));`)).toEqual([true, false, false, false]);
  });
  it("refuses a filled environment template even when no configured secrets are available", () => {
    expect(run(`const {assertBlankTemplate:f}=await import('./scripts/project-transfer.mjs');console.log(JSON.stringify(['# names only\\nQUOTE_SESSION_SECRET=\\nPUBLIC_APP_URL=','QUOTE_SESSION_SECRET=private-value'].map(content=>{try{f(content);return true}catch{return false}})));`)).toEqual([true, false]);
  });
  it("collects both pointer formats and literal media references without test fixtures", () => {
    expect(run(`const {mediaPaths:f}=await import('./scripts/project-transfer.mjs');console.log(JSON.stringify(f([{path:'src/assets/logo.asset.json',content:JSON.stringify({url:'/media/imported/a/logo.png'})},{path:'src/assets/logo.local.json',content:JSON.stringify({url:'/media/imported/a/logo.png'})},{path:'src/styles.css',content:'url("/media/font.woff2")'},{path:'src/test/demo.test.ts',content:'"/media/fake.png"'}])));`)).toEqual(['/media/font.woff2', '/media/imported/a/logo.png']);
  });
  it("accepts only local origins for media collection", () => {
    expect(run(`const {localAssetOrigin:f}=await import('./scripts/project-transfer.mjs');console.log(JSON.stringify(['http://localhost:8080','https://old-project.example','https://localhost@evil.example','file:///tmp'].map(url=>{try{return f(url)}catch{return false}})));`)).toEqual(['http://localhost:8080', false, false, false]);
  });
  it("does not require retired media mentioned only in source comments", () => {
    expect(run(`const {mediaPaths:f}=await import('./scripts/project-transfer.mjs');console.log(JSON.stringify(f([{path:'src/lib/demo.ts',content:'// old /media/retired.png\\nconst image="/media/current.png"; /* /media/old.jpg */'}])));`)).toEqual(['/media/current.png']);
  });
  it("generates unique one-time session secrets without default values", () => {
    expect(run(`const {generateSessionSecrets:f}=await import('./scripts/generate-session-secrets.mjs');const a=f(),b=f();console.log(JSON.stringify([Object.keys(a),Object.values(a).every(v=>/^[a-f0-9]{96}$/.test(v)),Object.keys(a).every(k=>a[k]!==b[k]),new Set(Object.values(a)).size]));`)).toEqual([['QUOTE_SESSION_SECRET', 'NOC_EDIT_SESSION_SECRET', 'ACTES_CLOUD_SESSION_SECRET'], true, true, 3]);
  });
  it("verifies archive content and rejects changed or extra files", () => {
    expect(run(`const JSZip=(await import('jszip')).default;const {createHash}=await import('node:crypto');const {verifyTransfer:f}=await import('./scripts/verify-transfer.mjs');const z=new JSZip();const content='-- reference';const path='db/schema-reference.sql';const manifest={version:2,file_count:1,files:[{path,bytes:Buffer.byteLength(content),sha256:createHash('sha256').update(content).digest('hex')}],media_bytes_included:true,bundled_media:[],migrations_in_order:[],schema_reference:path};z.file(path,content);z.file('TRANSFER-MANIFEST.json',JSON.stringify(manifest));const ok=await f(await z.generateAsync({type:'nodebuffer'}));z.file(path,'tampered');let changed=false;try{await f(await z.generateAsync({type:'nodebuffer'}))}catch{changed=true};z.file(path,content);z.file('.env','private');let extra=false;try{await f(await z.generateAsync({type:'nodebuffer'}))}catch{extra=true};console.log(JSON.stringify([ok,changed,extra]));`)).toEqual([{ files: 1, media: 0, migrations: 0 }, true, true]);
  });
});
