"use client";

import { useActionState } from "react";
import { saveCandidateProfileAction as saveCandidateProfileAction__server } from "./actions";
import { saveMemberProfileAction as saveMemberProfileAction__server } from "../profile/actions";
import { Button } from "@/components/ui";
import { useTranslations } from "@/i18n/LocaleProvider";
import type { themeFromColor } from "@/lib/brand";
import { GenderField } from "@/components/GenderField";

import { guardAction } from "@/lib/actionGuard";
// فشلُ نقل الإجراء (نسخةٌ سابقة أو انقطاع) يُعاد خطأً في مكانه لا صفحةَ خطأ (`lib/actionGuard`)
const saveCandidateProfileAction = guardAction(saveCandidateProfileAction__server);
const saveMemberProfileAction = guardAction(saveMemberProfileAction__server);

/** نموذجٌ واحدٌ لحقولٍ واحدة: المرشّحُ يُكملها قبل اختباره (`candidate`)، والعضوُ المعتمد يحدّثها من «بياناتي» (`member`). */

export function ProfileForm({
  defaults,
  theme,
  mode = "candidate",
}: {
  defaults: {
    fullName: string;
    email: string;
    phone: string;
    jobTitle: string;
    gender: "male" | "female" | null;
    specialization?: string;
    section?: string;
  };
  theme: ReturnType<typeof themeFromColor>;
  mode?: "candidate" | "member";
}) {
  const dict = useTranslations();
  const t = dict.welcome;
  const [state, formAction, pending] = useActionState<{ error: string | null; saved?: boolean }, FormData>(
    mode === "member" ? saveMemberProfileAction : saveCandidateProfileAction,
    { error: null }
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <Field label={t.fullName} name="fullName" defaultValue={defaults.fullName} required />
      {/* البريد هو هوية الدخول نفسها، فتغييره هنا يفصل الحساب عن صاحبه */}
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-black/70">{t.email}</span>
        <input
          value={defaults.email}
          readOnly
          dir="ltr"
          className="min-h-11 cursor-not-allowed rounded-xl border border-black/10 bg-black/[0.04] px-3.5 text-sm text-black/50 outline-none"
        />
        <span className="text-xs text-black/40">{t.emailLocked}</span>
      </label>
      <GenderField defaultValue={defaults.gender} required />
      <Field label={t.phone} name="phone" defaultValue={defaults.phone} required dir="ltr" />
      <Field label={t.specialization} name="specialization" defaultValue={defaults.specialization} required hint={t.specializationHint} />
      {/* المسمى تحدّده الإدارة الداعية، فيُعرض ولا يُكتب: تركه للمرشّح
          يجعل كل واحد يسمّي نفسه بما يشاء، ويختلف ما في السجل عمّا في
          الدعوة. وإن كان خطأً فالتصحيح من الإدارة لا منه. */}
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-black/70">{t.jobTitle}</span>
        <input
          value={defaults.jobTitle}
          readOnly
          className="min-h-11 cursor-not-allowed rounded-xl border border-black/10 bg-black/[0.04] px-3.5 text-sm text-black/50 outline-none"
        />
        <span className="text-xs text-black/40">{t.jobTitleLocked}</span>
      </label>
      <Field label={t.section} name="section" defaultValue={defaults.section} hint={t.sectionHint} />

      {state.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
      )}
      {mode === "member" && state.saved && !state.error && (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{dict.memberProfile.saved}</p>
      )}

      <Button theme={theme} type="submit" disabled={pending}>
        {pending ? t.saving : mode === "member" ? dict.memberProfile.save : t.submit}
      </Button>
    </form>
  );
}

function Field({
  label,
  name,
  defaultValue,
  required,
  hint,
  dir,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  required?: boolean;
  hint?: string;
  dir?: "ltr" | "rtl";
}) {
  const L = useTranslations().rProfileForm;
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium text-black/70">
        {label}
        {!required && <span className="text-black/35">{L.optional}</span>}
      </span>
      <input
        name={name}
        defaultValue={defaultValue}
        required={required}
        dir={dir}
        maxLength={120}
        className="min-h-11 rounded-xl border border-black/10 bg-white px-3.5 text-sm outline-none focus:border-black/30"
      />
      {hint && <span className="text-xs text-black/40">{hint}</span>}
    </label>
  );
}
