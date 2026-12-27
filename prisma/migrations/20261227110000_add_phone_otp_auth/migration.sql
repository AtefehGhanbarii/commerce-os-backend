-- Allow phone-first accounts while preserving existing email/password users.
ALTER TABLE "User"
  ALTER COLUMN "email" DROP NOT NULL,
  ALTER COLUMN "passwordHash" DROP NOT NULL;

ALTER TABLE "User"
  ADD COLUMN "phone" TEXT,
  ADD COLUMN "phoneVerifiedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

CREATE TABLE "PhoneOtp" (
  "id" SERIAL NOT NULL,
  "phone" TEXT NOT NULL,
  "codeHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "lastSentAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PhoneOtp_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PhoneOtp_phone_key" ON "PhoneOtp"("phone");
CREATE INDEX "PhoneOtp_expiresAt_idx" ON "PhoneOtp"("expiresAt");

-- Link legacy customers to a single unambiguous mobile number found in their saved addresses.
-- The number remains unverified until the customer completes an OTP challenge.
WITH normalized_addresses AS (
  SELECT
    "userId",
    CASE
      WHEN normalized_phone ~ '^09[0-9]{9}$' THEN '+98' || substring(normalized_phone FROM 2)
      WHEN normalized_phone ~ '^989[0-9]{9}$' THEN '+' || normalized_phone
      WHEN normalized_phone ~ '^\\+989[0-9]{9}$' THEN normalized_phone
      ELSE NULL
    END AS phone
  FROM (
    SELECT
      "userId",
      regexp_replace(trim("phone"), '[[:space:]()-]', '', 'g') AS normalized_phone
    FROM "Address"
  ) address_phones
),
one_phone_per_user AS (
  SELECT "userId", MIN(phone) AS phone
  FROM normalized_addresses
  WHERE phone IS NOT NULL
  GROUP BY "userId"
  HAVING COUNT(DISTINCT phone) = 1
),
phones_owned_by_one_user AS (
  SELECT phone
  FROM one_phone_per_user
  GROUP BY phone
  HAVING COUNT(*) = 1
)
UPDATE "User" AS users
SET "phone" = candidates.phone
FROM one_phone_per_user AS candidates
INNER JOIN phones_owned_by_one_user AS unique_phones
  ON unique_phones.phone = candidates.phone
WHERE users.id = candidates."userId";
