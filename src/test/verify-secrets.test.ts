import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
function check(env: Record<string, string>) {
  const result = spawnSync('bun', ['scripts/verify-secrets.mjs'], { env: { PATH: process.env['PATH'] ?? '', ...env }, encoding: 'utf8' });
  expect(result.status).toBe(0);
  return result.stdout;
}
describe('فحص خانات الربط', () => {
  it('لا يعرض قيمة السر', () => {
    const report = check({ BOT_INGEST_SECRET: 'private-test-value' });
    expect(report).toContain('BOT_INGEST_SECRET: موجود');
    expect(report).not.toContain('private-test-value');
  });
  it('يميز القيمة الفارغة عن المفتاح الموجود', () => {
    expect(check({ SOLIS_KEY_ID: '  ' })).toContain('SOLIS_KEY_ID: غير متاح في بيئة الفحص');
  });
  it('يسمح بمشاركة تطبيق دايا مع الحساب الثاني', () => {
    const report = check({ DEYE_APP_ID: 'id', DEYE_APP_SECRET: 'secret' });
    expect(report).toContain('DEYE_APP_ID_2: يستخدم الحساب الأول');
    expect(report).toContain('DEYE_APP_SECRET_2: يستخدم الحساب الأول');
  });
  it('يفضل تطبيق دايا الثاني عندما يحدد', () => {
    expect(check({ DEYE_APP_ID: 'id', DEYE_APP_ID_2: 'second' })).toContain('DEYE_APP_ID_2: موجود');
  });
});
