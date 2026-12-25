
const pool = require("../pool");

exports.createUser = async ({
  storename,
  firstname,
  lastname,
  email,
  password,
  avatar,
  description,
}) => {
  const result = await pool.query(
    `
    INSERT INTO users (
      storename,
      firstname,
      lastname,
      email,
      password,
      emailverified,
      avatar,
      description
    )
    VALUES ($1, $2, $3, $4, $5, FALSE, $6, $7)
    RETURNING
      id,
      storename,
      firstname,
      lastname,
      email,
      emailverified,
      avatar,
      description,
      created_at
    `,
    [
      storename,
      firstname,
      lastname,
      email,
      password,
      avatar ?? null,
      description ?? null,
    ]
  );

  return result.rows[0];
};

exports.findUserByEmail = async (email) => {
  const result = await pool.query(
    `
    SELECT *
    FROM users
    WHERE email = $1
    `,
    [email]
  );

  return result.rows[0];
};

exports.findUserById = async (id) => {
  const result = await pool.query(
    `
    SELECT *
    FROM users
    WHERE id = $1
    `,
    [id]
  );

  return result.rows[0];
};

exports.getUser = async (id) => {
  const result = await pool.query(
    `
    SELECT
      id,
      storename,
      firstname,
      lastname,
      email,
      emailverified,
      avatar,
      description,
      created_at
    FROM users
    WHERE id = $1
    `,
    [id]
  );

  return result.rows[0];
};

exports.getAllUsers = async () => {
  const result = await pool.query(
    `
    SELECT
      id,
      storename,
      firstname,
      lastname,
      email,
      emailverified,
      avatar,
      description,
      created_at
    FROM users
    ORDER BY created_at DESC
    `
  );

  return result.rows;
};

exports.updateUser = async (
  id,
  {
    storename,
    firstname,
    lastname,
    avatar,
    description,
  }
) => {
  const result = await pool.query(
    `
    UPDATE users
    SET
      storename = COALESCE($1, storename),
      firstname = COALESCE($2, firstname),
      lastname = COALESCE($3, lastname),
      avatar = COALESCE($4, avatar),
      description = COALESCE($5, description)
    WHERE id = $6
    RETURNING
      id,
      storename,
      firstname,
      lastname,
      email,
      emailverified,
      avatar,
      description,
      created_at
    `,
    [
      storename,
      firstname,
      lastname,
      avatar,
      description,
      id,
    ]
  );

  return result.rows[0];
};

exports.verifyEmail = async (userId) => {
  const result = await pool.query(
    `
    UPDATE users
    SET emailverified = TRUE
    WHERE id = $1
    RETURNING
      id,
      storename,
      firstname,
      lastname,
      email,
      emailverified,
      avatar,
      description,
      created_at
    `,
    [userId]
  );

  return result.rows[0];
};

exports.saveOtp = async (
  userId,
  otp,
  expiresAt,
  method
) => {
  await pool.query(
    `
    INSERT INTO login_otps (
      user_id,
      otp,
      expires_at,
      method
    )
    VALUES ($1, $2, $3, $4)
    `,
    [userId, otp, expiresAt, method]
  );
};

exports.getLatestOtp = async (
  userId,
  method
) => {
  const result = await pool.query(
    `
    SELECT *
    FROM login_otps
    WHERE user_id = $1
      AND method = $2
    ORDER BY created_at DESC
    LIMIT 1
    `,
    [userId, method]
  );

  return result.rows[0];
};

exports.canResendOtp = async (
  userId,
  method
) => {
  const result = await pool.query(
    `
    SELECT created_at
    FROM login_otps
    WHERE user_id = $1
      AND method = $2
    ORDER BY created_at DESC
    LIMIT 1
    `,
    [userId, method]
  );

  if (!result.rows[0]) {
    return true;
  }

  const lastSentAt = new Date(
    result.rows[0].created_at
  );

  const elapsedSeconds =
    (Date.now() - lastSentAt.getTime()) / 1000;

  return elapsedSeconds >= 90;
};

exports.getResendTime = async (
  userId,
  method
) => {
  const result = await pool.query(
    `
    SELECT created_at
    FROM login_otps
    WHERE user_id = $1
      AND method = $2
    ORDER BY created_at DESC
    LIMIT 1
    `,
    [userId, method]
  );

  if (!result.rows[0]) {
    return 0;
  }

  const lastSentAt = new Date(
    result.rows[0].created_at
  );

  const elapsedSeconds =
    (Date.now() - lastSentAt.getTime()) / 1000;

  return Math.max(
    0,
    Math.ceil(90 - elapsedSeconds)
  );
};

exports.deleteOtp = async (
  userId,
  method
) => {
  await pool.query(
    `
    DELETE FROM login_otps
    WHERE user_id = $1
      AND method = $2
    `,
    [userId, method]
  );
};
