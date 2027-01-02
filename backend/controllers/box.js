const Box = require("../models/Box");
const SubShelf = require("../models/SubShelf");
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

const getBoxFolder = ({ storeId, warehouseId, shelfId, subShelfId }) =>
  `stores/${storeId}/warehouses/${warehouseId}/shelves/${shelfId}/subShelves/${subShelfId}/boxes`;

const validateBoxAccess = async (
  userId,
  { storeId, warehouseId, shelfId, subShelfId, boxId }
) => {
  const access = await validateStoreAccess(userId, storeId);

  if (!access.valid) {
    return access;
  }

  const box = await Box.getBox(
    storeId,
    warehouseId,
    shelfId,
    subShelfId,
    boxId
  );

  if (!box) {
    return { valid: false, status: 404, error: "Box not found" };
  }

  return { valid: true, box };
};

const createBox = async (req, res) => {
  let uploadedImage;

  try {
    const { storeId, warehouseId, shelfId, subShelfId } = req.params;
    const { name, description, image, capacity, unit } = req.body ?? {};

    const access = await validateStoreAccess(req.user.id, storeId);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const validationError =
      validateName(name, "Box name") ||
      validateDescription(description) ||
      validateImageField(image) ||
      validateCapacity(capacity) ||
      validateUnit(unit);

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    if (req.file) {
      uploadedImage = await uploadImage(getBoxFolder(req.params), req.file);
    }

    const box = await runModelAction(() =>
      Box.createBox({
        storeId,
        warehouseId,
        shelfId,
        subShelfId,
        name: name.trim(),
        description: cleanOptionalText(description),
        image: uploadedImage,
        capacity: toOptionalNumber(capacity),
        unit: unit || undefined,
      })
    );

    return res.status(201).json({
      success: true,
      message: "Box created successfully",
      box,
    });
  } catch (err) {
    await deleteImageByUrl(getBoxFolder(req.params), uploadedImage);

    return sendError(res, err, "create box");
  }
};

const getBoxes = async (req, res) => {
  try {
    const { storeId, warehouseId, shelfId, subShelfId } = req.params;

    const access = await validateStoreAccess(req.user.id, storeId);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const subShelf = await SubShelf.getSubShelf(
      storeId,
      warehouseId,
      shelfId,
      subShelfId
    );

    if (!subShelf) {
      return res.status(404).json({ error: "Sub-shelf not found" });
    }

    const boxes = await Box.getBoxes(
      storeId,
      warehouseId,
      shelfId,
      subShelfId
    );

    const maxBoxes = subShelf.maxBoxes || STORAGE_LIMITS.maxBoxesPerSubShelf;

    return res.status(200).json({
      success: true,
      count: boxes.length,
      maxBoxes,
      availableBoxes: Math.max(0, maxBoxes - boxes.length),
      productsPerBox: STORAGE_LIMITS.maxProductsPerBox,
      boxes,
    });
  } catch (err) {
    return sendError(res, err, "get boxes");
  }
};

const getBox = async (req, res) => {
  try {
    const access = await validateBoxAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    return res.status(200).json({
      success: true,
      box: access.box,
    });
  } catch (err) {
    return sendError(res, err, "get box");
  }
};

const updateBox = async (req, res) => {
  let uploadedImage;

  try {
    const { storeId, warehouseId, shelfId, subShelfId, boxId } = req.params;
    const { name, description, image, removeImage, capacity } = req.body ?? {};

    const access = await validateBoxAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const validationError =
      (name === undefined ? null : validateName(name, "Box name")) ||
      validateDescription(description) ||
      validateImageField(image) ||
      validateCapacity(capacity);

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    let newImage;

    if (req.file) {
      uploadedImage = await uploadImage(getBoxFolder(req.params), req.file);
      newImage = uploadedImage;
    } else if (String(removeImage) === "true") {
      newImage = null;
    }

    const box = await runModelAction(() =>
      Box.updateBox(storeId, warehouseId, shelfId, subShelfId, boxId, {
        name: name?.trim(),
        description: cleanOptionalText(description),
        image: newImage,
        capacity: toOptionalNumber(capacity),
      })
    );

    if (!box) {
      await deleteImageByUrl(getBoxFolder(req.params), uploadedImage);

      return res.status(404).json({ error: "Box not found" });
    }

    uploadedImage = undefined;

    if (newImage !== undefined) {
      await deleteImageByUrl(getBoxFolder(req.params), access.box.image);
    }

    return res.status(200).json({
      success: true,
      message: "Box updated successfully",
      box,
    });
  } catch (err) {
    await deleteImageByUrl(getBoxFolder(req.params), uploadedImage);

    return sendError(res, err, "update box");
  }
};

