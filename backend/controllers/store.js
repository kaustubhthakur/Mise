const Store = require("../models/Store");
const Warehouse = require("../models/Warehouse");
const { db } = require("../firebase/index.js");
const {
  BUSINESS_TYPES,
  BUSINESS_CATEGORIES,
  STORE_LOGO_FOLDER,
} = require("../constants/store");
const {
  uploadImageFile,
  deleteImageByUrl,
} = require("../utils/cloudinaryImage");
const { deleteWarehouseImage } = require("../utils/warehouseImage");

const isBlank = (value) => typeof value !== "string" || !value.trim();

const validateBusinessDetails = ({
  businessType,
  businessTypeCustom,
  businessCategory,
  businessCategoryCustom,
}) => {
  if (!businessType) {
    return "Business type is required";
  }

  if (!BUSINESS_TYPES.includes(businessType)) {
    return "Invalid business type";
  }

  if (businessType === "other" && isBlank(businessTypeCustom)) {
    return "Please specify your business type";
  }

  if (!businessCategory) {
    return "Business category is required";
  }

  if (!BUSINESS_CATEGORIES.includes(businessCategory)) {
    return "Invalid business category";
  }

  if (businessCategory === "other" && isBlank(businessCategoryCustom)) {
    return "Please specify your business category";
  }

  return null;
};

const cleanBusinessDetails = ({
  businessType,
  businessTypeCustom,
  businessCategory,
  businessCategoryCustom,
}) => ({
  businessType,
  businessTypeCustom:
    businessType === "other" ? businessTypeCustom.trim() : null,
  businessCategory,
  businessCategoryCustom:
    businessCategory === "other" ? businessCategoryCustom.trim() : null,
});

const pickStoreDetails = ({
  address,
  city,
  state,
  country,
  pincode,
  language,
  currency,
  timezone,
}) => ({
  address,
  city,
  state,
  country,
  pincode,
  language,
  currency,
  timezone,
});

const createStore = async (req, res) => {
  try {
    const userId = req.user.id;
    const body = req.body ?? {};

    const validationError = validateBusinessDetails(body);

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const store = await Store.createStore({
      userId,
      ...cleanBusinessDetails(body),
      ...pickStoreDetails(body),
    });

    return res.status(201).json({
      success: true,
      message: "Store created successfully",
      store,
    });
  } catch (err) {
    if (err.message === "Store name is required in user profile") {
      return res.status(400).json({
        error: "Add a store name to your profile first",
      });
    }

    if (err.message === "User not found") {
      return res.status(404).json({ error: "User not found" });
    }

    console.error("Create store error:", err);

    return res.status(500).json({ error: "Failed to create store" });
  }
};

const getMyStores = async (req, res) => {
  try {
    const userId = req.user.id;
    const stores = await Store.getStoresByUserId(userId);

    return res.status(200).json({
      success: true,
      count: stores.length,
      stores,
    });
  } catch (err) {
    console.error("Get stores error:", err);

    return res.status(500).json({ error: "Failed to get stores" });
  }
};

const getStore = async (req, res) => {
  try {
    const userId = req.user.id;
    const { storeId } = req.params;

    const store = await Store.getStoreById(storeId, userId);

    if (!store) {
      return res.status(404).json({ error: "Store not found" });
    }

    return res.status(200).json({
      success: true,
      store,
    });
  } catch (err) {
    console.error("Get store error:", err);

    return res.status(500).json({ error: "Failed to get store" });
  }
};

