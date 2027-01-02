const { db } = require("../firebase/index.js");
const { STORAGE_LIMITS, DEFAULT_UNIT } = require("../constants/storage");
const { toLocation, changeQuantity, removeContents } = require("../utils/stock");

const SHELF_OPTIONS = {
  label: "Shelf",
  defaultCapacity: STORAGE_LIMITS.maxProductsPerShelf,
};

const SUB_SHELF_OPTIONS = {
  label: "Sub-shelf",
  defaultCapacity:
    STORAGE_LIMITS.maxBoxesPerSubShelf * STORAGE_LIMITS.maxProductsPerBox,
};

const CHILD_COLLECTIONS = {
  shelves: ["products", "subShelves"],
  subShelves: ["products", "boxes"],
  boxes: ["products"],
  products: [],
};

const getWarehouseRef = (storeId, { warehouseId }) =>
  db
    .collection("stores")
    .doc(String(storeId))
    .collection("warehouses")
    .doc(String(warehouseId));

const getShelfRef = (storeId, location) =>
  getWarehouseRef(storeId, location)
    .collection("shelves")
    .doc(String(location.shelfId));

const getSubShelfRef = (storeId, location) =>
  getShelfRef(storeId, location)
    .collection("subShelves")
    .doc(String(location.subShelfId));

const getBoxRef = (storeId, location) =>
  getSubShelfRef(storeId, location)
    .collection("boxes")
    .doc(String(location.boxId));

const requireDoc = (doc, label) => {
  if (!doc.exists) {
    throw new Error(`${label} not found`);
  }

  return doc.data();
};

const addContents = (parentData, childData, options) => {
  const contents = [
    [childData.unit || DEFAULT_UNIT, Number(childData.productQuantity) || 0],
    ...Object.entries(childData.otherQuantities || {}),
  ];

  let updates = {};

  for (const [unit, quantity] of contents) {
    if (quantity > 0) {
      updates = {
        ...updates,
        ...changeQuantity(
          { ...parentData, ...updates },
          quantity,
          unit,
          { ...options, label: `Target ${options.label.toLowerCase()}` }
        ),
      };
    }
  }

  return updates;
};

const collectContents = async (
  transaction,
  fromRef,
  toRef,
  collectionName,
  location
) => {
  const groups = await Promise.all(
    CHILD_COLLECTIONS[collectionName].map(async (childName) => {
      const snapshot = await transaction.get(fromRef.collection(childName));

      const nested = await Promise.all(
        snapshot.docs.map(async (doc) => {
          const from = fromRef.collection(childName).doc(doc.id);
          const to = toRef.collection(childName).doc(doc.id);

          const contents = await collectContents(
            transaction,
            from,
            to,
            childName,
            location
          );

          return [{ from, to, data: { ...doc.data(), ...location } }, ...contents];
        })
      );

      return nested.flat();
    })
  );

  return groups.flat();
};

const writeMove = (transaction, docs) => {
  for (const { from, to, data } of docs) {
    transaction.set(to, data);
    transaction.delete(from);
  }
};

exports.moveShelf = async (storeId, from, to) => {
  const location = { warehouseId: String(to.warehouseId) };
  const fromRef = getShelfRef(storeId, from);
  const toRef = getShelfRef(storeId, { ...location, shelfId: from.shelfId });
  const targetWarehouseRef = getWarehouseRef(storeId, location);

  if (fromRef.path === toRef.path) {
    throw new Error("Shelf is already in this warehouse");
  }

  return await db.runTransaction(async (transaction) => {
    const [shelfDoc, warehouseDoc, targetShelves] = await Promise.all([
      transaction.get(fromRef),
      transaction.get(targetWarehouseRef),
      transaction.get(targetWarehouseRef.collection("shelves")),
    ]);

    const shelf = requireDoc(shelfDoc, "Shelf");
    const warehouse = requireDoc(warehouseDoc, "Target warehouse");

    if (targetShelves.size >= Number(warehouse.shelfCapacity || 0)) {
      throw new Error("Target warehouse has reached its maximum shelf capacity");
    }

    const contents = await collectContents(
      transaction,
      fromRef,
      toRef,
      "shelves",
      location
    );

    const movedShelf = { ...shelf, ...location, updatedAt: new Date() };

    writeMove(transaction, [
      { from: fromRef, to: toRef, data: movedShelf },
      ...contents,
    ]);

    return toLocation(shelfDoc.id, movedShelf);
  });
};

