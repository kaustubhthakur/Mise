
const express = require("express");
const router = express.Router();

const {
  getUser,
  getAllUsers,
  updateUser,
  completeOnboarding,
} = require("../controllers/userController");

const verifyToken = require("../middleware/verifyToken");

router.get("/:id", verifyToken(), getUser);

router.get("/", verifyToken("ADMIN"), getAllUsers);

router.put("/:id", verifyToken(), updateUser);

router.patch(
  "/stores/:storeId/onboarding/complete",
  verifyToken("VENDOR"),
  completeOnboarding
);

module.exports = router;
