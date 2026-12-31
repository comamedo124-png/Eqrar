import { randomBytes } from "node:crypto";
import { getPool } from "./_lib/db.js";
import { cleanText, decryptJson, encryptJson, requireAdmin } from "./_lib/security.js";
const statuses = new Set(["new","waiting_documents","in_progress","completed","cancelled"]);
const ref = () => "EQR-" + randomBytes(4).toString("hex").toUpperCase();
function baseFee(service, count, p) {
 if (service.includes("تصالح") || service.includes("تسوية")) return Number(p.settlement.min);
 if (count > 1 || service.includes("موحد")) return Number(p.multiUnit.min);
 if (service.includes("إضافية") || service.includes("غير سكنية")) return Number(p.additionalUnit.min);
 return Number(p.residentialMain.min);
}
export default async function handler(req,res) {
 res.setHeader("Cache-Control","no-store");
 try {
  const db=getPool();
  if(req.method==="POST") {
   const b=req.body||{}, count=Math.max(1,Math.min(100,Number.parseInt(b.unitCount,10)||1));
   const customer={fullName:cleanText(b.fullName,120),nationalId:cleanText(b.nationalId,14),phone:cleanText(b.phone,11),address:cleanText(b.address,300),area:cleanText(b.area,30),taxNumber:cleanText(b.taxNumber,40),notes:cleanText(b.notes,1000)};
   const service=cleanText(b.serviceType,160), governorate=cleanText(b.governorate,80), city=cleanText(b.city,100);
   if(customer.fullName.length<5 || !/^[0-9]{14}$/.test(customer.nationalId) || !/^01[0125][0-9]{8}$/.test(customer.phone) || !customer.address || !service || !governorate || !city)
    return res.status(400).json({error:"يرجى مراجعة البيانات المطلوبة وصحة الرقم القومي والهاتف."});
   const cfg=(await db.query("SELECT config FROM pricing_settings WHERE id=true")).rows[0]?.config;
   if(!cfg) throw new Error("Pricing settings are missing");
   const regular=baseFee(service,count,cfg);
   const offerCount=Number((await db.query("SELECT count(*)::int AS n FROM service_orders WHERE opening_offer_applied=true")).rows[0].n);
   const offer=cfg.openingOffer?.enabled && offerCount < Number(cfg.openingOffer.limit||0);
   const fee=offer ? Number(cfg.openingOffer.min) : regular;
   const result=await db.query("INSERT INTO service_orders(reference_code,customer_ciphertext,service_type,governorate,city,unit_count,agreed_fee,opening_offer_applied) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,reference_code,service_type,status,created_at,agreed_fee,opening_offer_applied",[ref(),encryptJson(customer),service,governorate,city,count,fee,Boolean(offer)]);
   await db.query("INSERT INTO order_audit_log(order_id,actor,action,details) VALUES($1,'public','order_created',$2::jsonb)",[result.rows[0].id,JSON.stringify({unitCount:count,agreedFee:fee,openingOffer:Boolean(offer)})]);
   const r=result.rows[0];
   return res.status(201).json({order:{id:r.id,reference:r.reference_code,serviceType:r.service_type,status:r.status,createdAt:r.created_at,agreedFee:Number(r.agreed_fee),openingOffer:r.opening_offer_applied}});
  }
  if(req.method==="GET") {
   if(!requireAdmin(req,res)) return;
   const result=await db.query("SELECT id,reference_code,customer_ciphertext,service_type,governorate,city,status,workflow_steps,official_reference,created_at,updated_at,unit_count,agreed_fee,discount,amount_paid,payment_status,payment_method,opening_offer_applied FROM service_orders WHERE archived_at IS NULL ORDER BY created_at DESC LIMIT 200");
   return res.status(200).json({orders:result.rows.map(r=>({id:r.id,reference:r.reference_code,...decryptJson(r.customer_ciphertext),serviceType:r.service_type,governorate:r.governorate,city:r.city,status:r.status,steps:r.workflow_steps,officialReference:r.official_reference||"",createdAt:r.created_at,updatedAt:r.updated_at,unitCount:r.unit_count,agreedFee:Number(r.agreed_fee),discount:Number(r.discount),amountPaid:Number(r.amount_paid),paymentStatus:r.payment_status,paymentMethod:r.payment_method||"",openingOffer:r.opening_offer_applied}))});
  }
  if(req.method==="PATCH") {
   if(!requireAdmin(req,res)) return;
   const b=req.body||{}, id=cleanText(b.id,50), sets=[], vals=[id];
   if(!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({error:"رقم الطلب غير صحيح."});
   if(b.status!==undefined) { if(!statuses.has(b.status)) return res.status(400).json({error:"حالة الطلب غير صحيحة."}); vals.push(b.status); sets.push("status=$"+vals.length); }
   if(b.steps!==undefined) { if(!Array.isArray(b.steps)||b.steps.length!==5||b.steps.some(x=>typeof x!=="boolean")) return res.status(400).json({error:"خطوات التنفيذ غير صحيحة."}); vals.push(b.steps); sets.push("workflow_steps=$"+vals.length); }
   if(b.officialReference!==undefined) { vals.push(cleanText(b.officialReference,100)||null); sets.push("official_reference=$"+vals.length); }
   if(!sets.length) return res.status(400).json({error:"لا توجد تغييرات صالحة."});
   sets.push("updated_at=now()");
   const result=await db.query("UPDATE service_orders SET "+sets.join(",")+" WHERE id=$1 AND archived_at IS NULL RETURNING id,reference_code",vals);
   if(!result.rowCount) return res.status(404).json({error:"الطلب غير موجود."});
   await db.query("INSERT INTO order_audit_log(order_id,actor,action,details) VALUES($1,'admin','order_updated',$2::jsonb)",[id,JSON.stringify({fields:sets.map(x=>x.split("=")[0])})]);
   return res.status(200).json({ok:true,reference:result.rows[0].reference_code});
  }
  res.setHeader("Allow","GET, POST, PATCH"); return res.status(405).json({error:"الطريقة غير مدعومة."});
 } catch(e) { console.error("Eqrar API error:",e.message); return res.status(500).json({error:"حدث خطأ داخلي. حاول مرة أخرى."}); }
}