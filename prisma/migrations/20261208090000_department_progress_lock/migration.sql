-- تقدُّمُ الأقسام في خطة تلاقي العامة كما يُقفَل في اجتماع السبت (قرار المؤسس، ديسمبر ٢٠٢٦)
-- CreateTable
CREATE TABLE "DepartmentProgressLock" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "suggestedPercent" INTEGER,
    "percent" INTEGER NOT NULL,
    "note" TEXT,
    "lockedById" TEXT,
    "lockedByName" TEXT NOT NULL,
    "lockedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DepartmentProgressLock_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DepartmentProgressLock_departmentId_lockedAt_idx" ON "DepartmentProgressLock"("departmentId", "lockedAt");

-- CreateIndex
CREATE UNIQUE INDEX "DepartmentProgressLock_periodId_departmentId_key" ON "DepartmentProgressLock"("periodId", "departmentId");

-- AddForeignKey
ALTER TABLE "DepartmentProgressLock" ADD CONSTRAINT "DepartmentProgressLock_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "ExecutionPeriod"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DepartmentProgressLock" ADD CONSTRAINT "DepartmentProgressLock_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- النسبةُ في حدودها — حارسٌ في القاعدة لا في الواجهة وحدها
ALTER TABLE "DepartmentProgressLock" ADD CONSTRAINT "DepartmentProgressLock_percent_range" CHECK ("percent" BETWEEN 0 AND 100 AND ("suggestedPercent" IS NULL OR "suggestedPercent" BETWEEN 0 AND 100));
