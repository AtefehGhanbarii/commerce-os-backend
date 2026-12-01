require("dotenv").config();

const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const path = require("path");

const productRoutes = require("./src/routes/product.routes");
const categoryRoutes = require("./src/routes/category.routes");
const brandRoutes = require("./src/routes/brand.routes");
const inventoryRoutes = require("./src/routes/inventory.routes");
const authRoutes = require("./src/routes/auth.routes");
const addressRoutes = require("./src/routes/address.routes");
const orderRoutes = require("./src/routes/order.routes");
const paymentRoutes = require("./src/routes/payment.routes");

const prisma = require("./src/lib/prisma");

const app = express();

// ============================================
// CORS
// ============================================

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  }),
);

// ============================================
// MIDDLEWARES
// ============================================

app.use(express.json());
app.use(cookieParser());

// ============================================
// STATIC FILES
// ============================================

// دسترسی عمومی به تصاویر آپلودشده
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ============================================
// API ROUTES
// ============================================

app.use("/api/products", productRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/brands", brandRoutes);
app.use("/api/inventory", inventoryRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/addresses", addressRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);

// ============================================
// 404 HANDLER
// ============================================

app.use((req, res) => {
  return res.status(404).json({
    message: "Route not found",
  });
});

// ============================================
// CENTRAL ERROR HANDLER
// ============================================

app.use((err, req, res, next) => {
  console.error(err);

  if (res.headersSent) {
    return next(err);
  }

  const statusCode = err.statusCode || 500;

  return res.status(statusCode).json({
    success: false,
    message: statusCode >= 500 ? "خطای داخلی سرور رخ داده است." : err.message,
  });
});

// ============================================
// START SERVER
// ============================================

const PORT = process.env.PORT || 4000;

const server = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

// ============================================
// GRACEFUL SHUTDOWN
// ============================================

async function shutdown() {
  console.log("Shutting down server...");

  server.close(async () => {
    try {
      await prisma.$disconnect();

      console.log("Prisma disconnected");

      process.exit(0);
    } catch (error) {
      console.error("Error disconnecting Prisma:", error);

      process.exit(1);
    }
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
