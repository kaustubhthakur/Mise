const express = require("express");
const {
  createWarehouse,
  getWarehouses,
  getWarehouse,
  updateWarehouse,
  deleteWarehouse,
  getWarehouseOptions,
} = require("../controllers/warehouse.controller.js");
const { upload } = require("../middleware/upload");

const router = express.Router();

const uploadImage = (req, res, next) => {
  upload.single("image")(req, res, (err) => {
    if (!err) {
      return next();
    }

    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ error: "Image cannot be larger than 5 MB" });
    }

    return res.status(400).json({ error: err.message });
  });
};

router.get("/options", getWarehouseOptions);

router.post("/", uploadImage, createWarehouse);
router.get("/:storeId", getWarehouses);
router.get("/:storeId/:warehouseId", getWarehouse);
router.patch(
  "/:storeId/:warehouseId",
  uploadImage,
  updateWarehouse
);
router.delete("/:storeId/:warehouseId", deleteWarehouse);

module.exports = router;