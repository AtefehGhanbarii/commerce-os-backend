const express = require("express");

const { authenticateToken } = require("../middlewares/auth.middleware");

const addressController = require("../controllers/address.controller");

const router = express.Router();

// All address routes require authentication.
router.use(authenticateToken);

router.get("/", addressController.getAddresses);
router.get("/:id", addressController.getAddressById);

router.post("/", addressController.createAddress);

router.patch("/:id/default", addressController.setDefaultAddress);
router.patch("/:id", addressController.updateAddress);

router.delete("/:id", addressController.deleteAddress);

module.exports = router;
