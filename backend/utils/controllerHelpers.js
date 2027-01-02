const Store = require("../models/Store");
const { SHELF_TEXT_LIMITS, UNITS } = require("../constants/storage");
const { uploadImageFile } = require("./cloudinaryImage");

const validateStoreAccess = async (userId, storeId) => {
  const store = await Store.getStoreById(storeId, userId);

  if (!store) {
    return {
      valid: false,
      status: 403,
      error: "You do not have access to this store",
    };
  }

  return { valid: true, store };
};

const isEmpty = (value) =>
  value === undefined || value === null || String(value).trim() === "";

const toOptionalNumber = (value) =>
  isEmpty(value) ? undefined : Number(value);

const cleanOptionalText = (value) =>
  value === undefined ? undefined : value?.trim() || null;

const validateName = (name, field) => {
  if (typeof name !== "string" || !name.trim()) {
    return `${field} is required`;
  }

  if (name.trim().length > SHELF_TEXT_LIMITS.name) {
    return `${field} cannot exceed ${SHELF_TEXT_LIMITS.name} characters`;
  }

  return null;
};

const validateOptionalText = (value, field, maxLength) => {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== "string") {
    return `${field} must be a string`;
  }

  if (maxLength && value.length > maxLength) {
    return `${field} cannot exceed ${maxLength} characters`;
  }

  return null;
};

const validateDescription = (description) =>
  validateOptionalText(
    description,
    "Description",
    SHELF_TEXT_LIMITS.description
  );

const validateImageField = (image) =>
  image ? "Image must be uploaded as a file" : null;

const validatePositiveNumber = (value, field) => {
  const number = Number(value);

  if (isEmpty(value) || !Number.isFinite(number) || number <= 0) {
    return `${field} must be a number greater than 0`;
  }

  return null;
};

const validateCapacity = (capacity) =>
  isEmpty(capacity) ? null : validatePositiveNumber(capacity, "Capacity");

const validatePrice = (value, field) => {
  const number = Number(value);

  if (isEmpty(value) || !Number.isFinite(number) || number < 0) {
    return `${field} must be a valid non-negative number`;
  }

  return null;
};

const validateOptionalPrice = (value, field) =>
  isEmpty(value) ? null : validatePrice(value, field);

const validateUnit = (unit) =>
  isEmpty(unit) || Object.hasOwn(UNITS, unit) ? null : "Invalid unit";

const validateSku = (sku) =>
  typeof sku === "number" ? null : validateOptionalText(sku, "SKU");

const validateCost = (totalCost, price) => {
  if (isEmpty(totalCost)) {
    return validatePrice(price, "Price");
  }

  if (!isEmpty(price)) {
    return "Send either totalCost or price, not both";
  }

  return validatePrice(totalCost, "Total cost");
};

const validateProductStock = ({
  sku,
  quantity,
  unit,
  totalCost,
  price,
  sellingPrice,
  currency,
  image,
  logo,
}) =>
  validateSku(sku) ||
  validateOptionalText(currency, "Currency") ||
  validateOptionalText(image, "Image") ||
  validateOptionalText(logo, "Logo") ||
  validatePositiveNumber(quantity, "Quantity") ||
  validateUnit(unit) ||
  validateCost(totalCost, price) ||
  validateOptionalPrice(sellingPrice, "Selling price");

const validateSale = ({ quantity, sellingPrice }) =>
  validatePositiveNumber(quantity, "Quantity") ||
  validateOptionalPrice(sellingPrice, "Selling price");

const cleanProductStock = (
  {
    sku,
    quantity,
    unit,
    totalCost,
    price,
    sellingPrice,
    currency,
    image,
    logo,
  },
  uploadedImage
) => ({
  sku: String(sku ?? "").trim() || undefined,
  quantity: Number(quantity),
  unit: unit || undefined,
  totalCost: toOptionalNumber(totalCost),
  price: toOptionalNumber(price),
  sellingPrice: toOptionalNumber(sellingPrice),
  currency: currency?.trim() || undefined,
  image: uploadedImage || image?.trim() || logo?.trim() || undefined,
});

const getUnitOptions = () =>
  Object.entries(UNITS).map(([value, { label, kind }]) => ({
    value,
    label,
    kind,
  }));

const getProductFolder = ({ storeId }) => `stores/${storeId}/products`;

const uploadImage = async (folder, file) => {
  try {
    return await uploadImageFile(folder, file);
  } catch (err) {
    if (err?.http_code === 400) {
      throw Object.assign(new Error("Invalid image file"), { status: 400 });
    }

    throw err;
  }
};

const getModelErrorStatus = (message) => {
  if (/not found/i.test(message)) {
    return 404;
  }

  return /must be|is required/i.test(message) ? 400 : 409;
};

const runModelAction = async (action) => {
  try {
    return await action();
  } catch (err) {
    if (err.constructor === Error && err.code === undefined) {
      err.status = getModelErrorStatus(err.message);
    }

    throw err;
  }
};

const sendError = (res, err, action) => {
  if (err?.status) {
    return res.status(err.status).json({ error: err.message });
  }

  console.error(`Failed to ${action}:`, err);

  return res.status(500).json({ error: `Failed to ${action}` });
};

module.exports = {
  validateStoreAccess,
  toOptionalNumber,
  cleanOptionalText,
  validateName,
  validateOptionalText,
  validateDescription,
  validateImageField,
  validateCapacity,
  validatePrice,
  validateUnit,
  validateProductStock,
  validateSale,
  cleanProductStock,
  getUnitOptions,
  getProductFolder,
  uploadImage,
  runModelAction,
  sendError,
};