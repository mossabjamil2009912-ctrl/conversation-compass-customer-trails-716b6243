import { describe,it,expect,vi } from "vitest";
import { documentDue,documentGate,documentSnapshotSchema,documentConfirmation } from "@/lib/customer-documents";
import { selectProductDocuments,type ProductDocument } from "@/lib/product-documents";
import { documentBotAction } from "@/lib/customer-documents.server";
import { renderCustomerDocument } from "@/lib/customer-document-render";
import { Route } from "@/routes/api/public/bot-document";
const line=(key:string,name:string,specs:string[]=[])=>({key,name,specs,qty:1,price:100,unit:"حبة"});
const doc=(id:string,title:string,keywords=""):ProductDocument=>({id,title,keywords,doc_type:"datasheet",media_type:"pdf",file_url:`https://catalog-project-compass.lovable.app/${id}.pdf`});
function database(initial:Record<string,unknown>={}) {
 const row:Record<string,unknown>={code:"DOC-0123456789ABCDEF0123",kind:"sld",storage_path:"doc/file.pdf",ready:true,recipient:null,inbound_id:null,send_after:null,status:"prepared",...initial};
 const sign=vi.fn(async()=>({data:{signedUrl:"https://example.test/private"},error:null}));
 const db={from:()=>{let patch:Record<string,unknown>|null=null;const filters:((r:Record<string,unknown>)=>boolean)[]=[];const q={select:()=>q,eq:(k:string,v:unknown)=>{filters.push(r=>r[k]===v);return q;},in:(k:string,v:unknown[])=>{filters.push(r=>v.includes(r[k]));return q;},update:(p:Record<string,unknown>)=>{patch=p;return q;},single:async()=>({data:row,error:null}),then:(resolve:(x:unknown)=>void)=>{const ok=filters.every(f=>f(row));if(ok&&patch)Object.assign(row,patch);return Promise.resolve(resolve({data:ok?[row]:[],error:null}));}};return q;},storage:{from:()=>({createSignedUrl:sign})}};
 return {row,sign,db:db as unknown as Parameters<typeof documentBotAction>[0]};
}
const input={code:"DOC-0123456789ABCDEF0123",phone:"785111222",inboundId:"inbound-1"};
describe("customer/bot document delivery",()=>{
 for (const kind of ["quote","catalogs"] as const) it(`sends ${kind} without a five minute delay`,async()=>{
  const {db,row,sign}=database({kind});
  expect(await documentBotAction(db,{...input,action:"receive"},1000)).toMatchObject({kind:"queued",waitSeconds:0});
  expect(row['send_after']).toBe("1970-01-01T00:00:01.000Z");
  expect((await documentBotAction(db,{...input,action:"ready"},1000)).kind).toBe("document");
  expect(sign).toHaveBeenCalledTimes(1);
 });
 for (const kind of ["sld","pvsyst","feas"] as const) it(`keeps ${kind} at five full minutes`,()=>expect(documentDue(1000,kind)).toBe("1970-01-01T00:05:01.000Z"));
 it("requires caller authentication on the bot endpoint",async()=>{
  const handlers=Route.options.server?.handlers;if(!handlers||typeof handlers==="function"||typeof handlers.POST!=="function")throw new Error("POST missing");
  const r=await handlers.POST({request:new Request("http://localhost/api/public/bot-document",{method:"POST",body:"{}"})} as Parameters<typeof handlers.POST>[0]);expect(r instanceof Response&&r.status).toBe(401);
 });
 it("binds the first sender and waits five full minutes",async()=>{
  const {db,row}=database();const r=await documentBotAction(db,{...input,action:"receive"},0);
  expect(row['recipient']).toBe("+967785111222");expect(row['send_after']).toBe(documentDue(0));expect(r).toMatchObject({kind:"queued",waitSeconds:300,text:documentConfirmation("sld")});
 });
 it("does not reset a deadline or enqueue a duplicate when pressed twice",async()=>{
  const {db,row}=database();await documentBotAction(db,{...input,action:"receive"},0);expect((await documentBotAction(db,{...input,action:"receive",inboundId:"inbound-2"},60000)).kind).toBe("already");expect(row['send_after']).toBe("1970-01-01T00:05:00.000Z");
 });
 it("never discloses the file to another recipient",async()=>{
  const {db,sign}=database({recipient:"+967785111222"});await expect(documentBotAction(db,{...input,phone:"785333444",action:"receive"},0)).rejects.toThrow("مستلم آخر");expect(sign).not.toHaveBeenCalled();
 });
 it("allows no file before 300 seconds and no second send after claiming",async()=>{
  const {db,row,sign}=database({recipient:"+967785111222",inbound_id:input.inboundId,status:"queued",send_after:documentDue(0)});
  expect((await documentBotAction(db,{...input,action:"ready"},299999)).kind).toBe("waiting");expect(sign).not.toHaveBeenCalled();
  expect((await documentBotAction(db,{...input,action:"ready"},300000)).kind).toBe("document");expect(row['status']).toBe("sending");
  expect((await documentBotAction(db,{...input,action:"ready"},400000)).kind).toBe("already");expect(sign).toHaveBeenCalledTimes(1);
  await documentBotAction(db,{...input,action:"accepted",providerId:"wamid-test"},400000);expect(row['status']).toBe("accepted");
 });
 it("keeps an ambiguous send claimed instead of automatically sending again",async()=>{
  const {db,row,sign}=database({recipient:"+967785111222",inbound_id:input.inboundId,status:"sending",send_after:documentDue(0)});
  await documentBotAction(db,{...input,action:"failed",error:"Provider timeout"},400000);
  expect(row['status']).toBe("sending");
  expect((await documentBotAction(db,{...input,action:"ready"},500000)).kind).toBe("already");expect(sign).not.toHaveBeenCalled();
 });
 it("does not send an unready PDF even after the deadline",()=>expect(documentGate({status:"queued",ready:false,send_after:documentDue(0)},400000)).toBe("waiting"));
 it("returns only the requested SLD PDF, not a merged study bundle",async()=>{
  const snapshot=documentSnapshotSchema.parse({lines:[line("PV_SUNTECH_720","ألواح سنتك 720 وات"),line("INV_DEYE_20K_3P","إنفرتر دايا 20 كيلو 3 فاز")],name:"عميل اختبار",daily:100});
  const result=await renderCustomerDocument("sld",snapshot,"https://example.test");const {PDFDocument}=await import("pdf-lib");
  expect(result.bytes).toBeInstanceOf(Uint8Array);expect((await PDFDocument.load(result.bytes!)).getPageCount()).toBe(1);
 });
 it("renders customer quotes without internal server URLs for artwork or fonts",async()=>{
  const snapshot=documentSnapshotSchema.parse({lines:[line("PV_SUNTECH_720","ألواح سنتك 720 وات")],name:"عميل اختبار",daily:100});
  const result=await renderCustomerDocument("quote",snapshot,"http://localhost:8080");
  expect(result.html).not.toContain("http://localhost:8080");
  expect(result.html).toContain('src="data:image/jpeg;base64,');
  expect(result.html).toContain("src:url('/media/imported/1ea92fa8-77c1-4fbb-a6a3-1ef48aa983ab/cairo-ar.woff2')");
 });
});
describe("product catalogs of the exact quote",()=>{
 const lines=[line("PV_SUNTECH_720","ألواح سنتك 720 وات"),line("INV_DEYE_20K_3P","إنفرتر دايا 20 كيلو 3 فاز"),line("BAT_FIDUS_16K","بطارية بايلونتك 16 كيلو")];
 const docs=[doc("battery","Pylontech Fidus 16kWh"),doc("inverter","Deye 14-20K","Three Phase LP3"),doc("panel","Suntech 700-720W")];
 it("orders panel then inverter then battery independent of source order",()=>expect(selectProductDocuments(lines,docs).map(d=>d.id)).toEqual(["panel","inverter","battery"]));
 it("does not mistake an AC protection board for a solar panel",()=>expect(selectProductDocuments([...lines,line("ac_05","لوحة حماية تيار متردد 50kw")],docs).map(d=>d.id)).toEqual(["panel","inverter","battery"]));
 it("adds no battery catalog to a quote without batteries",()=>expect(selectProductDocuments(lines.slice(0,2),docs).map(d=>d.id)).toEqual(["panel","inverter"]));
 it("deduplicates a shared catalog for multiple matching products",()=>expect(selectProductDocuments([lines[0]!,line("PV_SUNTECH_715","ألواح سنتك 715 وات")],docs)).toHaveLength(1));
 it("rejects missing products instead of returning a partial file",()=>expect(()=>selectProductDocuments(lines,docs.slice(1))).toThrow("لا يتوفر كتالوج مطابق"));
 it("rejects the wrong inverter phase",()=>expect(()=>selectProductDocuments([lines[1]!],[doc("single","Deye 14-20K","Single Phase LP1")])).toThrow("لا يتوفر كتالوج مطابق"));
 it("does not use an adjacent capacity as a fallback",()=>expect(()=>selectProductDocuments([line("PV_SUNTECH_750","ألواح سنتك 750 وات")],docs)).toThrow("لا يتوفر كتالوج مطابق"));
 it("matches the documented 50K BM4 variant when the library lists its verified family",()=>expect(selectProductDocuments([line("INV_DEYE_50K_3P_HV","إنفرتر دايا 50 كيلو",["الموديل: SUN-50K-SG01HP3-EU-BM4"])],[doc("deye50","Deye 30-50K","SUN-50K-SG01HP3 Three Phase High Voltage")])[0]?.id).toBe("deye50"));
 it("uses the full battery model rather than the shared HeroEE brand",()=>expect(selectProductDocuments([line("BAT_HITHIUM_16K_HV","بطارية هيثيوم 16 كيلو",["الموديل: HeroEE LEGEND 112S — وحدة 112S51314"])],[doc("wrong","HiTHIUM MaxPower 16","HeroEE MaxPower 16 LV Battery"),doc("legend","HiTHIUM LEGEND 112S","HeroEE LEGEND 112S high voltage")])[0]?.id).toBe("legend"));
 it("requires the explicitly quoted model",()=>expect(()=>selectProductDocuments([line("INV_DEYE_20K_3P","إنفرتر دايا 20 كيلو",["الموديل: SUN-20K-SG05LP3"])],[doc("wrong","Deye 20kW","SUN-20K-SG01HP3")])).toThrow("لا يتوفر كتالوج مطابق"));
 it("accepts model suffix and spacing variations within the same electrical family",()=>expect(selectProductDocuments([line("INV_DEYE_80K_3P_HV","إنفرتر دايا 80 كيلو",["الموديل: SUN-80K-SG02HP3-EU-EM6"])],[doc("80","Deye 60–80K","SUN 80K SG02HP3 Three Phase High Voltage")])[0]?.id).toBe("80"));
 it("accepts a Solis family whose listed model omits the regional suffix",()=>expect(selectProductDocuments([line("INV_SOLIS_125K_3P_HV","إنفرتر سوليس 125 كيلو",["الموديل: S6-EH3P125K10-NV-YD-H"])],[doc("125","Solis 75-125K","S6-EH3P125K Three Phase")])[0]?.id).toBe("125"));
 it("ignores descriptive wording around the Li Power model",()=>expect(selectProductDocuments([line("INV_LIPOWER_1_6K","إنفرتر ليو باور 1.6 كيلو",["الموديل: Li Power Single Phase Hybrid Inverter 2012EMH"])],[doc("li","Li Power 1.6kW","2012EMH Single Phase")])[0]?.id).toBe("li"));
 it("matches Fidus model punctuation and variant suffixes",()=>expect(selectProductDocuments([line("BAT_FIDUS_16K","بطارية بايلونتك 16 كيلو",["الموديل: FB-L-16-Pro (Fidus Battery Plus)"])],[doc("fidus","Pylontech Fidus Plus 16kWh","FB L 16")])[0]?.id).toBe("fidus"));
});
