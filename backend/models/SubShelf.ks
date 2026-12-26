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

const getSubShelvesRef = (
  storeId,
  warehouseId,
  shelfId
) => {
  return getShelfRef(
    storeId,
    warehouseId,
    shelfId
  ).collection("subShelves");
};

const getSubShelfRef = (
  storeId,
  warehouseId,
  shelfId,
  subShelfId
) => {
  return getSubShelvesRef(
    storeId,
    warehouseId,
    shelfId
  ).doc(String(subShelfId));
};

const getProductsRef = (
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
  ).collection("products");
};

// Without a capacity, the sub-shelf gets an equal share of its shelf.
exports.createSubShelf = async ({
  storeId,
  warehouseId,
  shelfId,
  name,
  description,
  image,
  capacity,
  unit,
}) => {
  const shelfRef = getShelfRef(storeId, warehouseId, shelfId);
  const subShelvesRef = getSubShelvesRef(storeId, warehouseId, shelfId);
  const subShelfRef = subShelvesRef.doc();

  return await db.runTransaction(async (transaction) => {
    const shelfDoc = await transaction.get(shelfRef);

    if (!shelfDoc.exists) {
      throw new Error("Parent shelf not found");
    }

    const shelfData = shelfDoc.data();

    const maxSubShelves =
      shelfData.maxSubShelves || STORAGE_LIMITS.maxSubShelvesPerShelf;

    const existing = await transaction.get(subShelvesRef);

    if (existing.size >= maxSubShelves) {
      throw new Error(
        `Shelf has reached maximum of ${maxSubShelves} sub-shelves`
      );
    }

    const subShelfCapacity = getChildCapacity({
      capacity,
      unit,
      parentCapacity:
        Number(shelfData.capacity) || SHELF_OPTIONS.defaultCapacity,
      parentUnit: shelfData.unit || DEFAULT_UNIT,
      maxChildren: maxSubShelves,
    });

    const now = new Date();

    const subShelf = {
      id: subShelfRef.id,

      storeId: String(storeId),
      warehouseId: String(warehouseId),
      shelfId: String(shelfId),

      name,
      description: description || null,
      image: image || null,

      maxBoxes: STORAGE_LIMITS.maxBoxesPerSubShelf,
      boxCount: 0,

      unit: subShelfCapacity.unit,
      capacity: subShelfCapacity.capacity,
      productQuantity: 0,
      availableCapacity: subShelfCapacity.capacity,
      otherQuantities: {},

      createdAt: now,
      updatedAt: now,
    };

    transaction.set(subShelfRef, subShelf);

    return subShelf;
  });
};

exports.getSubShelves = async (
  storeId,
  warehouseId,
  shelfId
) => {
  const snapshot = await getSubShelvesRef(
    storeId,
    warehouseId,
    shelfId
  )
    .orderBy("createdAt", "desc")
    .get();

  return snapshot.docs.map((doc) => toLocation(doc.id, doc.data()));
};

exports.getSubShelf = async (
  storeId,
  warehouseId,
  shelfId,
  subShelfId
) => {
  const doc = await getSubShelfRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId
  ).get();

  if (!doc.exists) {
    return null;
  }

  return toLocation(doc.id, doc.data());
};

// The unit of a sub-shelf is set when it is created and cannot be changed.
exports.updateSubShelf = async (
  storeId,
  warehouseId,
  shelfId,
  subShelfId,
  {
    name,
    description,
    image,
    capacity,
  }
) => {
  const subShelfRef = getSubShelfRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId
  );

  return await db.runTransaction(async (transaction) => {
    const doc = await transaction.get(subShelfRef);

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
      Object.assign(
        updates,
        changeCapacity(doc.data(), capacity, "Sub-shelf")
      );
    }

    transaction.update(subShelfRef, updates);

    return toLocation(doc.id, { ...doc.data(), ...updates });
  });
};

// Deletes the sub-shelf with everything in it, and takes its stock off the
// parent shelf in the same step.
exports.deleteSubShelf = async (
  storeId,
  warehouseId,
  shelfId,
  subShelfId
) => {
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
    const subShelfDoc = await transaction.get(subShelfRef);

    if (!subShelfDoc.exists) {
      return false;
    }

    const shelfDoc = await transaction.get(shelfRef);

    if (shelfDoc.exists) {
      transaction.update(shelfRef, {
        ...removeContents(
          shelfDoc.data(),
          subShelfDoc.data(),
          SHELF_OPTIONS
        ),
        updatedAt: new Date(),
      });
    }

    transaction.delete(subShelfRef);

    return true;
  });

  if (!deleted) {
    return null;
  }

  // The products and boxes inside
  await db.recursiveDelete(subShelfRef);

  return {
    id: subShelfId,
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
    subShelfId
  ).doc();

  const productCurrency =
    parseCurrency(currency) || (await getStoreCurrency(storeId));

  return await db.runTransaction(async (transaction) => {
    const subShelfDoc = await transaction.get(subShelfRef);

    if (!subShelfDoc.exists) {
      return null;
    }

    const shelfDoc = await transaction.get(shelfRef);

    if (!shelfDoc.exists) {
      throw new Error("Parent shelf not found");
    }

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
    subShelfId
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
  productId,
  quantity,
  sellingPrice
) => {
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
    subShelfId
  ).doc(String(productId));

  return await db.runTransaction(async (transaction) => {
    const productDoc = await transaction.get(productRef);

    if (!productDoc.exists) {
      throw new Error("Product not found on this sub-shelf");
    }

    const subShelfDoc = await transaction.get(subShelfRef);

    if (!subShelfDoc.exists) {
      throw new Error("Sub-shelf not found");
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
      boxId: null,
      level: "subShelf",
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
  subShelfId
) => {
  const snapshot = await getProductsRef(
    storeId,
    warehouseId,
    shelfId,
    subShelfId
  )
    .orderBy("createdAt", "desc")
    .get();

  return snapshot.docs.map((doc) => toProduct(doc.id, doc.data()));
};
