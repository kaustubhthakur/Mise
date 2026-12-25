
const express = require("express");
const router = express.Router();

const {
  register,
  login,
  sendOtp,
  verifyOtp,
  verifyEmail,
  logout,
} = require("../controllers/auth");

router.post("/register", register);
router.post("/login", login);
router.post("/send-otp", sendOtp);
router.post("/verify-otp", verifyOtp);
router.post("/verify-email", verifyEmail);
router.post("/logout", logout);

module.exports = router;
