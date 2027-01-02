const express = require("express");
const {
  createSubShelf,
  getSubShelves,
  getSubShelf,
  updateSubShelf,
  deleteSubShelf,
  getSubShelfOptions,
  addProduct,
  getSubShelfProducts,
  updateSellingPrice,
  sellProduct,
} = require("../controllers/subShelfs.js");
const authMiddleware = require("../middlewares/auth");
const uploadImage = require("../middlewares/uploadImage");

const router = express.Router();

const SHELF_PATH = "/:storeId/:warehouseId/:shelfId";
const SUB_SHELF_PATH = `${SHELF_PATH}/:subShelfId`;
const PRODUCTS_PATH = `${SUB_SHELF_PATH}/products`;
const PRODUCT_PATH = `${PRODUCTS_PATH}/:productId`;

router.use(authMiddleware);

router.get("/options", getSubShelfOptions);

router.post(SHELF_PATH, uploadImage("image"), createSubShelf);
router.get(SHELF_PATH, getSubShelves);

router.get(SUB_SHELF_PATH, getSubShelf);
router.patch(SUB_SHELF_PATH, uploadImage("image"), updateSubShelf);
router.delete(SUB_SHELF_PATH, deleteSubShelf);

router.post(PRODUCTS_PATH, uploadImage("image"), addProduct);
router.get(PRODUCTS_PATH, getSubShelfProducts);
router.patch(`${PRODUCT_PATH}/selling-price`, updateSellingPrice);
router.post(`${PRODUCT_PATH}/sell`, sellProduct);

module.exports = router;