/** سطرٌ في سجلّ البناء يقول حالَ Claude في هذه البيئة — بلا قيمة: أيُّ شرطٍ ناقصٌ بالضبط إن نقص.
 *  لا يُفشل البناءَ أبداً (الإعدادُ قرارُ المالك، لا شرطُ بناء)، ولا يطبع من المفتاح ولا من أي متغيّرٍ حرفاً. */
import { aiDiagnostics, taalAiStatus } from "../src/lib/marketing/ai/registry";

try {
  const d = aiDiagnostics();
  const s = d.status;
  const verdict = s.state === "ready" ? `جاهز (${d.model})` : `${s.state === "disabled" ? "معطّل" : "غير مهيّأ"}: ${s.reason}`;
  console.log(`Claude (وكيل التسويق) — ${d.deployment}: ${verdict}`);
  console.log(
    `  المزوّد: ${d.provider}${d.providerWasAlias ? " (اسمٌ بديل)" : ""} · المفتاح: ${d.keyPresent ? "موجود" : "غائب"}${d.keyHadWhitespace ? " (بمسافاتٍ أُزيلت)" : ""}${d.keyPresent && !d.keyLooksLikeAnthropic ? " (لا يشبه مفتاح Anthropic)" : ""} · التفعيل: ${d.enabledFlag} · النموذج: ${d.modelOverride ? "مضبوط" : "الافتراضي"}`
  );
} catch {
  console.log("Claude (وكيل التسويق): تعذّر التشخيص — لا أثر على البناء");
}

// «تال — المساعد الذكي»: الحالةُ وسببُها فقط — لا قيمةَ لمتغيّر. وحين لا يكون جاهزاً يعمل «تال» بالبحث في الدليل.
try {
  const t = taalAiStatus();
  console.log(`«تال» (المساعد الذكي): ${t.state === "ready" ? `جاهز (${t.model})` : `${t.state === "disabled" ? "معطّل" : "غير مهيّأ"}: ${t.reason} — يعمل بالبحث في دليل المنصة`}`);
} catch {
  console.log("«تال»: تعذّر التشخيص — لا أثر على البناء");
}
