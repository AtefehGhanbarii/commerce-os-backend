CREATE TABLE "ShippingMethod" (
  "id" SERIAL NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "carrier" TEXT,
  "price" INTEGER NOT NULL DEFAULT 0,
  "minDays" INTEGER,
  "maxDays" INTEGER,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ShippingMethod_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ShippingMethod_code_key" ON "ShippingMethod"("code");
CREATE INDEX "ShippingMethod_isActive_sortOrder_idx" ON "ShippingMethod"("isActive", "sortOrder");
CREATE UNIQUE INDEX "ShippingMethod_single_default_idx" ON "ShippingMethod"("isDefault") WHERE "isDefault" = true;

ALTER TABLE "Order" ADD COLUMN "shippingMethodId" INTEGER;

ALTER TABLE "ShippingMethod"
  ADD CONSTRAINT "ShippingMethod_price_check" CHECK ("price" >= 0),
  ADD CONSTRAINT "ShippingMethod_days_check" CHECK (
    ("minDays" IS NULL OR "minDays" >= 0) AND
    ("maxDays" IS NULL OR "maxDays" >= 0) AND
    ("minDays" IS NULL OR "maxDays" IS NULL OR "maxDays" >= "minDays")
  );

ALTER TABLE "Order"
  ADD CONSTRAINT "Order_shippingMethodId_fkey"
  FOREIGN KEY ("shippingMethodId") REFERENCES "ShippingMethod"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Order_shippingMethodId_idx" ON "Order"("shippingMethodId");

INSERT INTO "ShippingMethod"
  ("code", "name", "description", "carrier", "price", "minDays", "maxDays", "isActive", "isDefault", "sortOrder", "updatedAt")
VALUES
  ('TIPAX_COD', 'تیپاکس (پرداخت کرایه در مقصد)', 'هزینه ارسال هنگام تحویل توسط گیرنده پرداخت می‌شود.', 'TIPAX', 0, 3, 5, true, true, 1, CURRENT_TIMESTAMP),
  ('POST_PISHRO', 'پست پیشتاز', 'هزینه ارسال در زمان ثبت سفارش دریافت می‌شود.', 'POST', 250000, 4, 7, true, false, 2, CURRENT_TIMESTAMP);
