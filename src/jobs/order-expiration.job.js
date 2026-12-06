const { expirePendingOrders } = require("../services/order-expiration.service");

const DEFAULT_INTERVAL_MS = 30_000;

let intervalId = null;
let isRunning = false;

async function runOrderExpiration() {
  if (isRunning) {
    return;
  }

  isRunning = true;

  try {
    const result = await expirePendingOrders();

    if (result.checked > 0) {
      console.log("[OrderExpiration] Result:", result);
    }
  } catch (error) {
    console.error("[OrderExpiration] Job failed:", error);
  } finally {
    isRunning = false;
  }
}

function startOrderExpirationJob() {
  if (intervalId) {
    return;
  }

  const configuredInterval = Number(process.env.ORDER_EXPIRATION_INTERVAL_MS);

  const intervalMs =
    Number.isSafeInteger(configuredInterval) && configuredInterval >= 1000
      ? configuredInterval
      : DEFAULT_INTERVAL_MS;

  console.log(`[OrderExpiration] Job started. Interval: ${intervalMs}ms`);

  // Run once immediately after server startup.
  void runOrderExpiration();

  intervalId = setInterval(() => {
    void runOrderExpiration();
  }, intervalMs);
}

function stopOrderExpirationJob() {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }

  console.log("[OrderExpiration] Job stopped.");
}

module.exports = {
  startOrderExpirationJob,
  stopOrderExpirationJob,
};
