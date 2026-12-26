const { db } = require("../firebase/index.js");
const {
  WAREHOUSE_SHELF_OPTIONS,
  STORAGE_LIMITS,
  UNITS,
} = require("../constants/storage");

const getWarehousesRef = (storeId) => {
  return db
    .collection("stores")
    .doc(String(storeId))
    .collection("warehouses");
};

// Returns only these fields, so older documents that still hold
// address, limits or imageUrl come back in the same shape.
const toWarehouse = (id, data) => {
  return {
    id,
    storeId: data.storeId,
    name: data.name,
    description: data.description ?? null,
    image: (data.image === undefined ? data.imageUrl : data.image) ?? null,
    shelfCapacity: data.shelfCapacity,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
};

exports.createWarehouse = async ({
  storeId,
  name,
  description,
  image,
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
    image: image || null,

    shelfCapacity,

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
    image,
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

  if (image !== undefined) {
    updates.image = image;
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
