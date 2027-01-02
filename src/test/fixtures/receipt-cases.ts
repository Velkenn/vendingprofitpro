// Deterministic synthetic examples, not owner receipts or a measured accuracy gold set.
import type { CheckInput } from "../../../supabase/functions/_shared/receipt-math";
export const complete: CheckInput = {
  lines: [{kind:"product",line_total:20,qty:2},{kind:"product",line_total:10,qty:1}],
  subtotal:30,tax:3,total:33,headerCount:3,readMethod:"ai",cutOff:false,
  dateFound:true,duplicate:false,linesToCheck:0,
};
export const samsText = "Sam's Club #100\n01/02/2027\nCHIPS  2  20.00\nCANDY  1  10.00\nSubtotal 30.00\nTax 3.00\nTotal 33.00";
export const walmartText = "Walmart #100\n01/02/2027\nSODA 24pk  20.00 O\n2 @ 10.00\nSubtotal 20.00\nTax 2.00\nTotal 22.00";
