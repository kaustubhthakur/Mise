const Move = require("../models/Move");
const { notifyMoved } = require("../models/Notification");
const {
  validateStoreAccess,
  runModelAction,
  sendError,
} = require("../utils/controllerHelpers");

const validateIds = (location, fields, name) => {
  for (const field of fields) {
    const value = location?.[field];

    if (
      !["string", "number"].includes(typeof value) ||
      !String(value).trim() ||
      String(value).includes("/")
    ) {
      return `${name}.${field} is required and must be a valid ID`;
    }
  }

  return null;
};

const createMoveHandler =
  ({ label, resultKey, fromFields, toFields, move }) =>
  async (req, res) => {
    try {
      const { storeId } = req.params;
      const { from, to } = req.body ?? {};

      const validationError =
        validateIds(from, fromFields, "from") ||
        validateIds(to, toFields, "to");

      if (validationError) {
        return res.status(400).json({ error: validationError });
      }

      const access = await validateStoreAccess(req.user.id, storeId);

      if (!access.valid) {
        return res.status(access.status).json({ error: access.error });
      }

      const moved = await runModelAction(() => move(storeId, from, to));
      await notifyMoved(storeId, from, to);
      return res.status(200).json({
        success: true,
        message: `${label} moved successfully`,
        [resultKey]: moved,
      });
    } catch (err) {
      return sendError(res, err, `move ${label.toLowerCase()}`);
    }
  };

const moveShelf = createMoveHandler({
  label: "Shelf",
  resultKey: "shelf",
  fromFields: ["warehouseId", "shelfId"],
  toFields: ["warehouseId"],
  move: Move.moveShelf,
});

const moveSubShelf = createMoveHandler({
  label: "Sub-shelf",
  resultKey: "subShelf",
  fromFields: ["warehouseId", "shelfId", "subShelfId"],
  toFields: ["warehouseId", "shelfId"],
  move: Move.moveSubShelf,
});

const moveBox = createMoveHandler({
  label: "Box",
  resultKey: "box",
  fromFields: ["warehouseId", "shelfId", "subShelfId", "boxId"],
  toFields: ["warehouseId", "shelfId", "subShelfId"],
  move: Move.moveBox,
});

module.exports = {
  moveShelf,
  moveSubShelf,
  moveBox,
};