const updateStore = async (req, res) => {
  try {
    const userId = req.user.id;
    const { storeId } = req.params;
    const body = req.body ?? {};

    const existingStore = await Store.getStoreById(storeId, userId);

    if (!existingStore) {
      return res.status(404).json({ error: "Store not found" });
    }

    if (
      body.storeName !== undefined &&
      String(body.storeName).trim() !== existingStore.store_name
    ) {
      return res.status(400).json({
        error: "Store name cannot be changed here",
      });
    }

    const businessDetails = {
      businessType: body.businessType ?? existingStore.business_type,
      businessTypeCustom:
        body.businessTypeCustom ?? existingStore.business_type_custom,
      businessCategory:
        body.businessCategory ?? existingStore.business_category,
      businessCategoryCustom:
        body.businessCategoryCustom ?? existingStore.business_category_custom,
    };

    const validationError = validateBusinessDetails(businessDetails);

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const store = await Store.updateStore(storeId, userId, {
      ...cleanBusinessDetails(businessDetails),
      ...pickStoreDetails(body),
    });

    if (!store) {
      return res.status(404).json({ error: "Store not found" });
    }

    return res.status(200).json({
      success: true,
      message: "Store updated successfully",
      store,
    });
  } catch (err) {
    console.error("Update store error:", err);

    return res.status(500).json({ error: "Failed to update store" });
  }
};

const uploadStoreLogo = async (req, res) => {
  let uploadedLogo;

  try {
    const userId = req.user.id;
    const { storeId } = req.params;

    const existingStore = await Store.getStoreById(storeId, userId);

    if (!existingStore) {
      return res.status(404).json({ error: "Store not found" });
    }

    if (!req.file) {
      return res.status(400).json({ error: "No logo file was uploaded" });
    }

    uploadedLogo = await uploadImageFile(STORE_LOGO_FOLDER, req.file);

    const store = await Store.updateStoreLogo(storeId, userId, uploadedLogo);

    if (!store) {
      await deleteImageByUrl(STORE_LOGO_FOLDER, uploadedLogo);

      return res.status(404).json({ error: "Store not found" });
    }

    uploadedLogo = undefined;

    await deleteImageByUrl(STORE_LOGO_FOLDER, existingStore.logo_url);

    return res.status(200).json({
      success: true,
      message: "Logo uploaded successfully",
      store,
    });
  } catch (err) {
    console.error("Upload logo error:", err);
    await deleteImageByUrl(STORE_LOGO_FOLDER, uploadedLogo);

    if (err.http_code === 400) {
      return res.status(400).json({ error: "Invalid image file" });
    }

    return res.status(500).json({ error: "Failed to upload logo" });
  }
};

const deleteStore = async (req, res) => {
  try {
    const userId = req.user.id;
    const { storeId } = req.params;

    const existingStore = await Store.getStoreById(storeId, userId);

    if (!existingStore) {
      return res.status(404).json({ error: "Store not found" });
    }

    const warehouses = await Warehouse.getWarehouses(storeId);

    await db.recursiveDelete(db.collection("stores").doc(String(storeId)));

    const deleted = await Store.deleteStore(storeId, userId);

    await Promise.all([
      deleteImageByUrl(STORE_LOGO_FOLDER, existingStore.logo_url),
      ...warehouses.map(({ image }) => deleteWarehouseImage(storeId, image)),
    ]);

    if (!deleted) {
      return res.status(404).json({ error: "Store not found" });
    }

    return res.status(200).json({
      success: true,
      message: "Store and all associated data deleted successfully",
    });
  } catch (err) {
    console.error("Delete store error:", err);

    return res.status(500).json({ error: "Failed to delete store" });
  }
};

const getBusinessOptions = (req, res) => {
  return res.status(200).json({
    success: true,
    businessTypes: BUSINESS_TYPES,
    businessCategories: BUSINESS_CATEGORIES,
  });
};

const getStoreStats = async (req, res) => {
  try {
    const userId = req.user.id;
    const { storeId } = req.params;

    const existingStore = await Store.getStoreById(storeId, userId);

    if (!existingStore) {
      return res.status(404).json({ error: "Store not found" });
    }

    const stats = await Store.getStoreStats(storeId);

    return res.status(200).json({
      success: true,
      stats,
    });
  } catch (err) {
    console.error("Get store stats error:", err);

    return res.status(500).json({ error: "Failed to get store stats" });
  }
};

module.exports = {
  createStore,
  getMyStores,
  getStore,
  updateStore,
  uploadStoreLogo,
  deleteStore,
  getBusinessOptions,
  getStoreStats,
};