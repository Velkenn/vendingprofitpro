import {describe,it,expect,vi} from "vitest";
import {checkReceipt,choosePackSize,unitsOf,lineUnitCost,matchNames,packSizeFromName,costSummary,lineKindOf} from "@/lib/receipt-math";
import {parseSamsReceipt,parseWalmartStoreReceipt} from "../../supabase/functions/parse-receipt/regex";
import {complete,samsText,walmartText} from "./fixtures/receipt-cases";
vi.mock("@/integrations/supabase/client",()=>({supabase:{}}));
import {allRows} from "@/lib/receipt-costs";

describe("reconciliation, never based only on the model's count",()=>{
 it("accepts matching dollars and quantities",()=>expect(checkReceipt(complete).ok).toBe(true));
 it("rejects missing subtotal even if all found items counted",()=>expect(checkReceipt({...complete,subtotal:null}).reasons).toContain("no_subtotal"));
 it("rejects missing total",()=>expect(checkReceipt({...complete,total:null}).ok).toBe(false));
 it("rejects item gap even when count matches",()=>expect(checkReceipt({...complete,lines:[{kind:"product",line_total:15,qty:3}]}).itemsGap).toBe(-15));
 it("rejects total gap, never fabricates savings",()=>{const r=checkReceipt({...complete,total:28});expect(r.ok).toBe(false);expect(r.savingsSpread).toBe(0);expect(r.reasons).toContain("total_mismatch")});
 it("uses printed receipt savings once",()=>{const r=checkReceipt({...complete,discountTotal:5,total:28});expect(r.ok).toBe(true);expect(r.savingsSpread).toBe(5)});
 it("discount lines net to subtotal",()=>expect(checkReceipt({...complete,lines:[...complete.lines,{kind:"discount",qty:1,line_total:-5}],subtotal:25,total:28}).ok).toBe(true));
 it("includes deposits for reconciliation, not product counts",()=>expect(checkReceipt({...complete,lines:[...complete.lines,{kind:"deposit",line_total:2,qty:1}],subtotal:32,total:35}).ok).toBe(true));
 it("accepts fee after subtotal",()=>expect(checkReceipt({...complete,lines:[...complete.lines,{kind:"fee",line_total:2,qty:1}],total:35}).ok).toBe(true));
 it("accepts fee in subtotal",()=>expect(checkReceipt({...complete,lines:[...complete.lines,{kind:"fee",line_total:2,qty:1}],subtotal:32,total:35}).ok).toBe(true));
 it("flags too few quantities",()=>expect(checkReceipt({...complete,headerCount:4}).reasons).toContain("items_missing_by_count"));
 it.each(["cutOff","duplicate"] as const)("flags %s",(key)=>expect(checkReceipt({...complete,[key]:true}).ok).toBe(false));
 it("flags missing date",()=>expect(checkReceipt({...complete,dateFound:false}).ok).toBe(false));
 it("flags no-AI backup extraction",()=>expect(checkReceipt({...complete,readMethod:"fallback"}).ok).toBe(false));
 it("flags refunds, whose quantity treatment needs checking",()=>expect(checkReceipt({...complete,lines:[...complete.lines,{kind:"refund",line_total:-5,qty:1}]}).reasons).toContain("has_refund"));
});
describe("sellable units and trust",()=>{
 it("two 24-packs are 48 sellable singles",()=>{expect(unitsOf(2,24)).toBe(48);expect(lineUnitCost(24,2,24)).toBe(.5)});
 it("unknown pack is unknown cost, not a single",()=>{expect(unitsOf(2,null)).toBeNull();expect(lineUnitCost(24,2,null)).toBeNull()});
 it("explicit alias wins over guessed and remembered size",()=>expect(choosePackSize({alias:30,fromReceipt:24,remembered:12})).toMatchObject({packSize:30,source:"alias",conflict:false}));
 it("different receipt pack stays but needs review",()=>expect(choosePackSize({alias:null,fromReceipt:24,remembered:12})).toMatchObject({packSize:24,conflict:true,needsReview:true}));
 it("memory fills only absent pack",()=>expect(choosePackSize({alias:null,fromReceipt:null,remembered:12})).toMatchObject({packSize:12,source:"memory"}));
 it.each(["16oz","11 fl. oz.","2 lb","500ml"])("doesn't divide by weight %s",n=>expect(packSizeFromName(n)).toBeNull());
 it.each([["24 pk.",24],["48 ct.",48],["Pack of 3",3],["12 Cans",12]])("reads actual count %s",(name,n)=>expect(packSizeFromName(name as string)).toBe(n));
 it("unknown classification preserves negative discount",()=>expect(lineKindOf(undefined,-2)).toBe("discount"));
});
describe("conservative matching",()=>{
 it("matches exact name ignoring punctuation",()=>expect(matchNames("M&M's Peanut","M M s Peanut")).toBe("exact"));
 it("doesn't match short name into a variant",()=>expect(matchNames("Monster Energy","Monster Energy Zero Ultra")).toBe("none"));
 it("near name requires review rather than exact match",()=>expect(matchNames("Great Value Lemon Soda Pack","Great Value Lemon Soda")).toBe("close"));
});
describe("weighted average and last cost",()=>{
 it("weights by actual singles, not mean of purchase costs",()=>{const r=costSummary([{cost_total:20,units:10,receipt_date:"2027-01-01",created_at:"a"},{cost_total:20,units:20,receipt_date:"2027-01-02",created_at:"b"}]);expect(r.avgCost).toBeCloseTo(40/30);expect(r.lastCost).toBe(1);expect(r.lastDate).toBe("2027-01-02")});
 it("unknown quantities are reported and excluded",()=>{const r=costSummary([{cost_total:20,units:null,receipt_date:"2027-01-02",created_at:"a"}]);expect(r.avgCost).toBeNull();expect(r.linesWithoutUnits).toBe(1)});
});
describe("backup readers, always marked for checking by the caller",()=>{
 it("Sam's total doesn't match subtotal first",()=>expect(parseSamsReceipt(samsText)).toMatchObject({subtotal:30,total:33}));
 it("Walmart qty is number of packs, not sellable singles",()=>expect(parseWalmartStoreReceipt(walmartText)?.items[0]).toMatchObject({qty:2,pack_size:24,line_total:20}));
 it("backup doesn't invent the receipt date",()=>expect(parseSamsReceipt(samsText.replace("01/02/2027\n",""))?.receipt_date).toBeNull());
});
describe("full reads despite a reduced API row cap",()=>{
 it("advances by actual returned rows until empty",async()=>{const offsets:number[]=[];const rows=await allRows<number>(async offset=>{offsets.push(offset);return {data:offset===0?[1,2]:offset===2?[3]:[],error:null}});expect(rows).toEqual([1,2,3]);expect(offsets).toEqual([0,2,3])});
 it("fails rather than returning incomplete totals",async()=>{await expect(allRows(async()=>({data:null,error:new Error("read failed")}))).rejects.toThrow("read failed")});
});
