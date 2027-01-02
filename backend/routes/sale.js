const express = require("express");
const {
  createSale,
  getSales,
} = require("../controllers/sale.js");
const authMiddleware = require("../middlewares/auth");

const router = express.Router();

router.use(authMiddleware);

router.post("/:storeId", createSale);
router.get("/:storeId", getSales);

module.exports = router;