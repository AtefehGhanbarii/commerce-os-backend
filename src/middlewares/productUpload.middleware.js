const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const uploadDirectory = path.join(process.cwd(), "uploads", "products");

// ساخت خودکار پوشه در صورت وجود نداشتن
fs.mkdirSync(uploadDirectory, { recursive: true });

const allowedMimeTypes = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const storage = multer.diskStorage({
  destination: (req, file, callback) => {
    callback(null, uploadDirectory);
  },

  filename: (req, file, callback) => {
    const extension = allowedMimeTypes[file.mimetype];

    const filename = `${crypto.randomUUID()}${extension}`;

    callback(null, filename);
  },
});

const upload = multer({
  storage,

  limits: {
    fileSize: 5 * 1024 * 1024, // حداکثر ۵ مگابایت
    files: 1,
  },

  fileFilter: (req, file, callback) => {
    if (!allowedMimeTypes[file.mimetype]) {
      const error = new Error(
        "فرمت تصویر مجاز نیست. فقط JPEG، PNG و WebP پذیرفته می‌شوند.",
      );

      error.statusCode = 400;

      return callback(error);
    }

    callback(null, true);
  },
});

// مدیریت خطاهای Multer
function uploadProductImage(req, res, next) {
  upload.single("image")(req, res, (error) => {
    if (!error) {
      return next();
    }

    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        error.statusCode = 400;
        error.message = "حجم تصویر نباید بیشتر از ۵ مگابایت باشد.";
      } else {
        error.statusCode = 400;
        error.message = "آپلود تصویر ناموفق بود.";
      }
    }

    next(error);
  });
}

module.exports = {
  uploadProductImage,
};
