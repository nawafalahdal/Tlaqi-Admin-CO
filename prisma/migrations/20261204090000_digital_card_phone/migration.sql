-- رقمُ الجوال في «حفظ جهة الاتصال» (vCard) — باختيار صاحب البطاقة.
-- البطاقاتُ القائمة تبقى بلا رقم (أُدخل رقمُها على وعدٍ بألّا يظهر) حتى يفعّله صاحبُها؛ والجديدةُ تبدأ به مفعّلاً.
ALTER TABLE "DigitalCard" ADD COLUMN "showPhone" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "DigitalCard" ALTER COLUMN "showPhone" SET DEFAULT true;
