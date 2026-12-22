import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const workflow = JSON.parse(readFileSync('n8n/actes-whatsapp-bot-v35--0XTNcO8mFT8cXsEB.json', 'utf8'));
const node = (name: string) => {
  const found = workflow.nodes.find((n: {name:string}) => n.name === name);
  if (!found) throw new Error('Missing '+name);
  return found;
};
const AsyncFunction = Object.getPrototypeOf(async function() {}).constructor;
function parser() {
  const store: Record<string, unknown> = {actes_btn_locks:{'same-menu':Date.now()},actes_paused_cache:{'967700000000':{t:Date.now(),p:false}}};
  const calls: unknown[] = [];
  const run = new AsyncFunction('$input','$getWorkflowStaticData','$env',node('Parse Message').parameters.jsCode);
  const parse = (choice: string, id: string, context = 'same-menu') => run.call({helpers:{httpRequest:async (request:unknown) => {calls.push(request);return {allowed:true};}}},
    {first:()=>({json:{messages:[{id,from:'967700000000',type:'interactive',context:{id:context},interactive:{list_reply:{id:choice}}}],metadata:{phone_number_id:'1481161951736029'}}})},()=>store,{ACTES_BOT_INGEST_SECRET:'test-only'});
  return {parse,calls};
}
describe('reusable WhatsApp document menu',()=>{
  it('accepts each document from the same already-locked menu',async()=>{
    const {parse}=parser();
    for (const kind of ['quote','catalogs','sld','pvsyst','feas']) {
      const out=await parse('cq:result:'+kind,'test-'+kind);
      expect(out).toHaveLength(1);
      expect(out[0].json.text).toBe('cq:result:'+kind);
    }
  });
  it('still rejects duplicate delivery of the same inbound message',async()=>{
    const {parse}=parser();
    expect(await parse('cq:result:catalogs','same-inbound')).toHaveLength(1);
    expect(await parse('cq:result:catalogs','same-inbound')).toEqual([]);
  });
  it('accepts repeated extras toggles from the same menu but still deduplicates webhooks',async()=>{
    const {parse}=parser();
    for (const [i,choice] of ['lp','grid','lp','mount'].entries()) {
      expect(await parse('cq:extras:'+choice,'extra-'+i)).toHaveLength(1);
    }
    expect(await parse('cq:extras:mount','extra-3')).toEqual([]);
    expect(await parse('cq:extras:continue','continue')).toEqual([]);
  });
  it('retains single-choice locks for sizing and purchase choices',async()=>{
    const {parse}=parser();
    expect(await parse('cq:night:50','night')).toEqual([]);
    expect(await parse('cq:result:buy','buy')).toEqual([]);
    expect(await parse('cq:result:reset','reset')).toEqual([]);
  });
  it('reopens all five files only after a successful PDF send',()=>{
    expect(workflow.connections['Document Accepted'].main[0].map((e:{node:string})=>e.node)).toContain('Document Purchase');
    expect(workflow.connections['Document Purchase'].main[0].map((e:{node:string})=>e.node)).toEqual(['Document Options']);
    expect(workflow.connections['Document Send Accepted?'].main[0].map((e:{node:string})=>e.node)).toEqual(['Document Accepted']);
    const expression=node('Document Options').parameters.jsonBody.slice(3,-2);
    const payload=JSON.parse(new Function('$','return '+expression)(()=>({first:()=>({json:{phone:'967700000000'}})})));
    expect(payload.to).toBe('967700000000');
    expect(payload.messaging_account_id).toBe('1172474508677497');
    expect(payload.interactive.action.sections[0].rows.map((r:{id:string})=>r.id)).toEqual(['cq:result:quote','cq:result:catalogs','cq:result:pvsyst','cq:result:sld','cq:result:feas']);
    const purchase=JSON.parse(new Function('$','return '+node('Document Purchase').parameters.jsonBody.slice(3,-2))(()=>({first:()=>({json:{phone:'967700000000'}})})));
    expect(purchase.interactive.action.buttons[0].reply).toEqual({id:'cq:result:buy',title:'متابعة الشراء'});
  });
});