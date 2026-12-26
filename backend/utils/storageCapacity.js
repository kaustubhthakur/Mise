const { UNITS, DISPLAY_UNITS } = require("../constants/storage");

const round = (value) => Math.round(value * 1000) / 1000;

exports.parseCapacity = (capacity) => {
  if (capacity === undefined || capacity === null) {
    return null;
  }

  const { value, unit } = capacity;

  if (!Object.hasOwn(UNITS, unit)) {
    throw new Error("Invalid measuring unit");
  }

  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new Error("Capacity must be a number greater than 0");
  }

  return { value, unit };
};

exports.toTotals = (capacity) => {
  if (!capacity) {
    return {};
  }

  const { kind, factor } = UNITS[capacity.unit];

  return { [kind]: round(capacity.value * factor) };
};

exports.addTotals = (totals = {}, change = {}, sign = 1) => {
  const result = { ...totals };

  for (const [kind, amount] of Object.entries(change)) {
    result[kind] = round((result[kind] || 0) + sign * amount);

    if (result[kind] <= 0) {
      delete result[kind];
    }
  }

  return result;
};

exports.formatTotals = (totals = {}) => {
  const result = {};

  for (const [kind, amount] of Object.entries(totals)) {
    const unit = DISPLAY_UNITS[kind];

    result[kind] = {
      value: round(amount / UNITS[unit].factor),
      unit,
    };
  }

  return result;
};
