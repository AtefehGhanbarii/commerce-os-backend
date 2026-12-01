const inventoryService = require("../services/inventory.service");

// ============================================
// UPDATE INVENTORY
// ============================================

async function updateInventory(req, res, next) {
  try {
    const result = await inventoryService.updateInventory(
      req.params.variantId,
      req.body,
      req.user.id,
    );

    return res.status(200).json({
      success: true,
      message: "موجودی محصول با موفقیت به‌روزرسانی شد.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

// ============================================
// GET INVENTORY MOVEMENTS
// ============================================

async function getInventoryMovements(req, res, next) {
  try {
    const result = await inventoryService.getInventoryMovements({
      variantId: req.query.variantId,
      productId: req.query.productId,
      type: req.query.type,
      page: req.query.page ?? 1,
      limit: req.query.limit ?? 20,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

// ============================================
// GET INVENTORY SUMMARY
// ============================================

async function getInventorySummary(req, res, next) {
  try {
    const result = await inventoryService.getInventorySummary();

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  updateInventory,
  getInventoryMovements,
  getInventorySummary,
};
