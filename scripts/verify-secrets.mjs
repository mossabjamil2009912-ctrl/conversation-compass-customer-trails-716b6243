// Offline only. Never expose this check through a public app endpoint.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
export function checkSecrets(requirements, env) {
  const groups = {
    'أساس التطبيق': [...requirements.generate_internal_secrets, 'DASHBOARD_PASSWORD', 'NOC_EDIT_PASSWORD'],
    'البوت والرسائل': ['BOT_INGEST_SECRET', 'N8N_API_KEY', 'LOVABLE_API_KEY', 'QUICKCONNECT_API_KEY'],
    'سوليس': ['SOLIS_KEY_ID', 'SOLIS_KEY_SECRET'],
    'دايا — الحساب الأول': ['DEYE_EMAIL', 'DEYE_PASSWORD', 'DEYE_APP_ID', 'DEYE_APP_SECRET'],
    'دايا — الحساب الثاني': ['DEYE_EMAIL_2', 'DEYE_PASSWORD_2', 'DEYE_APP_ID_2', 'DEYE_APP_SECRET_2'],
    'هواوي': ['HUAWEI_USERNAME', 'HUAWEI_PASSWORD'],
    'المساعد — مفتاح Google الخاص': ['GOOGLE_API_KEY'],
    'نسخة GitHub — وجهة خاصة يحددها المالك': ['GITHUB_BACKUP_REPO', 'GITHUB_API_KEY'],
    'اختياري': requirements.optional_secrets,
  };
  return Object.entries(groups).map(([group, names]) => ({ group, fields: names.map(name => {
    const inherited = name === 'DEYE_APP_ID_2' ? 'DEYE_APP_ID' : name === 'DEYE_APP_SECRET_2' ? 'DEYE_APP_SECRET' : null;
    const present = typeof env[name] === 'string' && env[name].trim().length > 0;
    const fallback = !present && inherited && typeof env[inherited] === 'string' && env[inherited].trim().length > 0;
    return { name, status: present ? 'موجود' : fallback ? 'يستخدم الحساب الأول' : 'غير متاح في بيئة الفحص' };
  }) }));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const requirements = JSON.parse(readFileSync(new URL('../docs/SETUP-REQUIREMENTS.json', import.meta.url), 'utf8'));
  console.log('فحص وجود الخانات فقط؛ لا يتحقق من صلاحية الاتصال ولا يقرأ مخزن أسرار Lovable Cloud.');
  for (const { group, fields } of checkSecrets(requirements, process.env)) {
    console.log(`\n${group}`);
    for (const { name, status } of fields) console.log(`${name}: ${status}`);
  }
}
