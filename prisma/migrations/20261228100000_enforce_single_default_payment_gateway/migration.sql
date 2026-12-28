-- Keep one existing default gateway (if any) before enforcing the invariant.
WITH ranked_defaults AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY id ASC) AS position
  FROM "PaymentGatewayConfig"
  WHERE "isDefault" = true
)
UPDATE "PaymentGatewayConfig" AS config
SET "isDefault" = false
FROM ranked_defaults
WHERE config.id = ranked_defaults.id
  AND ranked_defaults.position > 1;

-- At most one payment gateway may be marked as default.
CREATE UNIQUE INDEX "PaymentGatewayConfig_single_default_idx"
ON "PaymentGatewayConfig" ("isDefault")
WHERE "isDefault" = true;
