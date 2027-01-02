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
const uploadImage = require("../middlewares/uploads");

const router = express.Router();

router.get("/options", getBusinessOptions);

router.post("/", createStore);
router.get("/", getMyStores);
router.get("/:storeId", getStore);
router.get("/:storeId/stats", getStoreStats);
router.patch("/:storeId", updateStore);
router.post("/:storeId/logo", uploadImage("logo"), uploadStoreLogo);
router.delete("/:storeId", deleteStore);

module.exports = router;