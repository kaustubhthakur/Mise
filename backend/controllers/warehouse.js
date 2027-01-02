const Warehouse = require("../models/Warehouse");
const Store = require("../models/Store");
const {
  WAREHOUSE_SHELF_OPTIONS,
  WAREHOUSE_TEXT_LIMITS,
} = require("../constants/storage");
const {
  uploadWarehouseImage,
  deleteWarehouseImage,
} = require("../utils/warehouseImage");

const validateStoreAccess = async (userId, storeId) => {
  if (!storeId) {
    return {
      valid: false,
      status: 400,
      error: "Store ID is required",
    };
  }

  const store = await Store.getStoreById(storeId, userId);

  if (!store || String(store.id) !== String(storeId)) {
    return {
      valid: false,
      status: 403,
      error: "You do not have access to this store",
    };
  }

  return { valid: true, store };
};

const validateWarehouseName = (name) => {
  if (typeof name !== "string" || !name.trim()) {
    return "Warehouse name is required";
  }

  if (name.trim().length > WAREHOUSE_TEXT_LIMITS.name) {
    return `Warehouse name cannot exceed ${WAREHOUSE_TEXT_LIMITS.name} characters`;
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

  if (value.length > maxLength) {
    return `${field} cannot exceed ${maxLength} characters`;
  }

  return null;
};

const validateImage = (bodyImage) =>
  bodyImage ? "Image must be uploaded as a file" : null;

const cleanOptionalText = (value) => {
  if (value === undefined) {
    return undefined;
  }

  return value?.trim() || null;
};

const createWarehouse = async (req, res) => {
  let uploadedImage;

  try {
    const userId = req.user.id;
    const { storeId, name, description, image, shelfCapacity } = req.body ?? {};

    const access = await validateStoreAccess(userId, storeId);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const validationError =
      validateWarehouseName(name) ||
      validateOptionalText(
        description,
        "Description",
        WAREHOUSE_TEXT_LIMITS.description
      ) ||
      validateImage(image);

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    if (shelfCapacity === undefined) {
      return res.status(400).json({ error: "Shelf capacity is required" });
    }

    const capacity = Number(shelfCapacity);

    if (!WAREHOUSE_SHELF_OPTIONS.includes(capacity)) {
      return res.status(400).json({
        error: "Invalid warehouse shelf capacity",
        allowedValues: WAREHOUSE_SHELF_OPTIONS,
      });
    }

    if (req.file) {
      uploadedImage = await uploadWarehouseImage(storeId, req.file);
    }

    const warehouse = await Warehouse.createWarehouse({
      storeId: String(storeId),
      name: name.trim(),
      description: cleanOptionalText(description),
      image: uploadedImage ?? null,
      shelfCapacity: capacity,
    });

    return res.status(201).json({
      success: true,
      message: "Warehouse created successfully",
      warehouse,
    });
  } catch (err) {
    console.error("Create warehouse error:", err);
    await deleteWarehouseImage(req.body?.storeId, uploadedImage);

    if (err.http_code === 400) {
      return res.status(400).json({ error: "Invalid image file" });
    }

    return res.status(500).json({ error: "Failed to create warehouse" });
  }
};

const getWarehouses = async (req, res) => {
  try {
    const userId = req.user.id;
    const { storeId } = req.params;

    const access = await validateStoreAccess(userId, storeId);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const warehouses = await Warehouse.getWarehouses(String(storeId));

    return res.status(200).json({
      success: true,
      count: warehouses.length,
      warehouses,
    });
  } catch (err) {
    console.error("Get warehouses error:", err);

    return res.status(500).json({ error: "Failed to get warehouses" });
  }
};

const getWarehouse = async (req, res) => {
  try {
    const userId = req.user.id;
    const { storeId, warehouseId } = req.params;

    const access = await validateStoreAccess(userId, storeId);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const warehouse = await Warehouse.getWarehouse(
      String(storeId),
      String(warehouseId)
    );

    if (!warehouse) {
      return res.status(404).json({ error: "Warehouse not found" });
    }

    return res.status(200).json({
      success: true,
      warehouse,
    });
  } catch (err) {
    console.error("Get warehouse error:", err);

    return res.status(500).json({ error: "Failed to get warehouse" });
  }
};

const updateWarehouse = async (req, res) => {
  let uploadedImage;

  try {
    const userId = req.user.id;
    const { storeId, warehouseId } = req.params;
    const { name, description, image, removeImage, shelfCapacity } =
      req.body ?? {};

    const access = await validateStoreAccess(userId, storeId);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    if (shelfCapacity !== undefined) {
      return res.status(400).json({
        error: "Shelf capacity cannot be changed after creation",
      });
    }

    const validationError =
      (name !== undefined ? validateWarehouseName(name) : null) ||
      validateOptionalText(
        description,
        "Description",
        WAREHOUSE_TEXT_LIMITS.description
      ) ||
      validateImage(image);

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const existingWarehouse = await Warehouse.getWarehouse(
      String(storeId),
      String(warehouseId)
    );

    if (!existingWarehouse) {
      return res.status(404).json({ error: "Warehouse not found" });
    }

    let newImage;

    if (req.file) {
      uploadedImage = await uploadWarehouseImage(storeId, req.file);
      newImage = uploadedImage;
    } else if (String(removeImage) === "true") {
      newImage = null;
    }

    const warehouse = await Warehouse.updateWarehouse(
      String(storeId),
      String(warehouseId),
      {
        name: name?.trim(),
        description: cleanOptionalText(description),
        image: newImage,
      }
    );

    if (!warehouse) {
      await deleteWarehouseImage(storeId, uploadedImage);
      return res.status(404).json({ error: "Warehouse not found" });
    }

    uploadedImage = undefined;

    if (newImage !== undefined) {
      await deleteWarehouseImage(storeId, existingWarehouse.image);
    }

    return res.status(200).json({
      success: true,
      message: "Warehouse updated successfully",
      warehouse,
    });
  } catch (err) {
    console.error("Update warehouse error:", err);
    await deleteWarehouseImage(req.params.storeId, uploadedImage);

    if (err.http_code === 400) {
      return res.status(400).json({ error: "Invalid image file" });
    }

    return res.status(500).json({ error: "Failed to update warehouse" });
  }
};

const deleteWarehouse = async (req, res) => {
  try {
    const userId = req.user.id;
    const { storeId, warehouseId } = req.params;

    const access = await validateStoreAccess(userId, storeId);

    if (!access.valid) {
      return res.status(access.status).json({ error: access.error });
    }

    const existingWarehouse = await Warehouse.getWarehouse(
      String(storeId),
      String(warehouseId)
    );

    if (!existingWarehouse) {
      return res.status(404).json({ error: "Warehouse not found" });
    }

    await Warehouse.deleteWarehouse(String(storeId), String(warehouseId));
    await deleteWarehouseImage(storeId, existingWarehouse.image);

    return res.status(200).json({
      success: true,
      message: "Warehouse and all its storage hierarchy deleted successfully",
    });
  } catch (err) {
    console.error("Delete warehouse error:", err);

    return res.status(500).json({ error: "Failed to delete warehouse" });
  }
};

const getWarehouseOptions = (req, res) => {
  try {
    return res.status(200).json({
      success: true,
      ...Warehouse.getWarehouseOptions(),
    });
  } catch (err) {
    console.error("Get warehouse options error:", err);

    return res.status(500).json({ error: "Failed to get warehouse options" });
  }
};

module.exports = {
  createWarehouse,
  getWarehouses,
  getWarehouse,
  updateWarehouse,
  deleteWarehouse,
  getWarehouseOptions,
};