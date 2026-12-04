import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isCandidateSession } from "@/lib/candidateGate";
import { avatarUrl } from "@/lib/avatarUrl";
import { cardOwnerFor, getOrCreateCard, ownerEligible, ownerPreviewView, publicCardUrl } from "@/lib/digitalCard";
import { getLocale, getDictionary } from "@/i18n/server";
import { Card } from "@/components/ui";
import { PageHeader } from "@/components/PageHeader";
import { CardFace } from "@/components/digitalCard/CardFace";
import { CardSettingsForm } from "./CardSettingsForm";
import { CardShare } from "./CardShare";

export const dynamic = "force-dynamic";

/** **إعدادُ «بطاقتي الرقمية»** — لصاحبها بجلسته (`/card` محميٌّ في الوكيل، والمرشّحُ محجوبٌ عنه).
 *  نموذجُ ما يظهر، ومعاينةٌ بالمكوّن نفسِه الذي يراه الزائر، ثم الرابطُ ورمزُ QR وكتابةُ وسم NFC. */
export default async function DigitalCardSettingsPage() {
  const session = await auth();
  if (!session) redirect("/login?callbackUrl=%2Fcard%2Fdigital");
  const home = session.user.role === "member" ? "/member" : "/admin";
  if (isCandidateSession(session)) redirect(home);
  const owner = cardOwnerFor(session);
  if (!(await ownerEligible(owner))) redirect(home);

  const locale = await getLocale();
  const t = getDictionary(locale).digitalCard;
  const card = await getOrCreateCard(owner);
  const view = await ownerPreviewView(owner);
  const url = publicCardUrl(card.publicId);
  const qrSvg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#341D2B", light: "#FFFFFF" } });
  // المعاينةُ لصاحبها: صورتُه من مسارها الداخلي (بجلسته) — والزائرُ يراها من مسار البطاقة العام
  const stamp =
    owner.kind === "member"
      ? (await prisma.member.findUnique({ where: { id: owner.id }, select: { avatarVersion: true } }))?.avatarVersion
      : (await prisma.user.findUnique({ where: { id: owner.id }, select: { avatarVersion: true } }))?.avatarVersion;
  const photoSrc = view?.hasPhoto ? avatarUrl(owner.kind, owner.id, stamp) : null;

  return (
    <div className="min-h-screen bg-page">
      <main className="page-shell">
        <PageHeader title={t.title} description={t.subtitle} />
        <div className="profile-grid">
          <div className="dash-col">
            <Card className="p-5">
              <CardSettingsForm
                defaults={{
                  enabled: card.enabled,
                  bioAr: card.bioAr ?? "",
                  bioEn: card.bioEn ?? "",
                  linkedin: card.linkedinUrl ?? "",
                  whatsapp: card.whatsapp ?? "",
                  showPhoto: card.showPhoto,
                  showTitle: card.showTitle,
                  showDepartment: card.showDepartment,
                  showEmail: card.showEmail,
                  showLinkedin: card.showLinkedin,
                  showPhone: card.showPhone,
                  allowMessages: card.allowMessages,
                }}
              />
            </Card>
          </div>
          <div className="dash-col">
            <section className="flex flex-col gap-2" data-card-preview>
              <h2 className="text-base font-bold">{t.previewTitle}</h2>
              <p className="text-xs text-black/50">{t.previewHint}</p>
              {view && <CardFace view={view} locale={locale} photoSrc={photoSrc} />}
            </section>
            <Card className="p-5">
              <h2 className="mb-3 text-base font-bold">{t.shareTitle}</h2>
              <CardShare url={url} enabled={card.enabled} qrSvg={qrSvg} />
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
