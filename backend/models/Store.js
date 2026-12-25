
const pool = require("../pool");
const { db } = require("../firebase/index.js");
const User = require("./User");

exports.createStore = async ({
  userId,
  businessType,
  businessTypeCustom,
  businessCategory,
  businessCategoryCustom,
  address,
  city,
  state,
  country,
  pincode,
  language,
  currency,
  timezone,
}) => {
  const user = await User.getUser(userId);

  if (!user) {
    throw new Error("User not found");
  }

  if (!user.storename || !user.storename.trim()) {
    throw new Error("Store name is required in user profile");
  }

  const result = await pool.query(
    `
    INSERT INTO stores (
      user_id,
      store_name,
      business_type,
      business_type_custom,
      business_category,
      business_category_custom,
      address,
      city,
      state,
      country,
      pincode,
      language,
      currency,
      timezone
    )
    VALUES (
      $1, $2, $3, $4, $5, $6, $7,
      $8, $9, $10, $11, $12, $13, $14
    )
    RETURNING
      id,
      user_id,
      store_name,
      business_type,
      business_type_custom,
      business_category,
      business_category_custom,
      address,
      city,
      state,
      country,
      pincode,
      language,
      currency,
      timezone,
      logo_url,
      created_at
    `,
    [
      userId,
      user.storename.trim(),
      businessType,
      businessTypeCustom,
      businessCategory,
      businessCategoryCustom,
      address,
      city,
      state,
      country,
      pincode,
      language,
      currency,
      timezone,
    ]
  );

  return result.rows[0];
};

exports.getStoresByUserId = async (userId) => {
  const result = await pool.query(
    `
    SELECT
      id,
      user_id,
      store_name,
      business_type,
      business_type_custom,
      business_category,
      business_category_custom,
      address,
      city,
      state,
      country,
      pincode,
      language,
      currency,
      timezone,
      logo_url,
      created_at
    FROM stores
    WHERE user_id = $1
    ORDER BY created_at DESC
    `,
    [userId]
  );

  return result.rows;
};

exports.getStoreById = async (storeId, userId) => {
  const result = await pool.query(
    `
    SELECT
      id,
      user_id,
      store_name,
      business_type,
      business_type_custom,
      business_category,
      business_category_custom,
      address,
      city,
      state,
      country,
      pincode,
      language,
      currency,
      timezone,
      logo_url,
      created_at
    FROM stores
    WHERE id = $1
      AND user_id = $2
    LIMIT 1
    `,
    [storeId, userId]
  );

  return result.rows[0];
};

exports.updateStore = async (
  storeId,
  userId,
  {
    businessType,
    businessTypeCustom,
    businessCategory,
    businessCategoryCustom,
    address,
    city,
    state,
    country,
    pincode,
    language,
    currency,
    timezone,
  }
) => {
  const result = await pool.query(
    `
    UPDATE stores
    SET
      business_type = COALESCE($1, business_type),
      business_type_custom = COALESCE($2, business_type_custom),
      business_category = COALESCE($3, business_category),
      business_category_custom = COALESCE($4, business_category_custom),
      address = COALESCE($5, address),
      city = COALESCE($6, city),
      state = COALESCE($7, state),
      country = COALESCE($8, country),
      pincode = COALESCE($9, pincode),
      language = COALESCE($10, language),
      currency = COALESCE($11, currency),
      timezone = COALESCE($12, timezone)
    WHERE id = $13
      AND user_id = $14
    RETURNING
      id,
      user_id,
      store_name,
      business_type,
      business_type_custom,
      business_category,
      business_category_custom,
      address,
      city,
      state,
      country,
      pincode,
      language,
      currency,
      timezone,
      logo_url,
      created_at
    `,
    [
      businessType,
      businessTypeCustom,
      businessCategory,
      businessCategoryCustom,
      address,
      city,
      state,
      country,
      pincode,
      language,
      currency,
      timezone,
      storeId,
      userId,
    ]
  );

  return result.rows[0];
};

exports.updateStoreLogo = async (storeId, userId, logoUrl) => {
  const result = await pool.query(
    `
    UPDATE stores
    SET logo_url = $1
    WHERE id = $2
      AND user_id = $3
    RETURNING
      id,
      user_id,
      store_name,
      logo_url
    `,
    [logoUrl, storeId, userId]
  );

  return result.rows[0];
};

exports.deleteStore = async (storeId, userId) => {
  const result = await pool.query(
    `
    DELETE FROM stores
    WHERE id = $1
      AND user_id = $2
    RETURNING id
    `,
    [storeId, userId]
  );

  return result.rows[0];
};

exports.getStoreStats = async (storeId) => {
  const warehousesSnap = await db
    .collection("stores")
    .doc(String(storeId))
    .collection("warehouses")
    .get();

  let shelfCount = 0;
  let subShelfCount = 0;
  let boxCount = 0;

  for (const warehouseDoc of warehousesSnap.docs) {
    const shelvesSnap = await warehouseDoc.ref
      .collection("shelves")
      .get();

    shelfCount += shelvesSnap.size;

    for (const shelfDoc of shelvesSnap.docs) {
      const subShelvesSnap = await shelfDoc.ref
        .collection("subShelves")
        .get();

      subShelfCount += subShelvesSnap.size;

      for (const subShelfDoc of subShelvesSnap.docs) {
        const boxesSnap = await subShelfDoc.ref
          .collection("boxes")
          .get();

        boxCount += boxesSnap.size;
      }
    }
  }

  return {
    warehouses: warehousesSnap.size,
    shelves: shelfCount,
    subshelves: subShelfCount,
    boxes: boxCount,
  };
};
