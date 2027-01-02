const express = require("express");
const {
  createWarehouse,
  getWarehouses,
  getWarehouse,
  updateWarehouse,
  deleteWarehouse,
  getWarehouseOptions,
} = require("../controllers/warehouse.js");
const authMiddleware = require("../middlewares/auth");
const uploadImage = require("../middlewares/uploadImage");

const router = express.Router();

router.use(authMiddleware);

router.get("/options", getWarehouseOptions);

router.post("/", uploadImage("image"), createWarehouse);
router.get("/:storeId", getWarehouses);
router.get("/:storeId/:warehouseId", getWarehouse);
router.patch(
  "/:storeId/:warehouseId",
  uploadImage("image"),
  updateWarehouse
);
router.delete("/:storeId/:warehouseId", deleteWarehouse);

module.exports = router;