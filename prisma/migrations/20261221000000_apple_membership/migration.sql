ALTER TABLE "User"
  ADD COLUMN "appleAccountToken" UUID NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN "appleOriginalId" TEXT,
  ADD COLUMN "appleFreeTrial" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "appleExpiresAt" TIMESTAMP(3),
  ADD COLUMN "appleCheckedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "User_appleAccountToken_key" ON "User"("appleAccountToken");
CREATE UNIQUE INDEX "User_appleOriginalId_key" ON "User"("appleOriginalId");
