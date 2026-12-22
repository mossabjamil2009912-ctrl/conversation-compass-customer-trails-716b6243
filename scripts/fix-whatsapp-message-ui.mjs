import { readFileSync } from 'node:fs';
import { outboundAppOrigin } from '../src/lib/server-url-rules.ts';
// Only transport presentation changes here; the shared engine still owns all choices and quantities.
export function customerMessageUi(result, payload, imageUrl, phone) {
  const step = result.step;
  if (step.id === 'extras' && step.multi && !step.fields?.length) {
    const names = {lp:'مانعات الصواعق',grid:'لوحة توزيع',mount:'قواعد الألواح'};
    const ids = ['lp','grid','mount'].filter(id => step.options.some(o => o.id === id));
    const rows = ids.map(id => ({id:'cq:extras:bundle:'+id,title:names[id],description:'صنف اختياري — يضاف حسب رغبتك'}));
    for (let i=0;i<ids.length;i++) for (let j=i+1;j<ids.length;j++) {
      const a=ids[i],b=ids[j];
      rows.push({id:'cq:extras:bundle:'+a+'+'+b,title:[a==='lp'?'صواعق':names[a],b==='mount'?'قواعد ألواح':names[b]].join(' + '),description:'صنفان اختياريان — يضافان معاً'});
    }
    if(ids.length===3) rows.push({id:'cq:extras:bundle:lp+grid+mount',title:'جميع البنود',description:'الصواعق ولوحة التوزيع وقواعد الألواح — أصناف اختيارية'});
    rows.push({id:'cq:extras:none',title:'متابعة بدون إضافات',description:'تجاوز جميع الأصناف الاختيارية'},{id:'back_step',title:'→ رجوع'});
    if (rows.length > 10) throw new Error('Too many extras');
    payload = {messaging_product:'whatsapp',recipient_type:'individual',to:phone,type:'interactive',interactive:{type:'list',body:{text:[result.error,step.title,'هذه أصناف اختيارية. اختر الصنف أو المجموعة المطلوبة بنقرة واحدة، أو تابع بدون إضافات.'].filter(Boolean).join('\n\n').slice(0,1024)},action:{button:'اختر البنود',sections:[{title:'أصناف اختيارية',rows}]}}};
  }
  const clean = text => String(text || '').replace('اكتب القيمة ثم أرسلها.', 'أدخل القيمة المطلوبة.').replace(/00 — → رجوع|أرسل 00 للعودة خطوة/g,'للعودة للخطوة السابقة أرسل: رجوع').replace('سنرسل ملف PDF على واتساب فور تجهيزه.','سيصلك الملف هنا على واتساب خلال لحظات.').replace('سنرسل ملف PDF على واتساب بعد خمس دقائق.','سيصلك الملف هنا على واتساب خلال دقائق.');
  if(payload.text?.body) payload.text.body=clean(payload.text.body);
  if(payload.interactive?.body?.text) payload.interactive.body.text=clean(payload.interactive.body.text);
  if(payload.image?.caption) payload.image.caption=clean(payload.image.caption);
  if (payload.type === 'interactive' && payload.interactive?.type === 'button') payload.interactive.header = {type:'image',image:{link:imageUrl}};
  if (payload.type === 'text' && payload.text?.body?.length <= 1024) payload = {messaging_product:'whatsapp',recipient_type:'individual',to:phone,type:'image',image:{link:imageUrl,caption:payload.text.body}};
  const pre = payload.type === 'interactive' && payload.interactive?.type === 'list' ? {messaging_product:'whatsapp',recipient_type:'individual',to:phone,type:'image',image:{link:imageUrl}} : null;
  return {payload,pre};
}
export function fixWhatsappMessageUi(w, appUrl = process.env.PUBLIC_APP_URL) {
  if (!appUrl) throw new Error('حدد PUBLIC_APP_URL للمشروع الوجهة قبل تجهيز سير البوت');
  const image = new URL(JSON.parse(readFileSync('src/assets/actes-welcome.jpg.local.json','utf8')).url, outboundAppOrigin(appUrl)).href;
  const state = w.nodes.find(n => n.name === 'State Machine');
  const parse = w.nodes.find(n => n.name === 'Parse Message');
  if (!state || !parse) throw new Error('Missing bot nodes');
  let code = state.parameters.jsCode;
  const mark = '// ACTES_CUSTOMER_MESSAGE_UI';
  if (code.includes(mark)) {
    code = code.replace(/function customerMessageUi[\s\S]*?\n}\n/, customerMessageUi.toString()+'\n');
  }
  if (!code.includes(mark)) {
    code = mark+'\n'+customerMessageUi.toString()+'\n'+code;
    const old = 'var __cqPayload = __cqResult.wa_payload;';
    if (!code.includes(old)) throw new Error('Missing shared payload');
    code = code.replace(old, `var __cqUi = customerMessageUi(__cqResult, __cqResult.wa_payload, ${JSON.stringify(image)}, phone);\n  var __cqPayload = __cqUi.payload;`);
    // This early-return branch bypasses the legacy identity handler.
    const a = code.indexOf('// ACTES_SHARED_CUSTOMER_FLOW:');
    const b = code.indexOf('// END ACTES_SHARED_CUSTOMER_FLOW',a);
    let shared = code.slice(a,b);
    shared = shared.replace('has_pre_text: false,\n        has_extra: false,','pre_payload: __cqUi.pre,\n        has_pre_text: !!__cqUi.pre,\n        has_extra: false,');
    code = code.slice(0,a)+shared+code.slice(b);
  }
  code = code.replace(/var WELCOME_IMAGE_URL = [^;]+;/,`var WELCOME_IMAGE_URL = ${JSON.stringify(image)};`)
    .replace('var OTHER_MESSAGES_IMAGE_URL = ACTES_HDR;',`var OTHER_MESSAGES_IMAGE_URL = ${JSON.stringify(image)};`)
    .replace(/var (MENU_IMAGE_URL|PVSTUDY_IMAGE_URL|SLD_IMAGE_URL|QUOTE_NEXT_IMAGE_URL) = ACTES_HDR;/g,'var $1 = OTHER_MESSAGES_IMAGE_URL;');
  if (!code.includes('// ACTES_FINAL_CUSTOMER_IDENTITY')) {
    const a = code.indexOf('// ACTES_SHARED_CUSTOMER_FLOW:');
    const b = code.indexOf('// END ACTES_SHARED_CUSTOMER_FLOW', a);
    let shared = code.slice(a, b);
    const old = '  return [\n    {\n      json: Object.assign({}, session, {';
    if (!shared.includes(old)) throw new Error('Missing shared result return');
    shared = shared.replace(old, `  // ACTES_FINAL_CUSTOMER_IDENTITY\n  __cqUi = customerMessageUi(__cqResult, __cqPayload, ${JSON.stringify(image)}, phone);\n  __cqPayload = __cqUi.payload;\n`+old);
    code = code.slice(0,a)+shared+code.slice(b);
  }
  state.parameters.jsCode = code;
  const old = "const reusable_document_choice = /^cq:result:(quote|catalogs|pvsyst|sld|feas)$/.test(text);";
  if (!parse.parameters.jsCode.includes('ACTES_REUSABLE_EXTRAS_MENU')) {
    if (!parse.parameters.jsCode.includes(old)) throw new Error('Missing reusable lock');
    parse.parameters.jsCode = parse.parameters.jsCode.replace(old,old+"\n// ACTES_REUSABLE_EXTRAS_MENU\nconst reusable_extras_choice = /^cq:extras:(lp|grid|mount)$/.test(text) || /^ext_(gnd|lp|mount)$/.test(text);")
      .replace('if (btn_context_id && !reusable_document_choice)', 'if (btn_context_id && !reusable_document_choice && !reusable_extras_choice)');
  }
  return w;
}
