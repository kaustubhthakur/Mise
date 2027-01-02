const express = require("express");
const {
  createBox,
  getBoxes,
  getBox,
  updateBox,
  deleteBox,
  getBoxOptions,
  addProduct,
  getBoxProducts,
  updateSellingPrice,
  sellProduct,
} = require("../controllers/box.js");
const authMiddleware = require("../middlewares/auth");
const uploadImage = require("../middlewares/uploadImage");

const router = express.Router();

const SUB_SHELF_PATH = "/:storeId/:warehouseId/:shelfId/:subShelfId";
const BOX_PATH = `${SUB_SHELF_PATH}/:boxId`;
const PRODUCTS_PATH = `${BOX_PATH}/products`;
const PRODUCT_PATH = `${PRODUCTS_PATH}/:productId`;

router.use(authMiddleware);

router.get("/options", getBoxOptions);

router.post(SUB_SHELF_PATH, uploadImage("image"), createBox);
router.get(SUB_SHELF_PATH, getBoxes);

router.get(BOX_PATH, getBox);
router.patch(BOX_PATH, uploadImage("image"), updateBox);
router.delete(BOX_PATH, deleteBox);

router.post(PRODUCTS_PATH, uploadImage("image"), addProduct);
router.get(PRODUCTS_PATH, getBoxProducts);
router.patch(`${PRODUCT_PATH}/selling-price`, updateSellingPrice);
router.post(`${PRODUCT_PATH}/sell`, sellProduct);

module.exports = router;