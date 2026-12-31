import { getPool } from "./_lib/db.js";
import { cleanText, requireAdmin } from "./_lib/security.js";
export default async function handler(req,res) {
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="PATCH") { res.setHeader("Allow","PATCH"); return res.status(405).json({error:"الطريقة غير مدعومة."}); }
 if(!requireAdmin(req,res)) return;
 try {
  const b=req.body||{}, id=cleanText(b.id,50), fee=Number(b.agreedFee), discount=Number(b.discount||0), paid=Number(b.amountPaid||0), method=cleanText(b.paymentMethod,40);
  if(!/^[0-9a-f-]{36}$/i.test(id)||![fee,discount,paid].every(Number.isFinite)||fee<0||discount<0||paid<0||discount>fee||paid>fee-discount)
   return res.status(400).json({error:"راجع قيمة الخدمة والخصم والمبلغ المدفوع."});
  const status=paid===0?"unpaid":paid>=fee-discount?"paid":"partial";
  const db=getPool();
  const r=await db.query("UPDATE service_orders SET agreed_fee=$2,discount=$3,amount_paid=$4,payment_status=$5,payment_method=$6,updated_at=now() WHERE id=$1 AND archived_at IS NULL RETURNING id,reference_code,agreed_fee,discount,amount_paid,payment_status,payment_method",[id,fee,discount,paid,status,method||null]);
  if(!r.rowCount) return res.status(404).json({error:"الطلب غير موجود."});
  await db.query("INSERT INTO order_audit_log(order_id,actor,action,details) VALUES($1,'admin','payment_updated',$2::jsonb)",[id,JSON.stringify({agreedFee:fee,discount,amountPaid:paid,paymentStatus:status,paymentMethod:method})]);
  const x=r.rows[0];
  return res.status(200).json({payment:{id:x.id,reference:x.reference_code,agreedFee:Number(x.agreed_fee),discount:Number(x.discount),amountPaid:Number(x.amount_paid),balance:Number(x.agreed_fee)-Number(x.discount)-Number(x.amount_paid),paymentStatus:x.payment_status,paymentMethod:x.payment_method||""}});
 } catch(e) { console.error("Eqrar payment error:",e.message); return res.status(500).json({error:"تعذر تحديث بيانات الدفع."}); }
}