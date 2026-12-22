import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
import welcome from "@/assets/actes-welcome.jpg.local.json";
const w=JSON.parse(readFileSync('n8n/actes-whatsapp-bot-v35--0XTNcO8mFT8cXsEB.json','utf8')) as {nodes:{name:string;type:string;parameters:Record<string,unknown>}[];connections:Record<string,{main:{node:string}[][]}>};
const node=(name:string)=>{const found=w.nodes.find(n=>n.name===name);if(!found)throw new Error('Missing '+name);return found;};
describe('portable customer document workflow',()=>{
 it('uses the supplied image for the welcome and other message headers',()=>{
  const source=String(node('State Machine').parameters['jsCode']);
  expect(source).toContain('var WELCOME_IMAGE_URL = (String($env.ACTES_APP_URL || "").replace(/\\/+$/, "") + "'+welcome.url+'");');
  expect(source).toContain("if (st === 'welcome_services' || st === 'start') return WELCOME_IMAGE_URL");
  expect(source).toContain('var OTHER_MESSAGES_IMAGE_URL = (String($env.ACTES_APP_URL || "").replace(/\\/+$/, "") + "'+welcome.url+'");');
  expect(source).toContain('pre_payload: __cqUi.pre');
 });
 it('waits for the server deadline before asking for the signed PDF',()=>{
  const wait=node('Document Five Minute Wait');expect(wait.type).toBe('n8n-nodes-base.wait');
  expect(wait.parameters['amount']).toContain('sendAfter');expect(wait.parameters['unit']).toBe('seconds');
  expect(w.connections['Document Five Minute Wait']?.main[0]?.map(e=>e.node)).toEqual(['Document Ready']);
 });
 it('bypasses the wait only when the server explicitly requests immediate delivery',()=>{
  expect(node('Document Immediate?').parameters['conditions']).toBeDefined();
  expect(JSON.stringify(node('Document Immediate?').parameters)).toContain('waitSeconds === 0');
  expect(w.connections['Document Immediate?']?.main.map(o=>o.map(e=>e.node))).toEqual([['Document Ready'],['Document Five Minute Wait']]);
  expect(w.connections['Document Prepared?']?.main[0]?.map(e=>e.node)).toEqual(['Document Immediate?']);
  expect(w.connections['Document Uploaded?']?.main[0]?.map(e=>e.node)).toEqual(['Document Immediate?']);
 });
 it('sends the requested PDF as a WhatsApp document, not a link-only reply',()=>{
  expect(node('Document Send PDF').parameters['jsonBody']).toContain("type:'document'");
  expect(node('Document Send PDF').parameters['jsonBody']).toContain("$('Document Ready').first().json.document");
 });
 it('has no embedded bot credential or pinned customer payload',()=>{
  const text=JSON.stringify(w);expect(text).not.toMatch(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/);
  for(const name of ['Document Receive','Document Prepare','Document Upload','Document Ready','Document Accepted','Document Failed'])expect(node(name).parameters['genericAuthType']).toBe('httpHeaderAuth');
 });
 it('retains original support and purchase branches and resolves every connection',()=>{
  const names=new Set(w.nodes.map(n=>n.name));expect(names.has('Build CRM Log')).toBe(true);expect(names.has('Has Followup?')).toBe(true);
  for(const [from,c] of Object.entries(w.connections)){expect(names.has(from)).toBe(true);for(const output of c.main)for(const edge of output)expect(names.has(edge.node)).toBe(true);}
 });
});
