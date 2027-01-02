const express = require("express");
const {
  createStore,
  getMyStores,
  getStore,
  updateStore,
  uploadStoreLogo,
  deleteStore,
  getBusinessOptions,
  getStoreStats,
} = require("../controllers/store.js");
const authMiddleware = require("../middlewares/auth");
const uploadImage = require("../middlewares/uploadImage");

const router = express.Router();

router.use(authMiddleware);

router.get("/options", getBusinessOptions);

router.post("/", createStore);
router.get("/", getMyStores);
router.get("/:storeId", getStore);
router.get("/:storeId/stats", getStoreStats);
router.patch("/:storeId", updateStore);
router.post("/:storeId/logo", uploadImage("logo"), uploadStoreLogo);
router.delete("/:storeId", deleteStore);

module.exports = router;