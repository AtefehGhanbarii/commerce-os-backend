const fs = require("fs/promises");
const path = require("path");

const prisma = require("../lib/prisma");

const uploadDirectory = path.join(process.cwd(), "uploads", "products");

// آپلود تصویر
function uploadProductImage(req, res) {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: "لطفاً یک تصویر انتخاب کنید.",
    });
  }

  const imageUrl = `${req.protocol}://${req.get("host")}/uploads/products/${req.file.filename}`;

  return res.status(201).json({
    success: true,
    message: "تصویر با موفقیت آپلود شد.",
    data: {
      url: imageUrl,
      filename: req.file.filename,
      originalName: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size,
    },
  });
}

// حذف تصویر آپلودشده
async function deleteProductImage(req, res) {
  const { filename } = req.params;

  // فقط نام فایل‌های تولیدشده توسط سیستم پذیرفته می‌شوند.
  const validFilenamePattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

  if (!validFilenamePattern.test(filename)) {
    return res.status(400).json({
      success: false,
      message: "نام فایل معتبر نیست.",
    });
  }

  // اگر تصویر در دیتابیس استفاده شده باشد، حذف آن مجاز نیست.
  const existingImage = await prisma.productImage.findFirst({
    where: {
      url: {
        endsWith: filename,
      },
    },
  });

  if (existingImage) {
    return res.status(409).json({
      success: false,
      message: "این تصویر به یک محصول ثبت‌شده متصل است و قابل حذف نیست.",
    });
  }

  const filePath = path.join(uploadDirectory, filename);

  try {
    await fs.unlink(filePath);

    return res.status(200).json({
      success: true,
      message: "تصویر با موفقیت حذف شد.",
      data: {
        filename,
      },
    });
  } catch (error) {
    if (error.code === "ENOENT") {
      return res.status(404).json({
        success: false,
        message: "فایل تصویر پیدا نشد.",
      });
    }

    throw error;
  }
}

module.exports = {
  uploadProductImage,
  deleteProductImage,
};
