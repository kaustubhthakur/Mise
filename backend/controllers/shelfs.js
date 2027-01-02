const Shelf = require("../models/Shelf");
const Store = require("../models/Store");
const Warehouse = require("../models/Warehouse");
const { logStockMovement } = require("../models/StockMovement");
const {
  STORAGE_LIMITS,
  SHELF_TEXT_LIMITS,
  DEFAULT_UNIT,
  UNITS,
} = require("../constants/storage");
const {
  uploadImageFile,
  deleteImageByUrl,
} = require("../utils/cloudinaryImage");

const getShelfFolder = ({ storeId, warehouseId }) =>
  `stores/${storeId}/warehouses/${warehouseId}/shelves`;

const getProductFolder = ({ storeId }) => `stores/${storeId}/products`;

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

const validateShelfAccess = async (
  userId,
  { storeId, warehouseId, shelfId }
) => {
  const access = await validateStoreAccess(userId, storeId);

  if (!access.valid) {
    return access;
  }

  const shelf = await Shelf.getShelf(storeId, warehouseId, shelfId);

  if (!shelf) {
    return { valid: false, status: 404, error: "Shelf not found" };
  }

  return { valid: true, shelf };
};

const isEmpty = (value) =>
  value === undefined || value === null || value === "";

const toOptionalNumber = (value) =>
  isEmpty(value) ? undefined : Number(value);

const cleanOptionalText = (value) =>
  value === undefined ? undefined : value?.trim() || null;

