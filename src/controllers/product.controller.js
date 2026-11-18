const productService = require("../services/product.service");

// GET /api/products
async function getProducts(req, res, next) {
  try {
    const products = await productService.getProducts();

    return res.status(200).json({
      data: products,
      total: products.length,
    });
  } catch (error) {
    next(error);
  }
}

// دریافت یک محصول با شناسه
async function getProductById(req, res, next) {
  try {
    const { id } = req.params;

    const productId = Number(id);

    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({
        message: "شناسه محصول نامعتبر است.",
      });
    }

    const product = await productService.getProductById(productId);

    if (!product) {
      return res.status(404).json({
        message: "محصول موردنظر پیدا نشد.",
      });
    }

    return res.status(200).json({
      data: product,
    });
  } catch (error) {
    next(error);
  }
}

// POST /api/products
async function createProduct(req, res, next) {
  try {
    const productData = req.body;

    const product = await productService.createProduct(productData);

    return res.status(201).json({
      message: "Product created successfully",
      data: product,
    });
  } catch (error) {
    next(error);
  }
}

// PUT /api/products/:id
async function updateProduct(req, res, next) {
  try {
    const id = Number(req.params.id);
    const { title, category, price } = req.body;

    // بررسی شناسه
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "شناسه محصول نامعتبر است.",
      });
    }

    // بررسی اطلاعات ورودی
    if (
      typeof title !== "string" ||
      !title.trim() ||
      typeof category !== "string" ||
      !category.trim() ||
      typeof price !== "number" ||
      !Number.isFinite(price) ||
      price <= 0
    ) {
      return res.status(400).json({
        message: "اطلاعات محصول نامعتبر است.",
      });
    }

    const updatedProduct = await productService.updateProduct(id, {
      title: title.trim(),
      category: category.trim(),
      price,
    });

    return res.status(200).json({
      message: "Product updated successfully",
      data: updatedProduct,
    });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({
        message: "Product not found",
      });
    }

    next(error);
  }
}


// DELETE /api/products/:id
async function deleteProduct(req, res, next) {
  try {
    const id = Number(req.params.id);

    // اعتبارسنجی شناسه محصول
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "شناسه محصول نامعتبر است.",
      });
    }

    // حذف محصول از طریق Service
    const deletedProduct = await productService.deleteProduct(id);

    return res.status(200).json({
      message: "Product deleted successfully",
      data: deletedProduct,
    });
  } catch (error) {
    // اگر محصولی با این شناسه وجود نداشته باشد
    if (error.code === "P2025") {
      return res.status(404).json({
        message: "Product not found",
      });
    }

    next(error);
  }
}

module.exports = {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct
};