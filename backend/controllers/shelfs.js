const Shelf = require("../models/Shelf");
const Warehouse = require("../models/Warehouse");
const { logStockMovement } = require("../models/StockMovement");
const { STORAGE_LIMITS, DEFAULT_UNIT } = require("../constants/storage");
const { deleteImageByUrl } = require("../utils/cloudinaryImage");
const {
  notifyProductAdded,
  notifyProductSold,
} = require("../models/Notification");
const {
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
} = require("../utils/controllerHelpers");

const getShelfFolder = ({ storeId, warehouseId }) =>
  `stores/${storeId}/warehouses/${warehouseId}/shelves`;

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
      validateName(name, "Shelf name") ||
      validateDescription(description) ||
      validateImageField(image) ||
      validateCapacity(capacity) ||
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
      (name === undefined ? null : validateName(name, "Shelf name")) ||
      validateDescription(description) ||
      validateImageField(image) ||
      validateCapacity(capacity);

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
    units: getUnitOptions(),
  });
};

const addProductToShelf = async (req, res) => {
  let uploadedImage;

  try {
    const { storeId, warehouseId, shelfId } = req.params;
    const body = req.body ?? {};
    const { productId, name } = body;

    const validationError =
      validateProductId(productId) ||
      validateOptionalText(name, "Product name") ||
      validateProductStock(body);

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
        ...cleanProductStock(body, uploadedImage),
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
        quantity: Number(body.quantity),
        unit: product.unit,
        now: product.updatedAt,
      });
    } catch (err) {
      console.error("Log stock movement error:", err);
    }
    await notifyProductAdded(req.params, product);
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

    const validationError = validateSale({ quantity, sellingPrice });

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
    await notifyProductSold(req.params, result);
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