const validateName = (name) => {
  if (typeof name !== "string" || !name.trim()) {
    return "Shelf name is required";
  }

  if (name.trim().length > SHELF_TEXT_LIMITS.name) {
    return `Shelf name cannot exceed ${SHELF_TEXT_LIMITS.name} characters`;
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

const validateShelfImage = (image) =>
  image ? "Image must be uploaded as a file" : null;

const validatePositiveNumber = (value, field) => {
  const number = Number(value);

  if (isEmpty(value) || !Number.isFinite(number) || number <= 0) {
    return `${field} must be a number greater than 0`;
  }

  return null;
};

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

const validateProductId = (productId) => {
  const id = String(productId ?? "").trim();

  if (!id || ["undefined", "null"].includes(id.toLowerCase())) {
    return "Product ID is required";
  }

  if (id.includes("/")) {
    return "Product ID cannot contain /";
  }

  return null;
};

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

const runModelAction = async (action) => {
  try {
    return await action();
  } catch (err) {
    if (err.constructor === Error && err.code === undefined) {
      err.status = /not found/i.test(err.message) ? 404 : 409;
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

const createShelf = async (req, res) => {
  let uploadedImage;

  try {
    const userId = req.user.id;
    const { storeId, warehouseId } = req.params;
    const { name, description, image, capacity, unit } = req.body ?? {};

    const access = await validateStoreAccess(userId, storeId);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const validationError =
      validateName(name) ||
      validateDescription(description) ||
      validateShelfImage(image) ||
      (isEmpty(capacity)
        ? null
        : validatePositiveNumber(capacity, "Capacity")) ||
      validateUnit(unit);

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    if (req.file) {
      uploadedImage = await uploadImage(getShelfFolder(req.params), req.file);
    }

    const shelf = await runModelAction(() =>
      Shelf.createShelf({
        storeId,
        warehouseId,
        name: name.trim(),
        description: cleanOptionalText(description),
        image: uploadedImage,
        capacity: toOptionalNumber(capacity),
        unit: unit || undefined,
      })
    );

    return res.status(201).json({
      success: true,
      message: "Shelf created successfully",
      shelf,
    });
  } catch (err) {
    await deleteImageByUrl(getShelfFolder(req.params), uploadedImage);

    return sendError(res, err, "create shelf");
  }
};

const getShelves = async (req, res) => {
  try {
    const userId = req.user.id;
    const { storeId, warehouseId } = req.params;

    const access = await validateStoreAccess(userId, storeId);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const warehouse = await Warehouse.getWarehouse(storeId, warehouseId);

    if (!warehouse) {
      return res.status(404).json({ error: "Warehouse not found" });
    }

    const shelves = await Shelf.getShelves(storeId, warehouseId);

    return res.status(200).json({
      success: true,
      count: shelves.length,
      shelfCapacity: warehouse.shelfCapacity,
      availableShelves: Math.max(0, warehouse.shelfCapacity - shelves.length),
      shelves,
    });
  } catch (err) {
    return sendError(res, err, "get shelves");
  }
};

const getShelf = async (req, res) => {
  try {
    const access = await validateShelfAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    return res.status(200).json({
      success: true,
      shelf: access.shelf,
    });
  } catch (err) {
    return sendError(res, err, "get shelf");
  }
};

const updateShelf = async (req, res) => {
  let uploadedImage;

  try {
    const { storeId, warehouseId, shelfId } = req.params;
    const { name, description, image, removeImage, capacity } = req.body ?? {};

    const access = await validateShelfAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const validationError =
      (name === undefined ? null : validateName(name)) ||
      validateDescription(description) ||
      validateShelfImage(image) ||
      (isEmpty(capacity) ? null : validatePositiveNumber(capacity, "Capacity"));

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    let newImage;

    if (req.file) {
      uploadedImage = await uploadImage(getShelfFolder(req.params), req.file);
      newImage = uploadedImage;
    } else if (String(removeImage) === "true") {
      newImage = null;
    }

    const shelf = await runModelAction(() =>
      Shelf.updateShelf(storeId, warehouseId, shelfId, {
        name: name?.trim(),
        description: cleanOptionalText(description),
        image: newImage,
        capacity: toOptionalNumber(capacity),
      })
    );

    if (!shelf) {
      await deleteImageByUrl(getShelfFolder(req.params), uploadedImage);

      return res.status(404).json({ error: "Shelf not found" });
    }

    uploadedImage = undefined;

    if (newImage !== undefined) {
      await deleteImageByUrl(getShelfFolder(req.params), access.shelf.image);
    }

    return res.status(200).json({
      success: true,
      message: "Shelf updated successfully",
      shelf,
    });
  } catch (err) {
    await deleteImageByUrl(getShelfFolder(req.params), uploadedImage);

    return sendError(res, err, "update shelf");
  }
};

const deleteShelf = async (req, res) => {
  try {
    const { storeId, warehouseId, shelfId } = req.params;

    const access = await validateShelfAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    await Shelf.deleteShelf(storeId, warehouseId, shelfId);
    await deleteImageByUrl(getShelfFolder(req.params), access.shelf.image);

    return res.status(200).json({
      success: true,
      message: "Shelf and all data inside it deleted successfully",
    });
  } catch (err) {
    return sendError(res, err, "delete shelf");
  }
};

const getShelfOptions = (req, res) => {
  return res.status(200).json({
    success: true,
    maxSubShelves: STORAGE_LIMITS.maxSubShelvesPerShelf,
    maxProducts: STORAGE_LIMITS.maxProductsPerShelf,
    defaultUnit: DEFAULT_UNIT,
    units: Object.entries(UNITS).map(([value, { label, kind }]) => ({
      value,
      label,
      kind,
    })),
  });
};

const addProductToShelf = async (req, res) => {
  let uploadedImage;

  try {
    const { storeId, warehouseId, shelfId } = req.params;
    const {
      productId,
      name,
      sku,
      quantity,
      unit,
      totalCost,
      price,
      sellingPrice,
      currency,
      image,
      logo,
    } = req.body ?? {};

    const validationError =
      validateProductId(productId) ||
      validateOptionalText(name, "Product name") ||
      validateOptionalText(sku, "SKU") ||
      validateOptionalText(currency, "Currency") ||
      validateOptionalText(image, "Image") ||
      validateOptionalText(logo, "Logo") ||
      validatePositiveNumber(quantity, "Quantity") ||
      validateUnit(unit) ||
      (isEmpty(totalCost)
        ? validatePrice(price, "Price")
        : validatePrice(totalCost, "Total cost") ||
          validateOptionalPrice(price, "Price")) ||
      validateOptionalPrice(sellingPrice, "Selling price");

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const access = await validateShelfAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    if (req.file) {
      uploadedImage = await uploadImage(getProductFolder(req.params), req.file);
    }

    const product = await runModelAction(() =>
      Shelf.addProductToShelf({
        storeId,
        warehouseId,
        shelfId,
        productId: String(productId).trim(),
        name: name?.trim() || undefined,
        sku: sku?.trim() || undefined,
        quantity: Number(quantity),
        unit: unit || undefined,
        totalCost: toOptionalNumber(totalCost),
        price: toOptionalNumber(price),
        sellingPrice: toOptionalNumber(sellingPrice),
        currency: currency?.trim() || undefined,
        image: uploadedImage || image?.trim() || logo?.trim() || undefined,
      })
    );

    uploadedImage = undefined;

    try {
      await logStockMovement(null, {
        storeId,
        warehouseId,
        shelfId,
        subShelfId: null,
        level: "shelf",
        productId: product.id,
        productName: product.name || product.productId,
        sku: product.sku,
        price: product.price,
        quantity: Number(quantity),
        unit: product.unit,
        now: product.updatedAt,
      });
    } catch (err) {
      console.error("Log stock movement error:", err);
    }

    return res.status(201).json({
      success: true,
      message: "Product added to shelf successfully",
      product,
    });
  } catch (err) {
    await deleteImageByUrl(getProductFolder(req.params), uploadedImage);

    return sendError(res, err, "add product to shelf");
  }
};

const getShelfProducts = async (req, res) => {
  try {
    const { storeId, warehouseId, shelfId } = req.params;

    const access = await validateShelfAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const products = await Shelf.getShelfProducts(
      storeId,
      warehouseId,
      shelfId
    );

    return res.status(200).json({
      success: true,
      count: products.length,
      products,
    });
  } catch (err) {
    return sendError(res, err, "get shelf products");
  }
};

const getShelfProduct = async (req, res) => {
  try {
    const { storeId, warehouseId, shelfId, productId } = req.params;

    const access = await validateShelfAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const product = await Shelf.getShelfProduct(
      storeId,
      warehouseId,
      shelfId,
      productId
    );

    if (!product) {
      return res.status(404).json({ error: "Product not found on this shelf" });
    }

    return res.status(200).json({
      success: true,
      product,
    });
  } catch (err) {
    return sendError(res, err, "get shelf product");
  }
};

const updateSellingPrice = async (req, res) => {
  try {
    const { storeId, warehouseId, shelfId, productId } = req.params;
    const { sellingPrice } = req.body ?? {};

    const validationError = validatePrice(sellingPrice, "Selling price");

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const access = await validateShelfAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const product = await runModelAction(() =>
      Shelf.updateSellingPrice(
        storeId,
        warehouseId,
        shelfId,
        productId,
        Number(sellingPrice)
      )
    );

    if (!product) {
      return res.status(404).json({ error: "Product not found on this shelf" });
    }

    return res.status(200).json({
      success: true,
      message: "Selling price updated successfully",
      product,
    });
  } catch (err) {
    return sendError(res, err, "update selling price");
  }
};

const sellProductFromShelf = async (req, res) => {
  try {
    const { storeId, warehouseId, shelfId, productId } = req.params;
    const { quantity, sellingPrice } = req.body ?? {};

    const validationError =
      validatePositiveNumber(quantity, "Quantity") ||
      validateOptionalPrice(sellingPrice, "Selling price");

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const access = await validateShelfAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const result = await runModelAction(() =>
      Shelf.sellProductFromShelf({
        storeId,
        warehouseId,
        shelfId,
        productId,
        quantity: Number(quantity),
        sellingPrice: toOptionalNumber(sellingPrice),
      })
    );

    return res.status(200).json({
      success: true,
      message: result.deleted
        ? "Product sold out and removed from shelf"
        : "Product sold successfully",
      ...result,
    });
  } catch (err) {
    return sendError(res, err, "sell product from shelf");
  }
};

module.exports = {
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
};