import { randomBytes } from "node:crypto";
import { getPool } from "./_lib/db.js";
import { cleanText, decryptJson, encryptJson, requireAdmin } from "./_lib/security.js";
const statuses = new Set(["new","waiting_documents","in_progress","completed","cancelled"]);
const ref = () => "EQR-" + randomBytes(4).toString("hex").toUpperCase();
export default async function handler(req,res) {
 res.setHeader("Cache-Control","no-store");
 try {
  const db=getPool();
  if(req.method==="POST") {
   const b=req.body||{};
   const customer={fullName:cleanText(b.fullName,120),nationalId:cleanText(b.nationalId,14),phone:cleanText(b.phone,11),address:cleanText(b.address,300),area:cleanText(b.area,30),taxNumber:cleanText(b.taxNumber,40),notes:cleanText(b.notes,1000)};
   const service=cleanText(b.serviceType,160), governorate=cleanText(b.governorate,80), city=cleanText(b.city,100);
   if(customer.fullName.length<5 || !/^[0-9]{14}$/.test(customer.nationalId) || !/^01[0125][0-9]{8}$/.test(customer.phone) || !customer.address || !service || !governorate || !city)
    return res.status(400).json({error:"يرجى مراجعة البيانات المطلوبة وصحة الرقم القومي والهاتف."});
   const result=await db.query("INSERT INTO service_orders(reference_code,customer_ciphertext,service_type,governorate,city) VALUES($1,$2,$3,$4,$5) RETURNING reference_code,service_type,status,created_at",[ref(),encryptJson(customer),service,governorate,city]);
   await db.query("INSERT INTO order_audit_log(order_id,actor,action) SELECT id,'public','order_created' FROM service_orders WHERE reference_code=$1",[result.rows[0].reference_code]);
   return res.status(201).json({order:{reference:result.rows[0].reference_code,serviceType:result.rows[0].service_type,status:result.rows[0].status,createdAt:result.rows[0].created_at}});
  }
  if(req.method==="GET") {
   if(!requireAdmin(req,res)) return;
   const result=await db.query("SELECT id,reference_code,customer_ciphertext,service_type,governorate,city,status,workflow_steps,official_reference,created_at,updated_at FROM service_orders WHERE archived_at IS NULL ORDER BY created_at DESC LIMIT 200");
   return res.status(200).json({orders:result.rows.map(r=>({id:r.id,reference:r.reference_code,...decryptJson(r.customer_ciphertext),serviceType:r.service_type,governorate:r.governorate,city:r.city,status:r.status,steps:r.workflow_steps,officialReference:r.official_reference||"",createdAt:r.created_at,updatedAt:r.updated_at}))});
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