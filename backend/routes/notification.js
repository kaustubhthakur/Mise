const express = require("express");
const {
  getNotifications,
  markAsRead,
  markAllAsRead,
  setMinimumStock,
} = require("../controllers/notification.js");
const authMiddleware = require("../middlewares/auth");

const router = express.Router();

router.use(authMiddleware);

router.get("/:storeId", getNotifications);
router.patch("/:storeId/read-all", markAllAsRead);
router.patch("/:storeId/:notificationId/read", markAsRead);
router.put("/:storeId/minimum-stock", setMinimumStock);

module.exports = router;