const Sale = require("../models/Sale");
const { SALE_LIMITS } = require("../constants/sale");
const {
  validateStoreAccess,
  toOptionalNumber,
  validateOptionalText,
  validatePrice,
  validateUnit,
  validateSale,
  runModelAction,
  sendError,
} = require("../utils/controllerHelpers");

const getSellingPrice = ({ sellingPrice, price }) => sellingPrice ?? price;

const validateItem = (item) => {
  if (!item || typeof item !== "object") {
    return "Invalid item";
  }

  if (typeof item.productName !== "string" || !item.productName.trim()) {
    return "Product name is required";
  }

  return (
    validateSale({ quantity: item.quantity }) ||
    validateUnit(item.unit) ||
    validatePrice(getSellingPrice(item), "Selling price") ||
    (toOptionalNumber(item.costPrice) === undefined
      ? null
      : validatePrice(item.costPrice, "Cost price")) ||
    validateOptionalText(item.currency, "Currency") ||
    validateOptionalText(item.image, "Image")
  );
};

const validateItems = (items) => {
  if (!Array.isArray(items) || items.length === 0) {
    return "At least one item is required";
  }

  if (items.length > SALE_LIMITS.maxItemsPerSale) {
    return `A sale cannot have more than ${SALE_LIMITS.maxItemsPerSale} items`;
  }

  for (const [index, item] of items.entries()) {
    const error = validateItem(item);

    if (error) {
      return `Item ${index + 1}: ${error}`;
    }
  }

  return null;
};

const cleanItem = (item, storeCurrency) => ({
  productId: item.productId ? String(item.productId) : null,
  productName: item.productName.trim(),
  sku: item.sku ? String(item.sku).trim() : null,
  image: item.image?.trim() || null,
  warehouseId: item.warehouseId,
  warehouseName: item.warehouseName,
  shelfId: item.shelfId,
  shelfName: item.shelfName,
  subShelfId: item.subShelfId,
  subShelfName: item.subShelfName,
  boxId: item.boxId,
  boxName: item.boxName,
  level: item.level,
  quantity: Number(item.quantity),
  unit: item.unit || undefined,
  price: Number(getSellingPrice(item)),
  costPrice: toOptionalNumber(item.costPrice),
  currency: (item.currency?.trim() || storeCurrency || "").toUpperCase(),
});

const createSale = async (req, res) => {
  try {
    const { storeId } = req.params;
    const { items, soldAt } = req.body ?? {};

    const access = await validateStoreAccess(req.user.id, storeId);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const itemsError = validateItems(items);

    if (itemsError) {
      return res.status(400).json({ error: itemsError });
    }

    if (soldAt && Number.isNaN(new Date(soldAt).getTime())) {
      return res.status(400).json({ error: "Invalid sale date" });
    }

    const sale = await runModelAction(() =>
      Sale.createSale({
        storeId,
        items: items.map((item) => cleanItem(item, access.store.currency)),
        soldBy: String(req.user.id),
        soldAt,
      })
    );

    return res.status(201).json({
      success: true,
      message: "Sale recorded successfully",
      sale,
    });
  } catch (err) {
    return sendError(res, err, "record sale");
  }
};

const getSales = async (req, res) => {
  try {
    const { storeId } = req.params;
    const limit = Number(req.query.limit ?? SALE_LIMITS.defaultSales);

    if (!Number.isInteger(limit) || limit < 1 || limit > SALE_LIMITS.maxSales) {
      return res.status(400).json({
        error: `Limit must be a whole number from 1 to ${SALE_LIMITS.maxSales}`,
      });
    }

    const access = await validateStoreAccess(req.user.id, storeId);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const sales = await Sale.getSales(storeId, limit);

    return res.status(200).json({
      success: true,
      count: sales.length,
      sales,
    });
  } catch (err) {
    return sendError(res, err, "get sales");
  }
};

module.exports = {
  createSale,
  getSales,
};