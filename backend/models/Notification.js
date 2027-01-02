const { db } = require("../firebase/index.js");
const { DEFAULT_UNIT } = require("../constants/storage");
const {
  STORAGE_FULL_PERCENT,
  DEFAULT_MINIMUMS,
} = require("../constants/notification");
const {
  getKind,
  getDisplayUnit,
  convert,
  addQuantity,
} = require("../utils/units");

const STATUS_RANK = { ok: 0, low: 1, full: 1, out: 2 };
const BATCH_SIZE = 400;

const getStoreRef = (storeId) => db.collection("stores").doc(String(storeId));

const getNotificationsRef = (storeId) =>
  getStoreRef(storeId).collection("notifications");

const getProductAlertRef = (storeId, { name, sku, unit }) => {
  const product = sku ? `sku_${sku}` : `name_${name}`;
  const key = encodeURIComponent(`stock_${getKind(unit)}_${product}`);

  return getStoreRef(storeId).collection("alerts").doc(key);
};

const getProductQuery = (storeId, { name, sku }) => {
  const query = db
    .collectionGroup("products")
    .where("storeId", "==", String(storeId));

  return sku ? query.where("sku", "==", sku) : query.where("name", "==", name);
};

const toNotification = (doc) => {
  const data = doc.data();

  return {
    ...data,
    id: doc.id,
    createdAt: data.createdAt?.toDate?.() ?? data.createdAt,
  };
};

const changeStatus = (
  transaction,
  { storeId, alertRef, alert, status, notification }
) => {
  const oldStatus = alert.status || "ok";

  if (status === oldStatus) {
    return;
  }

  transaction.set(alertRef, { status, updatedAt: new Date() }, { merge: true });

  if (STATUS_RANK[status] > STATUS_RANK[oldStatus]) {
    transaction.set(getNotificationsRef(storeId).doc(), {
      ...notification,
      read: false,
      createdAt: new Date(),
    });
  }
};

const checkProduct = async (storeId, product) => {
  const { name, sku = null, soldOut = false } = product;
  const unit = product.unit || DEFAULT_UNIT;

  if (!name && !sku) {
    return;
  }

  const kind = getKind(unit);
  const displayUnit = getDisplayUnit(unit);
  const alertRef = getProductAlertRef(storeId, { name, sku, unit });

  await db.runTransaction(async (transaction) => {
    const alertDoc = await transaction.get(alertRef);
    const snapshot = await transaction.get(
      getProductQuery(storeId, { name, sku })
    );

    const entries = snapshot.docs
      .map((doc) => doc.data())
      .filter((entry) => getKind(entry.unit || DEFAULT_UNIT) === kind);

    if (entries.length === 0 && !soldOut) {
      return;
    }

    const total = entries.reduce(
      (sum, entry) =>
        addQuantity(
          sum,
          convert(
            Number(entry.quantity) || 0,
            entry.unit || DEFAULT_UNIT,
            displayUnit
          )
        ),
      0
    );

    const alert = alertDoc.exists ? alertDoc.data() : {};
    const minimum = alert.minQuantity ?? DEFAULT_MINIMUMS[kind];
    const label = name || sku;

    const status = total <= 0 ? "out" : total <= minimum ? "low" : "ok";

    const notification =
      status === "out"
        ? {
            type: "out_of_stock",
            title: "Out of stock",
            message: `${label} is out of stock`,
          }
        : {
            type: "low_stock",
            title: "Low stock",
            message: `${label} is running low: ${total} ${displayUnit} left`,
          };

    changeStatus(transaction, {
      storeId,
      alertRef,
      alert,
      status,
      notification: {
        ...notification,
        data: {
          productName: name || null,
          sku,
          quantity: total,
          minQuantity: minimum,
          unit: displayUnit,
        },
      },
    });
  });
};

const getLocationRefs = (
  storeId,
  { warehouseId, shelfId, subShelfId, boxId }
) => {
  const refs = [];

  const shelfRef = getStoreRef(storeId)
    .collection("warehouses")
    .doc(String(warehouseId))
    .collection("shelves")
    .doc(String(shelfId));

  refs.push({ level: "shelf", ref: shelfRef });

  if (subShelfId) {
    const subShelfRef = shelfRef
      .collection("subShelves")
      .doc(String(subShelfId));

    refs.push({ level: "subShelf", ref: subShelfRef });

    if (boxId) {
      refs.push({
        level: "box",
        ref: subShelfRef.collection("boxes").doc(String(boxId)),
      });
    }
  }

  return refs;
};

