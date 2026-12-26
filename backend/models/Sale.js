const { db } = require("../firebase/index.js");
const { Timestamp } = require("firebase-admin/firestore");
const { DEFAULT_UNIT } = require("../constants/storage");
const {
  getDisplayUnit,
  convert,
  addQuantity,
  parseQuantity,
} = require("../utils/units");

// One model for every sale, whether it came from a shelf, sub-shelf or box.
// "level" on each item says where the goods were taken from.

const getSalesRef = (storeId) => {
  return db
    .collection("stores")
    .doc(String(storeId))
    .collection("sales");
};

const roundMoney = (value) => Number(value.toFixed(2));

const toId = (id) => (id ? String(id) : null);

function toIso(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  return value;
}

// quantityTotals keeps kg, litres and pieces apart: { kg: 2.5, unit: 12 }.
// totalUnits is the number of pieces only.
const summarizeItems = (items) => {
  const quantityTotals = {};

  for (const item of items) {
    const unit = item.unit || DEFAULT_UNIT;
    const displayUnit = getDisplayUnit(unit);

    quantityTotals[displayUnit] = addQuantity(
      quantityTotals[displayUnit] || 0,
      convert(Number(item.quantity) || 0, unit, displayUnit)
    );
  }

  return {
    itemCount: items.length,
    totalUnits: quantityTotals[DEFAULT_UNIT] || 0,
    quantityTotals,
    total: roundMoney(items.reduce((sum, i) => sum + (i.subtotal || 0), 0)),
    totalProfit: roundMoney(
      items.reduce((sum, i) => sum + (i.profit ?? 0), 0)
    ),
    profitDataComplete: items.every((i) => typeof i.profit === "number"),
  };
};

// Sales saved before the totals existed get them worked out here
function serializeSale(sale) {
  const items = sale.items || [];

  return {
    ...summarizeItems(items),
    ...sale,
    items: items.map((item) => ({
      ...item,
      unit: item.unit || DEFAULT_UNIT,
      ...(item.boughtAt && { boughtAt: toIso(item.boughtAt) }),
      ...(item.soldAt && { soldAt: toIso(item.soldAt) }),
    })),
    soldAt: toIso(sale.soldAt),
  };
}

const buildItem = (item, soldAt) => {
  const unit = item.unit || DEFAULT_UNIT;
  const quantity = parseQuantity(item.quantity, unit);
  const price = Number(item.price) || 0;
  const { costPrice } = item;

  return {
    productId: item.productId || null,
    productName: item.productName || null,
    sku: item.sku || null,
    image: item.image || null,

    warehouseId: toId(item.warehouseId),
    warehouseName: item.warehouseName || null,
    shelfId: toId(item.shelfId),
    shelfName: item.shelfName || null,
    subShelfId: toId(item.subShelfId),
    subShelfName: item.subShelfName || null,
    boxId: toId(item.boxId),
    boxName: item.boxName || null,
    level: item.level || null,

    // Prices are for one unit, for example per kg
    unit,
    currency: item.currency || null,
    costPrice,
    sellingPrice: price,
    price,

    quantity,
    subtotal: roundMoney(price * quantity),
    // null when the cost is unknown, so it is not counted as pure profit
    profit:
      costPrice !== null ? roundMoney((price - costPrice) * quantity) : null,

    boughtAt: item.boughtAt || null,
    soldAt,
  };
};

const buildSale = ({ id, storeId, items, soldBy, soldAt }) => {
  const currencies = new Set(
    items.map((item) => item.currency).filter(Boolean)
  );

  if (currencies.size > 1) {
    throw new Error("All items in a sale must use the same currency");
  }

  return {
    id,
    storeId: String(storeId),
    items,
    ...summarizeItems(items),
    currency: [...currencies][0] || null,
    soldBy: soldBy || null,
    soldAt,
  };
};

// Used by Shelf, SubShelf and Box. Pass the transaction that lowers the stock,
// so the stock and the sale are always saved together.
exports.recordSale = (
  transaction,
  { storeId, sellingPrice, costPrice, soldBy, soldAt, ...item }
) => {
  const saleRef = getSalesRef(storeId).doc();
  const soldAtDate = soldAt || new Date();
  const hasCost =
    costPrice !== undefined &&
    costPrice !== null &&
    Number.isFinite(Number(costPrice));

  const sale = buildSale({
    id: saleRef.id,
    storeId,
    items: [
      buildItem(
        {
          ...item,
          price: sellingPrice,
          costPrice: hasCost ? Number(costPrice) : null,
        },
        soldAtDate
      ),
    ],
    soldBy,
    soldAt: soldAtDate,
  });

  if (transaction) {
    transaction.set(saleRef, sale);
  } else {
    saleRef.set(sale).catch((error) => {
      console.error("Sale could not be saved", sale.id, error);
    });
  }

  return sale;
};

// Saves a sale with one or more items. It does not lower any stock.
exports.createSale = async ({ storeId, items, soldBy, soldAt }) => {
  const saleRef = getSalesRef(storeId).doc();

  let resolvedSoldAt = new Date();
  if (soldAt) {
    const parsed = soldAt instanceof Date ? soldAt : new Date(soldAt);
    if (!isNaN(parsed.getTime())) resolvedSoldAt = parsed;
  }

  const soldAtTimestamp = Timestamp.fromDate(resolvedSoldAt);

  const sale = buildSale({
    id: saleRef.id,
    storeId,
    items: items.map((item) =>
      buildItem(
        {
          ...item,
          costPrice: Number.isFinite(item.costPrice) ? item.costPrice : null,
        },
        soldAtTimestamp
      )
    ),
    soldBy,
    soldAt: soldAtTimestamp,
  });

  await saleRef.set(sale);
  return serializeSale(sale);
};

exports.getSales = async (storeId, limitCount = 100) => {
  const snapshot = await getSalesRef(storeId)
    .orderBy("soldAt", "desc")
    .limit(limitCount)
    .get();
  return snapshot.docs.map((doc) => serializeSale({ id: doc.id, ...doc.data() }));
};
