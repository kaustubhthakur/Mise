const Notification = require("../models/Notification");
const { NOTIFICATION_LIMITS } = require("../constants/notification");
const {
  validateStoreAccess,
  validateOptionalText,
  validatePrice,
  validateUnit,
  runModelAction,
  sendError,
} = require("../utils/controllerHelpers");

const getNotifications = async (req, res) => {
  try {
    const { storeId } = req.params;
    const limit = Number(req.query.limit ?? NOTIFICATION_LIMITS.defaultCount);

    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > NOTIFICATION_LIMITS.maxCount
    ) {
      return res.status(400).json({
        error: `Limit must be a whole number from 1 to ${NOTIFICATION_LIMITS.maxCount}`,
      });
    }

    const access = await validateStoreAccess(req.user.id, storeId);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const result = await Notification.getNotifications(storeId, limit);

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (err) {
    return sendError(res, err, "get notifications");
  }
};

const markAsRead = async (req, res) => {
  try {
    const { storeId, notificationId } = req.params;

    const access = await validateStoreAccess(req.user.id, storeId);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const notification = await Notification.markAsRead(storeId, notificationId);

    if (!notification) {
      return res.status(404).json({ error: "Notification not found" });
    }

    return res.status(200).json({
      success: true,
      notification,
    });
  } catch (err) {
    return sendError(res, err, "update notification");
  }
};

const markAllAsRead = async (req, res) => {
  try {
    const { storeId } = req.params;

    const access = await validateStoreAccess(req.user.id, storeId);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const count = await Notification.markAllAsRead(storeId);

    return res.status(200).json({
      success: true,
      count,
    });
  } catch (err) {
    return sendError(res, err, "update notifications");
  }
};

const setMinimumStock = async (req, res) => {
  try {
    const { storeId } = req.params;
    const { productName, sku, unit, minQuantity } = req.body ?? {};

    const validationError =
      validateOptionalText(productName, "Product name") ||
      validateUnit(unit) ||
      validatePrice(minQuantity, "Minimum quantity");

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const name = productName?.trim() || null;
    const cleanSku = String(sku ?? "").trim() || null;

    if (!name && !cleanSku) {
      return res.status(400).json({ error: "Product name or SKU is required" });
    }

    const access = await validateStoreAccess(req.user.id, storeId);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const minimum = await runModelAction(() =>
      Notification.setMinimumStock(storeId, {
        name,
        sku: cleanSku,
        unit: unit || undefined,
        minQuantity: Number(minQuantity),
      })
    );

    return res.status(200).json({
      success: true,
      message: "Minimum stock saved successfully",
      minimum,
    });
  } catch (err) {
    return sendError(res, err, "save minimum stock");
  }
};

module.exports = {
  getNotifications,
  markAsRead,
  markAllAsRead,
  setMinimumStock,
};