exports.moveSubShelf = async (storeId, from, to) => {
  const location = {
    warehouseId: String(to.warehouseId),
    shelfId: String(to.shelfId),
  };

  const fromRef = getSubShelfRef(storeId, from);
  const toRef = getSubShelfRef(storeId, {
    ...location,
    subShelfId: from.subShelfId,
  });
  const sourceShelfRef = getShelfRef(storeId, from);
  const targetShelfRef = getShelfRef(storeId, location);

  if (fromRef.path === toRef.path) {
    throw new Error("Sub-shelf is already on this shelf");
  }

  return await db.runTransaction(async (transaction) => {
    const [subShelfDoc, sourceShelfDoc, targetShelfDoc, targetSubShelves] =
      await Promise.all([
        transaction.get(fromRef),
        transaction.get(sourceShelfRef),
        transaction.get(targetShelfRef),
        transaction.get(targetShelfRef.collection("subShelves")),
      ]);

    const subShelf = requireDoc(subShelfDoc, "Sub-shelf");
    const sourceShelf = requireDoc(sourceShelfDoc, "Source shelf");
    const targetShelf = requireDoc(targetShelfDoc, "Target shelf");

    const maxSubShelves =
      targetShelf.maxSubShelves || STORAGE_LIMITS.maxSubShelvesPerShelf;

    if (targetSubShelves.size >= maxSubShelves) {
      throw new Error(
        `Target shelf has reached maximum of ${maxSubShelves} sub-shelves`
      );
    }

    const contents = await collectContents(
      transaction,
      fromRef,
      toRef,
      "subShelves",
      location
    );

    const now = new Date();
    const movedSubShelf = { ...subShelf, ...location, updatedAt: now };

    const sourceUpdates = removeContents(sourceShelf, subShelf, SHELF_OPTIONS);
    const targetUpdates = addContents(targetShelf, subShelf, SHELF_OPTIONS);

    writeMove(transaction, [
      { from: fromRef, to: toRef, data: movedSubShelf },
      ...contents,
    ]);

    transaction.update(sourceShelfRef, { ...sourceUpdates, updatedAt: now });
    transaction.update(targetShelfRef, { ...targetUpdates, updatedAt: now });

    return toLocation(subShelfDoc.id, movedSubShelf);
  });
};

exports.moveBox = async (storeId, from, to) => {
  const location = {
    warehouseId: String(to.warehouseId),
    shelfId: String(to.shelfId),
    subShelfId: String(to.subShelfId),
  };

  const fromRef = getBoxRef(storeId, from);
  const toRef = getBoxRef(storeId, { ...location, boxId: from.boxId });
  const sourceSubShelfRef = getSubShelfRef(storeId, from);
  const targetSubShelfRef = getSubShelfRef(storeId, location);
  const sourceShelfRef = getShelfRef(storeId, from);
  const targetShelfRef = getShelfRef(storeId, location);

  if (fromRef.path === toRef.path) {
    throw new Error("Box is already on this sub-shelf");
  }

  return await db.runTransaction(async (transaction) => {
    const [
      boxDoc,
      sourceSubShelfDoc,
      targetSubShelfDoc,
      sourceShelfDoc,
      targetShelfDoc,
      sourceBoxes,
      targetBoxes,
    ] = await Promise.all([
      transaction.get(fromRef),
      transaction.get(sourceSubShelfRef),
      transaction.get(targetSubShelfRef),
      transaction.get(sourceShelfRef),
      transaction.get(targetShelfRef),
      transaction.get(sourceSubShelfRef.collection("boxes")),
      transaction.get(targetSubShelfRef.collection("boxes")),
    ]);

    const box = requireDoc(boxDoc, "Box");
    const sourceSubShelf = requireDoc(sourceSubShelfDoc, "Source sub-shelf");
    const targetSubShelf = requireDoc(targetSubShelfDoc, "Target sub-shelf");
    const sourceShelf = requireDoc(sourceShelfDoc, "Source shelf");
    const targetShelf = requireDoc(targetShelfDoc, "Target shelf");

    const maxBoxes =
      targetSubShelf.maxBoxes || STORAGE_LIMITS.maxBoxesPerSubShelf;

    if (targetBoxes.size >= maxBoxes) {
      throw new Error(
        `Target sub-shelf has reached maximum of ${maxBoxes} boxes`
      );
    }

    const contents = await collectContents(
      transaction,
      fromRef,
      toRef,
      "boxes",
      location
    );

    const now = new Date();
    const movedBox = { ...box, ...location, updatedAt: now };

    const sourceUpdates = removeContents(
      sourceSubShelf,
      box,
      SUB_SHELF_OPTIONS
    );
    const targetUpdates = addContents(targetSubShelf, box, SUB_SHELF_OPTIONS);

    writeMove(transaction, [
      { from: fromRef, to: toRef, data: movedBox },
      ...contents,
    ]);

    transaction.update(sourceSubShelfRef, {
      ...sourceUpdates,
      boxCount: sourceBoxes.size - 1,
      updatedAt: now,
    });

    transaction.update(targetSubShelfRef, {
      ...targetUpdates,
      boxCount: targetBoxes.size + 1,
      updatedAt: now,
    });

    if (sourceShelfRef.path !== targetShelfRef.path) {
      transaction.update(sourceShelfRef, {
        ...removeContents(sourceShelf, box, SHELF_OPTIONS),
        updatedAt: now,
      });

      transaction.update(targetShelfRef, {
        ...addContents(targetShelf, box, SHELF_OPTIONS),
        updatedAt: now,
      });
    }

    return toLocation(boxDoc.id, movedBox);
  });
};