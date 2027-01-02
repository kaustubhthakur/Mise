const express = require("express");
const {
  moveShelf,
  moveSubShelf,
  moveBox,
} = require("../controllers/move.controller.js");
const authMiddleware = require("../middlewares/auth");

const router = express.Router();

router.use(authMiddleware);

router.post("/:storeId/shelf", moveShelf);
router.post("/:storeId/sub-shelf", moveSubShelf);
router.post("/:storeId/box", moveBox);

module.exports = router;