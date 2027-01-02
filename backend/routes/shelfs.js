const express = require("express");
const {
  createShelf,
  getShelves,
  getShelf,
  updateShelf,
  deleteShelf,
  getShelfOptions,
  addProductToShelf,
  getShelfProducts,
  getShelfProduct,
  updateSellingPrice,
  sellProductFromShelf,
} = require("../controllers/shelfs.js");
const authMiddleware = require("../middlewares/auth");
const uploadImage = require("../middlewares/uploadImage");

const router = express.Router();

const WAREHOUSE_PATH = "/:storeId/:warehouseId";
const SHELF_PATH = `${WAREHOUSE_PATH}/:shelfId`;
const PRODUCTS_PATH = `${SHELF_PATH}/products`;
const PRODUCT_PATH = `${PRODUCTS_PATH}/:productId`;

router.use(authMiddleware);

router.get("/options", getShelfOptions);

router.post(WAREHOUSE_PATH, uploadImage("image"), createShelf);
router.get(WAREHOUSE_PATH, getShelves);

router.get(SHELF_PATH, getShelf);
router.patch(SHELF_PATH, uploadImage("image"), updateShelf);
router.delete(SHELF_PATH, deleteShelf);

router.post(PRODUCTS_PATH, uploadImage("image"), addProductToShelf);
router.get(PRODUCTS_PATH, getShelfProducts);
router.get(PRODUCT_PATH, getShelfProduct);
router.patch(`${PRODUCT_PATH}/selling-price`, updateSellingPrice);
router.post(`${PRODUCT_PATH}/sell`, sellProductFromShelf);

module.exports = router;