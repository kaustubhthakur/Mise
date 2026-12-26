const { db } = require("../firebase/index.js");
const { recordSale } = require("./Sale");
const { STORAGE_LIMITS, DEFAULT_UNIT } = require("../constants/storage");
const { addQuantity, parseQuantity } = require("../utils/units");
const {
  toLocation,
  toProduct,
  getChildCapacity,
  changeCapacity,
  changeQuantity,
  removeContents,
  parsePrice,
  parseOptionalPrice,
  getUnitCost,
  parseCurrency,
  getStoreCurrency,
} = require("../utils/stock");

const SHELF_OPTIONS = {
  label: "Shelf",
  defaultCapacity: STORAGE_LIMITS.maxProductsPerShelf,
};

const SUB_SHELF_OPTIONS = {
  label: "Sub-shelf",
  defaultCapacity:
    STORAGE_LIMITS.maxBoxesPerSubShelf * STORAGE_LIMITS.maxProductsPerBox,
};

const BOX_OPTIONS = {
  label: "Box",
  defaultCapacity: STORAGE_LIMITS.maxProductsPerBox,
};

const getShelfRef = (
  storeId,
  warehouseId,
  shelfId
) => {
  return db
    .collection("stores")
    .doc(String(storeId))
    .collection("warehouses")
    .doc(String(warehouseId))
    .collection("shelves")
    .doc(String(shelfId));
};

const getSubShelfRef = (
  storeId,
  warehouseId,
  shelfId,
  subShelfId
) => {
  return getShelfRef(
    storeId,
    warehouseId,
    shelfId
  )
    .collection("subShelves")
    .doc(String(subShelfId));
};

const getBoxesRef = (
  storeId,
  warehouseId,
  shelfId,
  subShelfId
) => {
  return getSubShelfRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId
  ).collection("boxes");
};

const getBoxRef = (
  storeId,
  warehouseId,
  shelfId,
  subShelfId,
  boxId
) => {
  return getBoxesRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId
  ).doc(String(boxId));
};

const getProductsRef = (
  storeId,
  warehouseId,
  shelfId,
  subShelfId,
  boxId
) => {
  return getBoxRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId,
    boxId
  ).collection("products");
};

// Without a capacity, the box gets an equal share of its sub-shelf.
exports.createBox = async ({
  storeId,
  warehouseId,
  shelfId,
  subShelfId,
  name,
  description,
  image,
  capacity,
  unit,
}) => {
  if (!name || !name.trim()) {
    throw new Error("Box name is required");
  }

  const subShelfRef = getSubShelfRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId
  );

  const boxesRef = getBoxesRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId
  );

  const boxRef = boxesRef.doc();

  return await db.runTransaction(async (transaction) => {
    const subShelfDoc = await transaction.get(subShelfRef);

    if (!subShelfDoc.exists) {
      throw new Error("Parent sub-shelf not found");
    }

    const subShelfData = subShelfDoc.data();

    const maxBoxes =
      subShelfData.maxBoxes || STORAGE_LIMITS.maxBoxesPerSubShelf;

    const existing = await transaction.get(boxesRef);

    if (existing.size >= maxBoxes) {
      throw new Error(
        `Sub-shelf has reached maximum of ${maxBoxes} boxes`
      );
    }

    const boxCapacity = getChildCapacity({
      capacity,
      unit,
      parentCapacity:
        Number(subShelfData.capacity) || SUB_SHELF_OPTIONS.defaultCapacity,
      parentUnit: subShelfData.unit || DEFAULT_UNIT,
      maxChildren: maxBoxes,
    });

    const now = new Date();

    const box = {
      id: boxRef.id,

      storeId: String(storeId),
      warehouseId: String(warehouseId),
      shelfId: String(shelfId),
      subShelfId: String(subShelfId),

      name: name.trim(),
      description: description
        ? description.trim()
        : null,
      image: image || null,

      unit: boxCapacity.unit,
      capacity: boxCapacity.capacity,
      productQuantity: 0,
      availableCapacity: boxCapacity.capacity,
      otherQuantities: {},

      createdAt: now,
      updatedAt: now,
    };

    transaction.set(boxRef, box);

    transaction.update(subShelfRef, {
      boxCount: existing.size + 1,
      updatedAt: now,
    });

    return box;
  });
};

exports.getBoxes = async (
  storeId,
  warehouseId,
  shelfId,
  subShelfId
) => {
  const snapshot = await getBoxesRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId
  )
    .orderBy("createdAt", "desc")
    .get();

  return snapshot.docs.map((doc) => toLocation(doc.id, doc.data()));
};

exports.getBox = async (
  storeId,
  warehouseId,
  shelfId,
  subShelfId,
  boxId
) => {
  const doc = await getBoxRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId,
    boxId
  ).get();

  if (!doc.exists) {
    return null;
  }

  return toLocation(doc.id, doc.data());
};

