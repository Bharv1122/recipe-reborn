CREATE TABLE "LifetimePremiumGift" (
  "codeHash" TEXT PRIMARY KEY,
  "redeemedAt" TIMESTAMP(3)
);
ALTER TABLE "LifetimePremiumGift" ENABLE ROW LEVEL SECURITY;
