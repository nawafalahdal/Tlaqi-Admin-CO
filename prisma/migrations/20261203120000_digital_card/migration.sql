-- البطاقةُ الرقمية الذكية (NFC) — جدولٌ جديد فقط، لا يُعدَّل جدولٌ قائم ولا تُمَسّ بيانات
-- CreateTable
CREATE TABLE "DigitalCard" (
    "id" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "memberId" TEXT,
    "userId" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "bioAr" TEXT,
    "bioEn" TEXT,
    "linkedinUrl" TEXT,
    "whatsapp" TEXT,
    "showPhoto" BOOLEAN NOT NULL DEFAULT true,
    "showTitle" BOOLEAN NOT NULL DEFAULT true,
    "showDepartment" BOOLEAN NOT NULL DEFAULT true,
    "showEmail" BOOLEAN NOT NULL DEFAULT false,
    "showLinkedin" BOOLEAN NOT NULL DEFAULT true,
    "allowMessages" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DigitalCard_pkey" PRIMARY KEY ("id"),
    -- لصاحبٍ واحدٍ بالضبط: عضوٍ أو حساب
    CONSTRAINT "DigitalCard_one_owner" CHECK (("memberId" IS NULL) <> ("userId" IS NULL))
);

-- CreateIndex
CREATE UNIQUE INDEX "DigitalCard_publicId_key" ON "DigitalCard"("publicId");

-- CreateIndex
CREATE UNIQUE INDEX "DigitalCard_memberId_key" ON "DigitalCard"("memberId");

-- CreateIndex
CREATE UNIQUE INDEX "DigitalCard_userId_key" ON "DigitalCard"("userId");

-- AddForeignKey
ALTER TABLE "DigitalCard" ADD CONSTRAINT "DigitalCard_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DigitalCard" ADD CONSTRAINT "DigitalCard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
