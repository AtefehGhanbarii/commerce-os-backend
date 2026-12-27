const express = require("express");
const controller = require("../controllers/shipping-method.controller");
const { authenticateToken } = require("../middlewares/auth.middleware");
const { authorizeAdmin } = require("../middlewares/authorizeAdmin");

const router = express.Router();
router.get("/", controller.getActive);
router.get("/admin", authenticateToken, authorizeAdmin, controller.getAdmin);
router.post("/admin", authenticateToken, authorizeAdmin, controller.create);
router.patch("/admin/:id", authenticateToken, authorizeAdmin, controller.update);
router.delete("/admin/:id", authenticateToken, authorizeAdmin, controller.deactivate);
module.exports = router;
