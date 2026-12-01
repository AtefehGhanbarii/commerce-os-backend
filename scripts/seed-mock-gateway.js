const crypto = require("crypto");

const prisma = require("../src/lib/prisma");
const {
  encryptCredentials,
} = require("../src/services/gateway-credentials.service");

async function main() {
  const code = "mock-sandbox";

  const existing = await prisma.paymentGatewayConfig.findUnique({
    where: { code },
  });

  if (existing) {
    await prisma.paymentGatewayConfig.updateMany({
      where: {
        isDefault: true,
        id: { not: existing.id },
      },
      data: {
        isDefault: false,
      },
    });

    await prisma.paymentGatewayConfig.update({
      where: { id: existing.id },
      data: {
        isActive: true,
        isDefault: true,
      },
    });

    console.log("Mock gateway already exists. It is now active and default.");
    return;
  }

  const mockSecret = crypto.randomBytes(32).toString("hex");

  await prisma.paymentGatewayConfig.updateMany({
    where: {
      isDefault: true,
    },
    data: {
      isDefault: false,
    },
  });

  await prisma.paymentGatewayConfig.create({
    data: {
      code,
      displayName: "Mock Payment Gateway",
      provider: "MOCK",
      environment: "SANDBOX",
      isActive: true,
      isDefault: true,
      credentialsEncrypted: encryptCredentials({
        mockSecret,
      }),
      settings: {},
      sortOrder: 0,
    },
  });

  console.log("Mock gateway created successfully.");
}

main()
  .catch((error) => {
    console.error("Mock gateway seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
