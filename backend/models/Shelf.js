const pool = require("../pool");
const { db } = require("../firebase/index.js");
const { recordSale } = require("./Sale");
const { STORAGE_LIMITS, DEFAULT_UNIT } = require("../constants/storage");
const {
  getKind,
  getDisplayUnit,
  convert,
  addQuantity,
  parseQuantity,
} = require("../utils/units");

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

// Shelves saved before units existed are counted in pieces
const toShelf = (id, data) => {
  return {
    ...data,
    id,
    image: data.image ?? null,
    unit: data.unit || DEFAULT_UNIT,
    otherQuantities: data.otherQuantities || {},
  };
};

// Products saved before this change have "logo" and no unit or currency
const toProduct = (id, data) => {
  const { logo, ...product } = data;

  return {
    ...product,
    id,
    image: (data.image === undefined ? logo : data.image) ?? null,
    unit: data.unit || DEFAULT_UNIT,
    currency: data.currency ?? null,
    sellingPrice: data.sellingPrice ?? null,
  };
};

const parseCapacity = (capacity) => {
  const value = Number(capacity);

  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("Capacity must be a positive number");
  }

  return value;
};

const parsePrice = (price, label) => {
  const value = Number(price);

  if (
    price === undefined ||
    price === null ||
    price === "" ||
    !Number.isFinite(value) ||
    value < 0
  ) {
    throw new Error(`${label} must be a valid non-negative number`);
  }

  return value;
};

const parseCurrency = (currency) => {
  return currency ? String(currency).trim().toUpperCase() || null : null;
};

const getStoreCurrency = async (storeId) => {
  const result = await pool.query(
    `
    SELECT currency
    FROM stores
    WHERE id = $1
    `,
    [storeId]
  );

  return parseCurrency(result.rows[0]?.currency);
};

// Returns the shelf fields to save when a product quantity goes up or down.
//
// productQuantity, capacity and availableCapacity are in the shelf's own unit.
// Goods of another kind (litres on a kg shelf) cannot be compared with that
// capacity, so they are only counted, in otherQuantities: { litre: 12 }.
const changeShelfQuantity = (shelfData, quantity, unit) => {
  const shelfUnit = shelfData.unit || DEFAULT_UNIT;

  if (getKind(unit) !== getKind(shelfUnit)) {
    const displayUnit = getDisplayUnit(unit);
    const otherQuantities = { ...shelfData.otherQuantities };

    otherQuantities[displayUnit] = Math.max(
      0,
      addQuantity(
        otherQuantities[displayUnit] || 0,
        convert(quantity, unit, displayUnit)
      )
    );

    if (otherQuantities[displayUnit] === 0) {
      delete otherQuantities[displayUnit];
    }

    return { otherQuantities };
  }

  const capacity =
    Number(shelfData.capacity) || STORAGE_LIMITS.maxProductsPerShelf;

  const productQuantity = Math.max(
    0,
    addQuantity(
      Number(shelfData.productQuantity) || 0,
      convert(quantity, unit, shelfUnit)
    )
  );

  if (quantity > 0 && Number(productQuantity.toFixed(3)) > capacity) {
    throw new Error(`Shelf can contain maximum ${capacity} ${shelfUnit}`);
  }

  return {
    productQuantity,
    availableCapacity: Math.max(0, addQuantity(capacity, -productQuantity)),
  };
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

  return snapshot.docs.map((doc) => toShelf(doc.id, doc.data()));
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

  return toShelf(doc.id, doc.data());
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
      const productQuantity = Number(shelfData.productQuantity) || 0;

      updates.capacity = parseCapacity(capacity);

      if (updates.capacity < productQuantity) {
        throw new Error(
          `Shelf already holds ${productQuantity} ${shelfData.unit || DEFAULT_UNIT}`
        );
      }

      updates.availableCapacity = addQuantity(
        updates.capacity,
        -productQuantity
      );
    }

    transaction.update(shelfRef, updates);

    return toShelf(doc.id, { ...shelfData, ...updates });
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
  const hasTotalCost = totalCost !== undefined && totalCost !== null;

  if (hasTotalCost && price !== undefined && price !== null) {
    throw new Error("Send either totalCost or price, not both");
  }

  const cost = hasTotalCost
    ? parsePrice(totalCost, "Total cost")
    : parsePrice(price, "Price");

  const newSellingPrice =
    sellingPrice === undefined || sellingPrice === null
      ? null
      : parsePrice(sellingPrice, "Selling price");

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
      price: hasTotalCost
        ? Number((cost / addedQuantity).toFixed(6))
        : cost, // buying/cost price per unit
      sellingPrice: newSellingPrice ?? existing?.sellingPrice ?? null,
      currency: productCurrency,
      quantity: addQuantity(
        Number(existing?.quantity) || 0,
        addedQuantity
      ),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    const shelfUpdates = changeShelfQuantity(
      shelfDoc.data(),
      addedQuantity,
      productUnit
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
      ...changeShelfQuantity(
        shelfDoc.data(),
        -sellQuantity,
        product.unit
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
