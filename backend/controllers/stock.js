const pool = require("../pool");
const { DEFAULT_UNIT } = require("../constants/storage");
const { getKind, getDisplayUnit, convert, addQuantity } = require("./units");

const isMissing = (value) =>
  value === undefined || value === null || String(value).trim() === "";

exports.toLocation = (id, data) => {
  return {
    ...data,
    id,
    image: data.image ?? null,
    unit: data.unit || DEFAULT_UNIT,
    otherQuantities: data.otherQuantities || {},
  };
};

exports.toProduct = (id, data) => {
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

exports.parseCapacity = parseCapacity;

exports.getChildCapacity = ({
  capacity,
  unit,
  parentCapacity,
  parentUnit,
  maxChildren,
}) => {
  const childUnit = unit || parentUnit;

  if (!isMissing(capacity)) {
    getKind(childUnit);

    return { capacity: parseCapacity(capacity), unit: childUnit };
  }

  if (getKind(childUnit) !== getKind(parentUnit)) {
    throw new Error(`Capacity is required when the unit is ${childUnit}`);
  }

  const share = convert(parentCapacity / maxChildren, parentUnit, childUnit);

  return {
    capacity:
      childUnit === DEFAULT_UNIT ? Math.max(1, Math.floor(share)) : share,
    unit: childUnit,
  };
};

exports.changeCapacity = (data, capacity, label) => {
  const newCapacity = parseCapacity(capacity);
  const productQuantity = Number(data.productQuantity) || 0;

  if (newCapacity < productQuantity) {
    throw new Error(
      `${label} already holds ${productQuantity} ${data.unit || DEFAULT_UNIT}`
    );
  }

  return {
    capacity: newCapacity,
    availableCapacity: addQuantity(newCapacity, -productQuantity),
  };
};

const changeQuantity = (data, quantity, unit, { label, defaultCapacity }) => {
  const locationUnit = data.unit || DEFAULT_UNIT;

  if (getKind(unit) !== getKind(locationUnit)) {
    const displayUnit = getDisplayUnit(unit);
    const otherQuantities = { ...data.otherQuantities };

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

  const capacity = Number(data.capacity) || defaultCapacity;
  const currentQuantity = Number(data.productQuantity) || 0;

  const productQuantity = Math.max(
    0,
    addQuantity(currentQuantity, convert(quantity, unit, locationUnit))
  );

  const excess = Number(addQuantity(productQuantity, -capacity).toFixed(3));

  if (quantity > 0 && excess > 0) {
    const space = Math.max(0, addQuantity(capacity, -currentQuantity));

    throw new Error(`${label} only has ${space} ${locationUnit} of space left`);
  }

  return {
    productQuantity,
    availableCapacity: Math.max(0, addQuantity(capacity, -productQuantity)),
  };
};

exports.changeQuantity = changeQuantity;

exports.removeContents = (parentData, childData, options) => {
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
          -quantity,
          unit,
          options
        ),
      };
    }
  }

  return updates;
};

const parsePrice = (price, label) => {
  const value = Number(price);

  if (isMissing(price) || !Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be a valid non-negative number`);
  }

  return value;
};

exports.parsePrice = parsePrice;

exports.parseOptionalPrice = (price, label) => {
  return isMissing(price) ? null : parsePrice(price, label);
};

exports.getUnitCost = ({ totalCost, price, quantity }) => {
  if (isMissing(totalCost)) {
    return parsePrice(price, "Price");
  }

  if (!isMissing(price)) {
    throw new Error("Send either totalCost or price, not both");
  }

  return Number((parsePrice(totalCost, "Total cost") / quantity).toFixed(6));
};

const parseCurrency = (currency) => {
  return currency ? String(currency).trim().toUpperCase() || null : null;
};

exports.parseCurrency = parseCurrency;

exports.getStoreCurrency = async (storeId) => {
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