const deleteBox = async (req, res) => {
  try {
    const { storeId, warehouseId, shelfId, subShelfId, boxId } = req.params;

    const access = await validateBoxAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const deleted = await runModelAction(() =>
      Box.deleteBox(storeId, warehouseId, shelfId, subShelfId, boxId)
    );

    if (!deleted) {
      return res.status(404).json({ error: "Box not found" });
    }

    await deleteImageByUrl(getBoxFolder(req.params), access.box.image);

    return res.status(200).json({
      success: true,
      message: "Box and all products inside it deleted successfully",
    });
  } catch (err) {
    return sendError(res, err, "delete box");
  }
};

const getBoxOptions = (req, res) => {
  return res.status(200).json({
    success: true,
    maxBoxesPerSubShelf: STORAGE_LIMITS.maxBoxesPerSubShelf,
    maxProductsPerBox: STORAGE_LIMITS.maxProductsPerBox,
    defaultUnit: DEFAULT_UNIT,
    units: getUnitOptions(),
  });
};

const addProduct = async (req, res) => {
  let uploadedImage;

  try {
    const { storeId, warehouseId, shelfId, subShelfId, boxId } = req.params;
    const body = req.body ?? {};

    const validationError =
      validateName(body.name, "Product name") || validateProductStock(body);

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const access = await validateBoxAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    if (req.file) {
      uploadedImage = await uploadImage(getProductFolder(req.params), req.file);
    }

    const product = await runModelAction(() =>
      Box.addProduct(storeId, warehouseId, shelfId, subShelfId, boxId, {
        name: body.name.trim(),
        ...cleanProductStock(body, uploadedImage),
      })
    );

    if (!product) {
      await deleteImageByUrl(getProductFolder(req.params), uploadedImage);

      return res.status(404).json({ error: "Box not found" });
    }

    uploadedImage = undefined;

    try {
      await logStockMovement(null, {
        storeId,
        warehouseId,
        shelfId,
        subShelfId,
        boxId,
        level: "box",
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
      message: "Product added to box successfully",
      product,
    });
  } catch (err) {
    await deleteImageByUrl(getProductFolder(req.params), uploadedImage);

    return sendError(res, err, "add product to box");
  }
};

const getBoxProducts = async (req, res) => {
  try {
    const { storeId, warehouseId, shelfId, subShelfId, boxId } = req.params;

    const access = await validateBoxAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const products = await Box.getProducts(
      storeId,
      warehouseId,
      shelfId,
      subShelfId,
      boxId
    );

    return res.status(200).json({
      success: true,
      count: products.length,
      capacity: access.box.capacity,
      productQuantity: access.box.productQuantity,
      products,
    });
  } catch (err) {
    return sendError(res, err, "get box products");
  }
};

const updateSellingPrice = async (req, res) => {
  try {
    const { storeId, warehouseId, shelfId, subShelfId, boxId, productId } =
      req.params;
    const { sellingPrice } = req.body ?? {};

    const validationError = validatePrice(sellingPrice, "Selling price");

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const access = await validateBoxAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const product = await runModelAction(() =>
      Box.updateSellingPrice(
        storeId,
        warehouseId,
        shelfId,
        subShelfId,
        boxId,
        productId,
        Number(sellingPrice)
      )
    );

    if (!product) {
      return res.status(404).json({
        error: "Product not found in this box",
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
    const { storeId, warehouseId, shelfId, subShelfId, boxId, productId } =
      req.params;
    const { quantity, sellingPrice } = req.body ?? {};

    const validationError = validateSale({ quantity, sellingPrice });

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const access = await validateBoxAccess(req.user.id, req.params);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const result = await runModelAction(() =>
      Box.sellProduct(
        storeId,
        warehouseId,
        shelfId,
        subShelfId,
        boxId,
        productId,
        Number(quantity),
        toOptionalNumber(sellingPrice)
      )
    );
    await notifyProductSold(req.params, result);
    return res.status(200).json({
      success: true,
      message: result.deleted
        ? "Product sold out and removed from box"
        : "Product sold successfully",
      ...result,
    });
  } catch (err) {
    return sendError(res, err, "sell product from box");
  }
};

module.exports = {
  createBox,
  getBoxes,
  getBox,
  updateBox,
  deleteBox,
  getBoxOptions,
  addProduct,
  getBoxProducts,
  updateSellingPrice,
  sellProduct,
};