const { db } = require("../firebase/index.js");
const {
  WAREHOUSE_SHELF_OPTIONS,
  STORAGE_LIMITS,
  UNITS,
} = require("../constants/storage");
const { formatTotals } = require("../utils/storageCapacity");

const getWarehousesRef = (storeId) => {
  return db
    .collection("stores")
    .doc(String(storeId))
    .collection("warehouses");
};

const toWarehouse = (id, data) => {
  const { capacityTotals, ...warehouse } = data;

  return {
    ...warehouse,
    id,
    imageUrl: warehouse.imageUrl || null,
    totalCapacity: formatTotals(capacityTotals),
  };
};

exports.createWarehouse = async ({
  storeId,
  name,
  description,
  address,
  imageUrl,
  shelfCapacity,
}) => {
  if (!WAREHOUSE_SHELF_OPTIONS.includes(shelfCapacity)) {
    throw new Error("Invalid warehouse shelf capacity");
  }

  const warehouseRef = getWarehousesRef(storeId).doc();

  const warehouse = {
    id: warehouseRef.id,
    storeId: String(storeId),

    name,
    description: description || null,
    address: address || null,
    imageUrl: imageUrl || null,

    shelfCapacity,
    ...STORAGE_LIMITS,

    // Sum of everything inside, kept up to date by StorageLocation.js
    capacityTotals: {},

    createdAt: new Date(),
    updatedAt: new Date(),
  };

  await warehouseRef.set(warehouse);

  return toWarehouse(warehouseRef.id, warehouse);
};

exports.getWarehouses = async (storeId) => {
  const snapshot = await getWarehousesRef(storeId)
    .orderBy("createdAt", "desc")
    .get();

  return snapshot.docs.map((doc) => toWarehouse(doc.id, doc.data()));
};

exports.getWarehouse = async (
  storeId,
  warehouseId
) => {
  const doc = await getWarehousesRef(storeId)
    .doc(String(warehouseId))
    .get();

  if (!doc.exists) {
    return null;
  }

  return toWarehouse(doc.id, doc.data());
};

exports.updateWarehouse = async (
  storeId,
  warehouseId,
  {
    name,
    description,
    address,
    imageUrl,
  }
) => {
  const warehouseRef = getWarehousesRef(storeId)
    .doc(String(warehouseId));

  const doc = await warehouseRef.get();

  if (!doc.exists) {
    return null;
  }

  const updates = {
    updatedAt: new Date(),
  };

  if (name !== undefined) {
    updates.name = name;
  }

  if (description !== undefined) {
    updates.description = description;
  }

  if (address !== undefined) {
    updates.address = address;
  }

  if (imageUrl !== undefined) {
    updates.imageUrl = imageUrl;
  }

  await warehouseRef.update(updates);

  const updated = await warehouseRef.get();

  return toWarehouse(updated.id, updated.data());
};

exports.deleteWarehouse = async (
  storeId,
  warehouseId
) => {
  const warehouseRef = getWarehousesRef(storeId)
    .doc(String(warehouseId));

  const doc = await warehouseRef.get();

  if (!doc.exists) {
    return null;
  }

  await db.recursiveDelete(warehouseRef);

  return {
    id: warehouseId,
  };
};

exports.getWarehouseOptions = () => {
  return {
    shelfCapacityOptions: WAREHOUSE_SHELF_OPTIONS,
    ...STORAGE_LIMITS,
    units: Object.entries(UNITS).map(([value, { label, kind }]) => ({
      value,
      label,
      kind,
    })),
  };
};