const checkStorage = async (storeId, location) => {
  if (!location.shelfId) {
    return;
  }

  for (const { level, ref } of getLocationRefs(storeId, location)) {
    const alertRef = getStoreRef(storeId)
      .collection("alerts")
      .doc(`storage_${ref.id}`);

    await db.runTransaction(async (transaction) => {
      const alertDoc = await transaction.get(alertRef);
      const locationDoc = await transaction.get(ref);

      if (!locationDoc.exists) {
        return;
      }

      const data = locationDoc.data();
      const capacity = Number(data.capacity) || 0;
      const quantity = Number(data.productQuantity) || 0;

      if (capacity <= 0) {
        return;
      }

      const percent = Math.floor((quantity / capacity) * 100);

      changeStatus(transaction, {
        storeId,
        alertRef,
        alert: alertDoc.exists ? alertDoc.data() : {},
        status: percent >= STORAGE_FULL_PERCENT ? "full" : "ok",
        notification: {
          type: "storage_full",
          title: "Storage almost full",
          message: `${data.name} is ${percent}% full`,
          data: {
            level,
            locationId: ref.id,
            quantity,
            capacity,
            unit: data.unit || DEFAULT_UNIT,
          },
        },
      });
    });
  }
};

const runChecks = async (checks) => {
  const results = await Promise.allSettled(checks);

  for (const result of results) {
    if (result.status === "rejected") {
      console.error("Notification error:", result.reason);
    }
  }
};

exports.notifyProductAdded = async ({ storeId, ...location }, product) => {
  await runChecks([
    checkProduct(storeId, product),
    checkStorage(storeId, location),
  ]);
};

exports.notifyProductSold = async ({ storeId, ...location }, result) => {
  const [item] = result.sale.items;

  await runChecks([
    checkProduct(storeId, {
      name: item.productName,
      sku: item.sku,
      unit: result.unit,
      soldOut: result.deleted,
    }),
    checkStorage(storeId, location),
  ]);
};

exports.notifyMoved = async (storeId, from, to) => {
  await runChecks([checkStorage(storeId, from), checkStorage(storeId, to)]);
};

exports.setMinimumStock = async (
  storeId,
  { name, sku, unit = DEFAULT_UNIT, minQuantity }
) => {
  const displayUnit = getDisplayUnit(unit);
  const minimum = convert(minQuantity, unit, displayUnit);

  await getProductAlertRef(storeId, { name, sku, unit }).set(
    { minQuantity: minimum, updatedAt: new Date() },
    { merge: true }
  );

  await runChecks([checkProduct(storeId, { name, sku, unit })]);

  return { name, sku, minQuantity: minimum, unit: displayUnit };
};

exports.getNotifications = async (storeId, limit) => {
  const notificationsRef = getNotificationsRef(storeId);

  const [snapshot, unread] = await Promise.all([
    notificationsRef.orderBy("createdAt", "desc").limit(limit).get(),
    notificationsRef.where("read", "==", false).count().get(),
  ]);

  return {
    unreadCount: unread.data().count,
    notifications: snapshot.docs.map(toNotification),
  };
};

exports.markAsRead = async (storeId, notificationId) => {
  const notificationRef = getNotificationsRef(storeId).doc(
    String(notificationId)
  );

  const doc = await notificationRef.get();

  if (!doc.exists) {
    return null;
  }

  await notificationRef.update({ read: true });

  return { ...toNotification(doc), read: true };
};

exports.markAllAsRead = async (storeId) => {
  const snapshot = await getNotificationsRef(storeId)
    .where("read", "==", false)
    .get();

  for (let i = 0; i < snapshot.docs.length; i += BATCH_SIZE) {
    const batch = db.batch();

    for (const doc of snapshot.docs.slice(i, i + BATCH_SIZE)) {
      batch.update(doc.ref, { read: true });
    }

    await batch.commit();
  }

  return snapshot.docs.length;
};