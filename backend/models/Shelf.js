const { db } = require("../firebase/index.js");
const { recordSale } = require("./Sale");
const { STORAGE_LIMITS, DEFAULT_UNIT } = require("../constants/storage");
const { getKind, addQuantity, parseQuantity } = require("../utils/units");
const {
  toLocation,
  toProduct,
  parseCapacity,
  changeCapacity,
  changeQuantity,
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

const getWarehouseRef = (storeId, warehouseId) => {
  return db
    .collection("stores")
    .doc(String(storeId))
    .collection("warehouses")
    .doc(String(warehouseId));
};

const getShelvesRef = (storeId, warehouseId) => {
  return getWarehouseRef(storeId, warehouseId).collection("shelves");
};

const getProductsRef = (storeId, warehouseId, shelfId) => {
  return getShelvesRef(storeId, warehouseId)
    .doc(String(shelfId))
    .collection("products");
};

exports.createShelf = async ({
  storeId,
  warehouseId,
  name,
  description,
  image,
  capacity = STORAGE_LIMITS.maxProductsPerShelf,
  unit = DEFAULT_UNIT,
}) => {
  getKind(unit); // throws if the unit is not supported

  const shelfCapacity = parseCapacity(capacity);
  const shelvesRef = getShelvesRef(storeId, warehouseId);
  const shelfRef = shelvesRef.doc();

  return await db.runTransaction(async (transaction) => {
    const warehouse = await transaction.get(
      getWarehouseRef(storeId, warehouseId)
    );

    if (!warehouse.exists) {
      throw new Error("Warehouse not found");
    }

    const existing = await transaction.get(shelvesRef);

    if (existing.size >= Number(warehouse.data().shelfCapacity || 0)) {
      throw new Error(
        "Warehouse has reached its maximum shelf capacity"
      );
    }

    const now = new Date();

    const shelf = {
      id: shelfRef.id,
      storeId: String(storeId),
      warehouseId: String(warehouseId),
      name,
      description: description || null,
      image: image || null,
      maxSubShelves: STORAGE_LIMITS.maxSubShelvesPerShelf,
      unit,
      capacity: shelfCapacity,
      productQuantity: 0,
      availableCapacity: shelfCapacity,
      otherQuantities: {},
      createdAt: now,
      updatedAt: now,
    };

    transaction.set(shelfRef, shelf);

    return shelf;
  });
};

exports.getShelves = async (storeId, warehouseId) => {
  const snapshot = await getShelvesRef(storeId, warehouseId)
    .orderBy("createdAt", "desc")
    .get();

  return snapshot.docs.map((doc) => toLocation(doc.id, doc.data()));
};

exports.getShelf = async (
  storeId,
  warehouseId,
  shelfId
) => {
  const doc = await getShelvesRef(storeId, warehouseId)
    .doc(String(shelfId))
    .get();

  if (!doc.exists) {
    return null;
  }

  return toLocation(doc.id, doc.data());
};

// The unit of a shelf is set when it is created and cannot be changed.
exports.updateShelf = async (
  storeId,
  warehouseId,
  shelfId,
  { name, description, image, capacity }
) => {
  const shelfRef = getShelvesRef(
    storeId,
    warehouseId
  ).doc(String(shelfId));

  return await db.runTransaction(async (transaction) => {
    const doc = await transaction.get(shelfRef);

    if (!doc.exists) {
      return null;
    }

    const shelfData = doc.data();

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
      Object.assign(updates, changeCapacity(shelfData, capacity, "Shelf"));
    }

    transaction.update(shelfRef, updates);

    return toLocation(doc.id, { ...shelfData, ...updates });
  });
};

exports.deleteShelf = async (
  storeId,
  warehouseId,
  shelfId
) => {
  const shelfRef = getShelvesRef(
    storeId,
    warehouseId
  ).doc(String(shelfId));

  const doc = await shelfRef.get();

  if (!doc.exists) {
    return null;
  }

  await db.recursiveDelete(shelfRef);

  return {
    id: shelfId,
  };
};