// The unit of a box is set when it is created and cannot be changed.
exports.updateBox = async (
  storeId,
  warehouseId,
  shelfId,
  subShelfId,
  boxId,
  {
    name,
    description,
    image,
    capacity,
  }
) => {
  const boxRef = getBoxRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId,
    boxId
  );

  return await db.runTransaction(async (transaction) => {
    const doc = await transaction.get(boxRef);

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

    if (capacity !== undefined) {
      Object.assign(updates, changeCapacity(doc.data(), capacity, "Box"));
    }

    transaction.update(boxRef, updates);

    return toLocation(doc.id, { ...doc.data(), ...updates });
  });
};

// Deletes the box with its products, and takes its stock off the parent
// sub-shelf and shelf in the same step.
exports.deleteBox = async (
  storeId,
  warehouseId,
  shelfId,
  subShelfId,
  boxId
) => {
  const boxRef = getBoxRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId,
    boxId
  );

  const subShelfRef = getSubShelfRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId
  );

  const shelfRef = getShelfRef(
    storeId,
    warehouseId,
    shelfId
  );

  const deleted = await db.runTransaction(async (transaction) => {
    const boxDoc = await transaction.get(boxRef);

    if (!boxDoc.exists) {
      return false;
    }

    const subShelfDoc = await transaction.get(subShelfRef);
    const shelfDoc = await transaction.get(shelfRef);

    const boxes = await transaction.get(
      getBoxesRef(storeId, warehouseId, shelfId, subShelfId)
    );

    const now = new Date();

    if (subShelfDoc.exists) {
      transaction.update(subShelfRef, {
        ...removeContents(
          subShelfDoc.data(),
          boxDoc.data(),
          SUB_SHELF_OPTIONS
        ),
        boxCount: boxes.size - 1,
        updatedAt: now,
      });
    }

    if (shelfDoc.exists) {
      transaction.update(shelfRef, {
        ...removeContents(
          shelfDoc.data(),
          boxDoc.data(),
          SHELF_OPTIONS
        ),
        updatedAt: now,
      });
    }

    transaction.delete(boxRef);

    return true;
  });

  if (!deleted) {
    return null;
  }

  // The products inside
  await db.recursiveDelete(boxRef);

  return {
    id: boxId,
  };
};

// Buying: send totalCost, what was paid for the whole quantity (500 for 10 kg),
// or price, the cost of one unit (50 per kg). It is saved as price, per unit.
// Selling: sellingPrice is for one unit (100 per kg) and is optional.
// "logo" is still accepted for callers that have not moved to "image".
exports.addProduct = async (
  storeId,
  warehouseId,
  shelfId,
  subShelfId,
  boxId,
  {
    name,
    sku,
    image,
    logo,
    quantity,
    unit = DEFAULT_UNIT,
    totalCost,
    price,
    sellingPrice,
    currency,
  }
) => {
  const addedQuantity = parseQuantity(quantity, unit);

  const unitCost = getUnitCost({
    totalCost,
    price: price ?? (totalCost === undefined || totalCost === null ? 0 : null),
    quantity: addedQuantity,
  });

  const unitSellingPrice = parseOptionalPrice(sellingPrice, "Selling price");

  const boxRef = getBoxRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId,
    boxId
  );

  const subShelfRef = getSubShelfRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId
  );

  const shelfRef = getShelfRef(
    storeId,
    warehouseId,
    shelfId
  );

  const productRef = getProductsRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId,
    boxId
  ).doc();

  const productCurrency =
    parseCurrency(currency) || (await getStoreCurrency(storeId));

  return await db.runTransaction(async (transaction) => {
    const boxDoc = await transaction.get(boxRef);

    if (!boxDoc.exists) {
      return null;
    }

    const subShelfDoc = await transaction.get(subShelfRef);

    if (!subShelfDoc.exists) {
      throw new Error("Parent sub-shelf not found");
    }

    const shelfDoc = await transaction.get(shelfRef);

    if (!shelfDoc.exists) {
      throw new Error("Parent shelf not found");
    }

    const boxUpdates = changeQuantity(
      boxDoc.data(),
      addedQuantity,
      unit,
      BOX_OPTIONS
    );

    const subShelfUpdates = changeQuantity(
      subShelfDoc.data(),
      addedQuantity,
      unit,
      SUB_SHELF_OPTIONS
    );

    const shelfUpdates = changeQuantity(
      shelfDoc.data(),
      addedQuantity,
      unit,
      SHELF_OPTIONS
    );

    const now = new Date();

    const product = {
      id: productRef.id,

      storeId: String(storeId),
      warehouseId: String(warehouseId),
      shelfId: String(shelfId),
      subShelfId: String(subShelfId),
      boxId: String(boxId),

      name,
      sku: sku || null,
      image: image || logo || null,
      unit,
      price: unitCost, // buying/cost price per unit
      sellingPrice: unitSellingPrice,
      currency: productCurrency,
      quantity: addedQuantity,

      createdAt: now,
      updatedAt: now,
    };

    transaction.set(productRef, product);

    transaction.update(boxRef, {
      ...boxUpdates,
      updatedAt: now,
    });

    transaction.update(subShelfRef, {
      ...subShelfUpdates,
      updatedAt: now,
    });

    transaction.update(shelfRef, {
      ...shelfUpdates,
      updatedAt: now,
    });

    return product;
  });
};

