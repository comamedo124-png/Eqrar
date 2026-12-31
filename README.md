# منصة إقرار – خدمة الإقرار الضريبي العقاري

## البنية
- الواجهة العامة ولوحة الإدارة: `public/index.html` عبر Cloudflare Workers Static Assets.
- Worker entry: `src/worker.js`.
- API handlers: `api/orders.js`, `api/auth.js`, `api/pricing.js`, `api/payments.js`.
- PostgreSQL: Neon عبر Cloudflare Hyperdrive binding باسم `HYPERDRIVE`.
- تشفير بيانات العميل: AES-256-GCM قبل التخزين.

## Cloudflare Worker
إعداد Wrangler في `wrangler.toml` يستخدم `nodejs_compat` وStatic Assets. اربط Hyperdrive باسم binding `HYPERDRIVE` في Cloudflare، ثم أضف أسرار Worker التالية من لوحة Cloudflare Secrets (لا تحفظها في Git):
- `PII_ENCRYPTION_KEY`: مفتاح عشوائي 32 بايت بصيغة hex (64 خانة).
- `EQAR_SESSION_SECRET`: سر عشوائي لا يقل عن 32 حرفًا لتوقيع الجلسات.
- `EQAR_ADMIN_PASSWORD`: كلمة مرور قوية للمسؤول، لا تقل عن 12 حرفًا.

لا تضف `DATABASE_URL` إلى Worker عند استخدام Hyperdrive. اتصال Neon يؤخذ من `env.HYPERDRIVE.connectionString`.

## متغيرات Vercel (للتوافق والاحتفاظ بنسخة Preview)
يمكن استمرار نسخة Vercel الحالية باستخدام:
- `DATABASE_URL`: عنوان Neon لفرع الاختبار فقط أثناء Preview.
- `PII_ENCRYPTION_KEY`, `EQAR_SESSION_SECRET`, `EQAR_ADMIN_PASSWORD`.

لا تحذف مشروع Vercel ولا تنشر Production قبل اختبار Cloudflare والموافقة النهائية.

## قاعدة البيانات
- `migrations/001_initial_schema.sql`: الطلبات وسجل التعديلات.
- `migrations/002_pricing_and_payments.sql`: الأسعار وحقول الدفع.
- تم فحص فرع Neon `eqrar-schema-test`؛ الجداول الأساسية موجودة عليه.
- لا تطبق ترحيلات على فرع Neon الأساسي/الإنتاج دون مراجعة وموافقة.

## التسعير والتحصيل
- وحدة سكنية رئيسية + طلب إعفاء: 100–200 جنيه.
- وحدة إضافية أو غير سكنية: 200–350 جنيه.
- إقرار موحد لعدة وحدات: 350–700 جنيه.
- متابعة أو تسوية متأخرات: يبدأ من 300–500 جنيه.
- العرض الافتتاحي قابل للتعديل لأول 10–20 طلبًا.
- النظام يسجل الأجر والخصم والمقدم والمتبقي وحالة الدفع وطريقة التحصيل.
- التقديم الرسمي لدى مصلحة الضرائب العقارية مجاني؛ الأسعار مقابل الخدمة فقط.

## فحوص التشغيل
- `/health`: فحص تشغيل Worker.
- `/api/health`: فحص اتصال PostgreSQL (لا يعرض بيانات الاتصال).
- قبل الإطلاق العام يجب استبدال محدد محاولات الدخول الموجود في ذاكرة Worker بمحدد موزع مثل Durable Object أو خدمة rate-limit مناسبة.

## ملاحظات
- لا يوجد تكامل دفع إلكتروني؛ النظام يسجل التحصيل اليدوي فقط.
- لا تُخزّن كلمات مرور أو رموز OTP الخاصة بالجهات الحكومية.
- لا تشارك الرقم القومي أو العنوان عبر واتساب.
