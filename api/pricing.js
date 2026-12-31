import { getPool } from "./_lib/db.js";
import { requireAdmin } from "./_lib/security.js";
function valid(c) {
 const nums=[c?.residentialMain?.min,c?.residentialMain?.max,c?.additionalUnit?.min,c?.additionalUnit?.max,c?.multiUnit?.min,c?.multiUnit?.max,c?.settlement?.min,c?.settlement?.max,c?.openingOffer?.min,c?.openingOffer?.max,c?.openingOffer?.limit];
 return nums.every(n=>Number.isFinite(Number(n))&&Number(n)>=0) &&
  c.residentialMain.min<=c.residentialMain.max && c.additionalUnit.min<=c.additionalUnit.max &&
  c.multiUnit.min<=c.multiUnit.max && c.settlement.min<=c.settlement.max &&
  c.openingOffer.min<=c.openingOffer.max && c.openingOffer.limit<=100;
}
export default async function handler(req,res) {
 res.setHeader("Cache-Control","no-store");
 try {
  const db=getPool();
  if(req.method==="GET") {
   const r=await db.query("SELECT config,updated_at FROM pricing_settings WHERE id=true");
   return res.status(200).json({pricing:r.rows[0]?.config||null,updatedAt:r.rows[0]?.updated_at||null});
  }
  if(req.method==="PUT") {
   if(!requireAdmin(req,res)) return;
   const config=req.body?.pricing;
   if(!valid(config)) return res.status(400).json({error:"قيم الأسعار غير صحيحة."});
   const r=await db.query("UPDATE pricing_settings SET config=$1::jsonb,updated_at=now() WHERE id=true RETURNING config,updated_at",[JSON.stringify(config)]);
   await db.query("INSERT INTO order_audit_log(order_id,actor,action,details) SELECT id,'admin','pricing_updated',$1::jsonb FROM service_orders ORDER BY created_at DESC LIMIT 0",[JSON.stringify({updated:true})]).catch(()=>{});
   return res.status(200).json({pricing:r.rows[0].config,updatedAt:r.rows[0].updated_at});
  }
  res.setHeader("Allow","GET, PUT"); return res.status(405).json({error:"الطريقة غير مدعومة."});
 } catch(e) { console.error("Eqrar pricing error:",e.message); return res.status(500).json({error:"تعذر تحميل الأسعار أو حفظها."}); }
}