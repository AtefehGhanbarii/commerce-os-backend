/*
  Warnings:

  - A unique constraint covering the columns `[gatewayConfigId,authority]` on the table `Payment` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[gatewayConfigId,transactionId]` on the table `Payment` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "PaymentEnvironment" AS ENUM ('SANDBOX', 'PRODUCTION');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PaymentProvider" ADD VALUE 'MELLAT';
ALTER TYPE "PaymentProvider" ADD VALUE 'SAMAN';
ALTER TYPE "PaymentProvider" ADD VALUE 'SADAD';
ALTER TYPE "PaymentProvider" ADD VALUE 'PASARGAD';
ALTER TYPE "PaymentProvider" ADD VALUE 'PARSIAN';
ALTER TYPE "PaymentProvider" ADD VALUE 'IRANKISH';

-- DropIndex
DROP INDEX "Payment_authority_key";

-- DropIndex
DROP INDEX "Payment_transactionId_key";

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "gatewayConfigId" INTEGER;

-- CreateTable
CREATE TABLE "PaymentGatewayConfig" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "environment" "PaymentEnvironment" NOT NULL DEFAULT 'SANDBOX',
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "credentialsEncrypted" TEXT,
    "settings" JSONB,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentGatewayConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PaymentGatewayConfig_code_key" ON "PaymentGatewayConfig"("code");

-- CreateIndex
CREATE INDEX "PaymentGatewayConfig_provider_isActive_idx" ON "PaymentGatewayConfig"("provider", "isActive");

-- CreateIndex
CREATE INDEX "PaymentGatewayConfig_isActive_sortOrder_idx" ON "PaymentGatewayConfig"("isActive", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_gatewayConfigId_authority_key" ON "Payment"("gatewayConfigId", "authority");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_gatewayConfigId_transactionId_key" ON "Payment"("gatewayConfigId", "transactionId");

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_gatewayConfigId_fkey" FOREIGN KEY ("gatewayConfigId") REFERENCES "PaymentGatewayConfig"("id") ON DELETE SET NULL ON UPDATE CASCADE;
