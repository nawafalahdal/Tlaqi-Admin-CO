-- «تال — المساعد الذكي»: إضافةٌ فقط، لا يتغيّر شيءٌ قائم ولا تُمسّ بيانات.
-- ١) تفاصيلُ البلاغ المنظَّمة على التذكرة (عمودٌ اختياري)
-- ٢) مرفقاتُ التذاكر (صورٌ بحجمٍ محدود) — تُحذف مع تذكرتها
-- ٣) عدّادُ الحصّة اليومية — بلا نصوص

-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN "improvementDetails" JSONB;

-- CreateTable
CREATE TABLE "TicketAttachment" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaalUsage" (
    "actorKey" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaalUsage_pkey" PRIMARY KEY ("actorKey","day")
);

-- CreateIndex
CREATE INDEX "TicketAttachment_ticketId_idx" ON "TicketAttachment"("ticketId");

-- AddForeignKey
ALTER TABLE "TicketAttachment" ADD CONSTRAINT "TicketAttachment_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;
