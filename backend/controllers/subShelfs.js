const SubShelf = require("../models/SubShelf");
const Shelf = require("../models/Shelf");
const { logStockMovement } = require("../models/StockMovement");
const { STORAGE_LIMITS, DEFAULT_UNIT } = require("../constants/storage");
const { deleteImageByUrl } = require("../utils/cloudinaryImage");
const {
  validateStoreAccess,
  toOptionalNumber,
  cleanOptionalText,
  validateName,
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

const MAX_PRODUCTS_PER_SUB_SHELF =
  STORAGE_LIMITS.maxBoxesPerSubShelf * STORAGE_LIMITS.maxProductsPerBox;

const getSubShelfFolder = ({ storeId, warehouseId, shelfId }) =>
  `stores/${storeId}/warehouses/${warehouseId}/shelves/${shelfId}/subShelves`;

const validateSubShelfAccess = async (
  userId,
  { storeId, warehouseId, shelfId, subShelfId }
) => {
  const access = await validateStoreAccess(userId, storeId);

  if (!access.valid) {
    return access;
  }

  const subShelf = await SubShelf.getSubShelf(
    storeId,
    warehouseId,
    shelfId,
    subShelfId
  );

  if (!subShelf) {
    return { valid: false, status: 404, error: "Sub-shelf not found" };
  }

  return { valid: true, subShelf };
};

const createSubShelf = async (req, res) => {
  let uploadedImage;

  try {
    const { storeId, warehouseId, shelfId } = req.params;
    const { name, description, image, capacity, unit } = req.body ?? {};

    const access = await validateStoreAccess(req.user.id, storeId);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const validationError =
      validateName(name, "Sub-shelf name") ||
      validateDescription(description) ||
      validateImageField(image) ||
      validateCapacity(capacity) ||
      validateUnit(unit);

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    if (req.file) {
      uploadedImage = await uploadImage(
        getSubShelfFolder(req.params),
        req.file
      );
    }

    const subShelf = await runModelAction(() =>
      SubShelf.createSubShelf({
        storeId,
        warehouseId,
        shelfId,
        name: name.trim(),
        description: cleanOptionalText(description),
        image: uploadedImage,
        capacity: toOptionalNumber(capacity),
        unit: unit || undefined,
      })
    );

    return res.status(201).json({
      success: true,
      message: "Sub-shelf created successfully",
      subShelf,
    });
  } catch (err) {
    await deleteImageByUrl(getSubShelfFolder(req.params), uploadedImage);

    return sendError(res, err, "create sub-shelf");
  }
};

const getSubShelves = async (req, res) => {
  try {
    const { storeId, warehouseId, shelfId } = req.params;

    const access = await validateStoreAccess(req.user.id, storeId);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const shelf = await Shelf.getShelf(storeId, warehouseId, shelfId);

    if (!shelf) {
      return res.status(404).json({ error: "Shelf not found" });
    }

    const subShelves = await SubShelf.getSubShelves(
      storeId,
      warehouseId,
      shelfId
    );

    const maxSubShelves =
      shelf.maxSubShelves || STORAGE_LIMITS.maxSubShelvesPerShelf;

    return res.status(200).json({
      success: true,
      count: subShelves.length,
      maxSubShelves,
      availableSubShelves: Math.max(0, maxSubShelves - subShelves.length),
      maxBoxesPerSubShelf: STORAGE_LIMITS.maxBoxesPerSubShelf,
      maxProductsPerSubShelf: MAX_PRODUCTS_PER_SUB_SHELF,
      subShelves,
    });
  } catch (err) {
    return sendError(res, err, "get sub-shelves");
  }
};

const getSubShelf = async (req, res) => {
  try {
    const access = await validateSubShelfAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    return res.status(200).json({
      success: true,
      subShelf: access.subShelf,
    });
  } catch (err) {
    return sendError(res, err, "get sub-shelf");
  }
};

const updateSubShelf = async (req, res) => {
  let uploadedImage;

  try {
    const { storeId, warehouseId, shelfId, subShelfId } = req.params;
    const { name, description, image, removeImage, capacity } = req.body ?? {};

    const access = await validateSubShelfAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const validationError =
      (name === undefined ? null : validateName(name, "Sub-shelf name")) ||
      validateDescription(description) ||
      validateImageField(image) ||
      validateCapacity(capacity);

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    let newImage;

    if (req.file) {
      uploadedImage = await uploadImage(
        getSubShelfFolder(req.params),
        req.file
      );
      newImage = uploadedImage;
    } else if (String(removeImage) === "true") {
      newImage = null;
    }

    const subShelf = await runModelAction(() =>
      SubShelf.updateSubShelf(storeId, warehouseId, shelfId, subShelfId, {
        name: name?.trim(),
        description: cleanOptionalText(description),
        image: newImage,
        capacity: toOptionalNumber(capacity),
      })
    );

    if (!subShelf) {
      await deleteImageByUrl(getSubShelfFolder(req.params), uploadedImage);

      return res.status(404).json({ error: "Sub-shelf not found" });
    }

    uploadedImage = undefined;

    if (newImage !== undefined) {
      await deleteImageByUrl(
        getSubShelfFolder(req.params),
        access.subShelf.image
      );
    }

    return res.status(200).json({
      success: true,
      message: "Sub-shelf updated successfully",
      subShelf,
    });
  } catch (err) {
    await deleteImageByUrl(getSubShelfFolder(req.params), uploadedImage);

    return sendError(res, err, "update sub-shelf");
  }
};

const deleteSubShelf = async (req, res) => {
  try {
    const { storeId, warehouseId, shelfId, subShelfId } = req.params;

    const access = await validateSubShelfAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const deleted = await runModelAction(() =>
      SubShelf.deleteSubShelf(storeId, warehouseId, shelfId, subShelfId)
    );

    if (!deleted) {
      return res.status(404).json({ error: "Sub-shelf not found" });
    }

    await deleteImageByUrl(
      getSubShelfFolder(req.params),
      access.subShelf.image
    );

    return res.status(200).json({
      success: true,
      message: "Sub-shelf and all boxes/products inside it deleted successfully",
    });
  } catch (err) {
    return sendError(res, err, "delete sub-shelf");
  }
};

const getSubShelfOptions = (req, res) => {
  return res.status(200).json({
    success: true,
    maxSubShelvesPerShelf: STORAGE_LIMITS.maxSubShelvesPerShelf,
    maxBoxesPerSubShelf: STORAGE_LIMITS.maxBoxesPerSubShelf,
    maxProductsPerSubShelf: MAX_PRODUCTS_PER_SUB_SHELF,
    productsPerBox: STORAGE_LIMITS.maxProductsPerBox,
    defaultUnit: DEFAULT_UNIT,
    units: getUnitOptions(),
  });
};

const addProduct = async (req, res) => {
  let uploadedImage;

  try {
    const { storeId, warehouseId, shelfId, subShelfId } = req.params;
    const body = req.body ?? {};

    const validationError =
      validateName(body.name, "Product name") || validateProductStock(body);

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const access = await validateSubShelfAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    if (req.file) {
      uploadedImage = await uploadImage(getProductFolder(req.params), req.file);
    }

    const product = await runModelAction(() =>
      SubShelf.addProduct(storeId, warehouseId, shelfId, subShelfId, {
        name: body.name.trim(),
        ...cleanProductStock(body, uploadedImage),
      })
    );

    if (!product) {
      await deleteImageByUrl(getProductFolder(req.params), uploadedImage);

      return res.status(404).json({ error: "Sub-shelf not found" });
    }

    uploadedImage = undefined;

    try {
      await logStockMovement(null, {
        storeId,
        warehouseId,
        shelfId,
        subShelfId,
        level: "subShelf",
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        price: product.price,
        quantity: product.quantity,
        unit: product.unit,
        now: product.createdAt,
      });
    } catch (err) {
      console.error("Log stock movement error:", err);
    }
    await notifyProductAdded(req.params, product);
    return res.status(201).json({
      success: true,
      message: "Product added to sub-shelf successfully",
      product,
    });
  } catch (err) {
    await deleteImageByUrl(getProductFolder(req.params), uploadedImage);

    return sendError(res, err, "add product to sub-shelf");
  }
};

const getSubShelfProducts = async (req, res) => {
  try {
    const { storeId, warehouseId, shelfId, subShelfId } = req.params;

    const access = await validateSubShelfAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const products = await SubShelf.getProducts(
      storeId,
      warehouseId,
      shelfId,
      subShelfId
    );

    return res.status(200).json({
      success: true,
      count: products.length,
      capacity: access.subShelf.capacity,
      productQuantity: access.subShelf.productQuantity,
      products,
    });
  } catch (err) {
    return sendError(res, err, "get sub-shelf products");
  }
};

const updateSellingPrice = async (req, res) => {
  try {
    const { storeId, warehouseId, shelfId, subShelfId, productId } = req.params;
    const { sellingPrice } = req.body ?? {};

    const validationError = validatePrice(sellingPrice, "Selling price");

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const access = await validateSubShelfAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const product = await runModelAction(() =>
      SubShelf.updateSellingPrice(
        storeId,
        warehouseId,
        shelfId,
        subShelfId,
        productId,
        Number(sellingPrice)
      )
    );

    if (!product) {
      return res.status(404).json({
        error: "Product not found on this sub-shelf",
      });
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

const sellProduct = async (req, res) => {
  try {
    const { storeId, warehouseId, shelfId, subShelfId, productId } = req.params;
    const { quantity, sellingPrice } = req.body ?? {};

    const validationError = validateSale({ quantity, sellingPrice });

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const access = await validateSubShelfAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const result = await runModelAction(() =>
      SubShelf.sellProduct(
        storeId,
        warehouseId,
        shelfId,
        subShelfId,
        productId,
        Number(quantity),
        toOptionalNumber(sellingPrice)
      )
    );
    await notifyProductSold(req.params, result);
    return res.status(200).json({
      success: true,
      message: result.deleted
        ? "Product sold out and removed from sub-shelf"
        : "Product sold successfully",
      ...result,
    });
  } catch (err) {
    return sendError(res, err, "sell product from sub-shelf");
  }
};

module.exports = {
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
};