const WAREHOUSE_SHELF_OPTIONS = [5, 10, 15, 20];

const WAREHOUSE_TEXT_LIMITS = {
  name: 100,
  description: 500,
};

const SHELF_TEXT_LIMITS = {
  name: 100,
  description: 500,
};

const STORAGE_LIMITS = {
  maxSubShelvesPerShelf: 10,
  maxBoxesPerSubShelf: 5,
  maxProductsPerBox: 25,
  maxProductsPerShelf: 1250,
};

const DEFAULT_UNIT = "unit";

const UNITS = {
  g: { label: "Gram", kind: "weight", factor: 1 },
  kg: { label: "Kilogram", kind: "weight", factor: 1000 },
  quintal: { label: "Quintal", kind: "weight", factor: 100000 },
  tonne: { label: "Tonne", kind: "weight", factor: 1000000 },
  oz: { label: "Ounce", kind: "weight", factor: 28.349523125 },
  lb: { label: "Pound", kind: "weight", factor: 453.59237 },

  ml: { label: "Millilitre", kind: "volume", factor: 1 },
  litre: { label: "Litre", kind: "volume", factor: 1000 },

  unit: { label: "Unit", kind: "count", factor: 1 },
  dozen: { label: "Dozen", kind: "count", factor: 12 },

  cm: { label: "Centimetre", kind: "length", factor: 1 },
  m: { label: "Metre", kind: "length", factor: 100 },
  inch: { label: "Inch", kind: "length", factor: 2.54 },
  ft: { label: "Foot", kind: "length", factor: 30.48 },
};

const DISPLAY_UNITS = {
  weight: "kg",
  volume: "litre",
  count: "unit",
  length: "m",
};

module.exports = {
  WAREHOUSE_SHELF_OPTIONS,
  WAREHOUSE_TEXT_LIMITS,
  SHELF_TEXT_LIMITS,
  STORAGE_LIMITS,
  DEFAULT_UNIT,
  UNITS,
  DISPLAY_UNITS,
};