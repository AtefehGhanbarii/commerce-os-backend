
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");

const productRoutes = require("./src/routes/product.routes");
const authRoutes = require("./src/routes/auth.routes");

const prisma = require("./src/lib/prisma");

const app = express();

// CORS configuration
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  }),
);

// Middlewares
app.use(express.json());
app.use(cookieParser());

// API Routes
app.use("/api/products", productRoutes);
app.use("/api/auth", authRoutes);

// 404 Handler
app.use((req, res) => {
  return res.status(404).json({
    message: "Route not found",
  });
});

// Central Error Handler
app.use((err, req, res, next) => {
  console.error(err);

  if (res.headersSent) {
    return next(err);
  }

  const statusCode = err.statusCode || 500;

  return res.status(statusCode).json({
    message:
      statusCode >= 500
        ? "خطای داخلی سرور رخ داده است."
        : err.message,
  });
});

// Start Server
const PORT = process.env.PORT || 4000;

const server = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

// Graceful Shutdown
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
