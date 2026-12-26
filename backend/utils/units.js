const { UNITS, DISPLAY_UNITS } = require("../constants/storage");

const round = (value, decimals) => {
  return Number(value.toFixed(decimals));
};

const getKind = (unit) => {
  if (!Object.hasOwn(UNITS, unit)) {
    throw new Error("Invalid measuring unit");
  }

  return UNITS[unit].kind;
};

exports.getKind = getKind;

exports.getDisplayUnit = (unit) => DISPLAY_UNITS[getKind(unit)];


exports.convert = (value, fromUnit, toUnit) => {
  if (getKind(fromUnit) !== getKind(toUnit)) {
    throw new Error(`Cannot convert ${fromUnit} to ${toUnit}`);
  }

  return round(
    (value * UNITS[fromUnit].factor) / UNITS[toUnit].factor,
    6
  );
};

exports.addQuantity = (a, b) => round(a + b, 6);


exports.parseQuantity = (quantity, unit) => {
  const kind = getKind(unit);
  const value = Number(quantity);

  if (!Number.isFinite(value) || round(value, 3) <= 0) {
    throw new Error("Quantity must be a positive number");
  }

  if (kind === "count" && !Number.isInteger(value * UNITS[unit].factor)) {
    throw new Error("Quantity must be a whole number of pieces");
  }

  return round(value, 3);
};