// Buying: send totalCost, what was paid for the whole quantity (500 for 10 kg),
// or price, the cost of one unit (50 per kg). It is saved as price, per unit.
// Selling: sellingPrice is for one unit (100 per kg). It is optional, and the
// saved one is kept when it is left out.
// "logo" is still accepted for callers that have not moved to "image".
exports.addProductToShelf = async ({
  storeId,
  warehouseId,
  shelfId,
  productId,
  name,
  sku,
  quantity,
  unit,
  totalCost,
  price,
  sellingPrice,
  currency,
  image,
  logo,
}) => {
  const newSellingPrice = parseOptionalPrice(sellingPrice, "Selling price");
  const newImage = image === undefined ? logo : image;
  const newCurrency = parseCurrency(currency);

  const shelfRef = getShelvesRef(
    storeId,
    warehouseId
  ).doc(String(shelfId));

  const productRef = getProductsRef(
    storeId,
    warehouseId,
    shelfId
  ).doc(String(productId));

  return await db.runTransaction(async (transaction) => {
    const shelfDoc = await transaction.get(shelfRef);

    if (!shelfDoc.exists) {
      throw new Error("Shelf not found");
    }

    const productDoc = await transaction.get(productRef);

    const existing = productDoc.exists
      ? toProduct(productDoc.id, productDoc.data())
      : null;

    const productUnit = unit || existing?.unit || DEFAULT_UNIT;
    const addedQuantity = parseQuantity(quantity, productUnit);

    if (existing && existing.unit !== productUnit) {
      throw new Error(
        `This product is stored in ${existing.unit}, so add it in ${existing.unit}`
      );
    }

    if (
      existing?.currency &&
      newCurrency &&
      existing.currency !== newCurrency
    ) {
      throw new Error(
        `This product is priced in ${existing.currency}, so add it in ${existing.currency}`
      );
    }

    const productCurrency =
      newCurrency ||
      existing?.currency ||
      (await getStoreCurrency(storeId));

    const now = new Date();

    const product = {
      id: String(productId),
      productId: String(productId),
      storeId: String(storeId),
      warehouseId: String(warehouseId),
      shelfId: String(shelfId),
      name: name ?? existing?.name ?? null,
      sku: sku ?? existing?.sku ?? null,
      image: (newImage === undefined ? existing?.image : newImage) || null,
      unit: productUnit,
      price: getUnitCost({ totalCost, price, quantity: addedQuantity }),
      sellingPrice: newSellingPrice ?? existing?.sellingPrice ?? null,
      currency: productCurrency,
      quantity: addQuantity(
        Number(existing?.quantity) || 0,
        addedQuantity
      ),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    const shelfUpdates = changeQuantity(
      shelfDoc.data(),
      addedQuantity,
      productUnit,
      SHELF_OPTIONS
    );

    transaction.set(productRef, product);

    transaction.update(shelfRef, {
      ...shelfUpdates,
      updatedAt: now,
    });

    return product;
  });
};

exports.getShelfProducts = async (
  storeId,
  warehouseId,
  shelfId
) => {
  const snapshot = await getProductsRef(
    storeId,
    warehouseId,
    shelfId
  ).get();

  return snapshot.docs.map((doc) => toProduct(doc.id, doc.data()));
};

exports.getShelfProduct = async (
  storeId,
  warehouseId,
  shelfId,
  productId
) => {
  const doc = await getProductsRef(
    storeId,
    warehouseId,
    shelfId
  )
    .doc(String(productId))
    .get();

  if (!doc.exists) {
    return null;
  }

  return toProduct(doc.id, doc.data());
};

// Changes the selling price without adding stock.
exports.updateSellingPrice = async (
  storeId,
  warehouseId,
  shelfId,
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
    shelfId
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
exports.sellProductFromShelf = async ({
  storeId,
  warehouseId,
  shelfId,
  productId,
  quantity,
  sellingPrice,
}) => {
  const shelfRef = getShelvesRef(
    storeId,
    warehouseId
  ).doc(String(shelfId));

  const productRef = getProductsRef(
    storeId,
    warehouseId,
    shelfId
  ).doc(String(productId));

  return await db.runTransaction(async (transaction) => {
    const productDoc =
      await transaction.get(productRef);

    if (!productDoc.exists) {
      throw new Error(
        "Product not found on this shelf"
      );
    }

    const shelfDoc =
      await transaction.get(shelfRef);

    if (!shelfDoc.exists) {
      throw new Error("Shelf not found");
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

    const newProductQuantity = addQuantity(
      currentQuantity,
      -sellQuantity
    );

    const now = new Date();

    if (newProductQuantity === 0) {
      transaction.delete(productRef);
    } else {
      transaction.update(productRef, {
        quantity: newProductQuantity,
        updatedAt: now,
      });
    }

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
      subShelfId: null,
      boxId: null,
      level: "shelf",
      productId: productRef.id,
      productName: product.name || product.productId,
      sku: product.sku ?? null,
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