// Changes the selling price without adding stock.
exports.updateSellingPrice = async (
  storeId,
  warehouseId,
  shelfId,
  subShelfId,
  boxId,
  productId,
  sellingPrice
) => {
  const updates = {
    sellingPrice: parsePrice(sellingPrice, "Selling price"),
    updatedAt: new Date(),
  };

  const productRef = getProductsRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId,
    boxId
  ).doc(String(productId));

  return await db.runTransaction(async (transaction) => {
    const doc = await transaction.get(productRef);

    if (!doc.exists) {
      return null;
    }

    transaction.update(productRef, updates);

    return toProduct(doc.id, { ...doc.data(), ...updates });
  });
};

// quantity and sellingPrice are in the unit the product is stored in.
// Without a sellingPrice, the one saved on the product is used.
exports.sellProduct = async (
  storeId,
  warehouseId,
  shelfId,
  subShelfId,
  boxId,
  productId,
  quantity,
  sellingPrice
) => {
  const boxRef = getBoxRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId,
    boxId
  );

  const subShelfRef = getSubShelfRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId
  );

  const shelfRef = getShelfRef(
    storeId,
    warehouseId,
    shelfId
  );

  const productRef = getProductsRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId,
    boxId
  ).doc(String(productId));

  return await db.runTransaction(async (transaction) => {
    const productDoc = await transaction.get(productRef);

    if (!productDoc.exists) {
      throw new Error("Product not found in this box");
    }

    const boxDoc = await transaction.get(boxRef);

    if (!boxDoc.exists) {
      throw new Error("Box not found");
    }

    const subShelfDoc = await transaction.get(subShelfRef);

    if (!subShelfDoc.exists) {
      throw new Error("Parent sub-shelf not found");
    }

    const shelfDoc = await transaction.get(shelfRef);

    if (!shelfDoc.exists) {
      throw new Error("Parent shelf not found");
    }

    const product = toProduct(productDoc.id, productDoc.data());
    const sellQuantity = parseQuantity(quantity, product.unit);
    const currentQuantity = Number(product.quantity) || 0;

    if (sellQuantity > currentQuantity) {
      throw new Error(
        `Only ${currentQuantity} ${product.unit} of this product available to sell`
      );
    }

    const unitSellingPrice = parsePrice(
      sellingPrice ?? product.sellingPrice,
      "Selling price"
    );

    const newProductQuantity = addQuantity(currentQuantity, -sellQuantity);
    const now = new Date();

    if (newProductQuantity === 0) {
      transaction.delete(productRef);
    } else {
      transaction.update(productRef, {
        quantity: newProductQuantity,
        updatedAt: now,
      });
    }

    transaction.update(boxRef, {
      ...changeQuantity(
        boxDoc.data(),
        -sellQuantity,
        product.unit,
        BOX_OPTIONS
      ),
      updatedAt: now,
    });

    transaction.update(subShelfRef, {
      ...changeQuantity(
        subShelfDoc.data(),
        -sellQuantity,
        product.unit,
        SUB_SHELF_OPTIONS
      ),
      updatedAt: now,
    });

    transaction.update(shelfRef, {
      ...changeQuantity(
        shelfDoc.data(),
        -sellQuantity,
        product.unit,
        SHELF_OPTIONS
      ),
      updatedAt: now,
    });

    const sale = recordSale(transaction, {
      storeId,
      warehouseId,
      shelfId,
      subShelfId,
      boxId,
      level: "box",
      productId: productRef.id,
      productName: product.name,
      sku: product.sku,
      image: product.image,
      unit: product.unit,
      currency: product.currency,
      costPrice: product.price,
      sellingPrice: unitSellingPrice,
      quantity: sellQuantity,
      boughtAt: product.createdAt,
      soldAt: now,
    });

    return {
      id: productRef.id,
      remainingQuantity: newProductQuantity,
      soldQuantity: sellQuantity,
      unit: product.unit,
      deleted: newProductQuantity === 0,
      profit: sale.items[0].profit,
      sale,
    };
  });
};

exports.getProducts = async (
  storeId,
  warehouseId,
  shelfId,
  subShelfId,
  boxId
) => {
  const snapshot = await getProductsRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId,
    boxId
  )
    .orderBy("createdAt", "desc")
    .get();

  return snapshot.docs.map((doc) => toProduct(doc.id, doc.data()));
};
