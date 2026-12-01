const addressService = require("../services/address.service");

// GET /api/addresses
async function getAddresses(req, res) {
  const addresses = await addressService.getAddresses(req.user.id);

  return res.status(200).json({
    success: true,
    data: addresses,
  });
}

// GET /api/addresses/:id
async function getAddressById(req, res) {
  const address = await addressService.getAddressById(
    req.params.id,
    req.user.id,
  );

  return res.status(200).json({
    success: true,
    data: address,
  });
}

// POST /api/addresses
async function createAddress(req, res) {
  const address = await addressService.createAddress(req.user.id, req.body);

  return res.status(201).json({
    success: true,
    message: "آدرس با موفقیت ثبت شد.",
    data: address,
  });
}

// PATCH /api/addresses/:id
async function updateAddress(req, res) {
  const address = await addressService.updateAddress(
    req.params.id,
    req.user.id,
    req.body,
  );

  return res.status(200).json({
    success: true,
    message: "آدرس با موفقیت ویرایش شد.",
    data: address,
  });
}

// PATCH /api/addresses/:id/default
async function setDefaultAddress(req, res) {
  const address = await addressService.setDefaultAddress(
    req.params.id,
    req.user.id,
  );

  return res.status(200).json({
    success: true,
    message: "آدرس پیش‌فرض با موفقیت تغییر کرد.",
    data: address,
  });
}

// DELETE /api/addresses/:id
async function deleteAddress(req, res) {
  const result = await addressService.deleteAddress(req.params.id, req.user.id);

  return res.status(200).json({
    success: true,
    message: "آدرس با موفقیت حذف شد.",
    data: result,
  });
}

module.exports = {
  getAddresses,
  getAddressById,
  createAddress,
  updateAddress,
  setDefaultAddress,
  deleteAddress,
};
