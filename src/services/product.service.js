const prisma = require("../lib/prisma");

// دریافت تمام محصولات
async function getProducts() {
  const products = await prisma.product.findMany();

  return products;
}

// دریافت یک محصول با شناسه
async function getProductById(id) {
  const product = await prisma.product.findUnique({
    where: {
      id: Number(id),
    },
  });

  return product;
}

// ثبت محصول جدید
async function createProduct(productData) {
  const product = await prisma.product.create({
    data: {
      title: productData.title,
      category: productData.category,
      price: productData.price,
    },
  });

  return product;
}

// ویرایش محصول
async function updateProduct(id, productData) {
  const product = await prisma.product.update({
    where: {
      id: Number(id),
    },
    data: {
      title: productData.title,
      category: productData.category,
      price: productData.price,
    },
  });

  return product;
}

// حذف محصول
async function deleteProduct(id) {
  const product = await prisma.product.delete({
    where: {
      id: Number(id),
    },
  });

  return product;
}

module.exports = {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,  
};