
const User = require("../models/User");
const Store = require("../models/Store");

const getUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (String(req.user.id) !== String(id)) {
      return res.status(403).json({
        error: "You are not authorized to access this user",
      });
    }

    const user = await User.getUser(id);

    if (!user) {
      return res.status(404).json({
        error: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      user,
    });
  } catch (err) {
    console.error("Get user error:", err);

    return res.status(500).json({
      error: "Failed to get user",
    });
  }
};

const getAllUsers = async (req, res) => {
  try {
    const users = await User.getAllUsers();

    return res.status(200).json({
      success: true,
      users,
    });
  } catch (err) {
    console.error("Get all users error:", err);

    return res.status(500).json({
      error: "Failed to get users",
    });
  }
};

const updateUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (String(req.user.id) !== String(id)) {
      return res.status(403).json({
        error: "You are not authorized to update this user",
      });
    }

    const {
      storename,
      firstname,
      lastname,
      avatar,
      description,
    } = req.body;

    if (storename !== undefined && !storename.trim()) {
      return res.status(400).json({
        error: "Store name cannot be empty",
      });
    }

    if (firstname !== undefined && !firstname.trim()) {
      return res.status(400).json({
        error: "First name cannot be empty",
      });
    }

    if (lastname !== undefined && !lastname.trim()) {
      return res.status(400).json({
        error: "Last name cannot be empty",
      });
    }

    const user = await User.updateUser(id, {
      storename:
        storename !== undefined ? storename.trim() : undefined,
      firstname:
        firstname !== undefined ? firstname.trim() : undefined,
      lastname:
        lastname !== undefined ? lastname.trim() : undefined,
      avatar,
      description,
    });

    if (!user) {
      return res.status(404).json({
        error: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      user,
    });
  } catch (err) {
    console.error("Update user error:", err);

    return res.status(500).json({
      error: "Failed to update profile",
    });
  }
};

const completeOnboarding = async (req, res) => {
  try {
    const { storeId } = req.params;
    const userId = req.user.id;

    const store = await Store.completeOnboarding(storeId, userId);

    if (!store) {
      return res.status(404).json({
        error: "Store not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Onboarding completed successfully",
      store,
    });
  } catch (err) {
    console.error("Complete onboarding error:", err);

    return res.status(500).json({
      error: "Failed to complete onboarding",
    });
  }
};

module.exports = {
  getUser,
  getAllUsers,
  updateUser,
  completeOnboarding,
};

const User = require("../models/User");
const Store = require("../models/Store");

const getUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (String(req.user.id) !== String(id)) {
      return res.status(403).json({
        error: "You are not authorized to access this user",
      });
    }

    const user = await User.getUser(id);

    if (!user) {
      return res.status(404).json({
        error: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      user,
    });
  } catch (err) {
    console.error("Get user error:", err);

    return res.status(500).json({
      error: "Failed to get user",
    });
  }
};

const getAllUsers = async (req, res) => {
  try {
    const users = await User.getAllUsers();

    return res.status(200).json({
      success: true,
      users,
    });
  } catch (err) {
    console.error("Get all users error:", err);

    return res.status(500).json({
      error: "Failed to get users",
    });
  }
};

const updateUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (String(req.user.id) !== String(id)) {
      return res.status(403).json({
        error: "You are not authorized to update this user",
      });
    }

    const {
      storename,
      firstname,
      lastname,
      avatar,
      description,
    } = req.body;

    if (storename !== undefined && !storename.trim()) {
      return res.status(400).json({
        error: "Store name cannot be empty",
      });
    }

    if (firstname !== undefined && !firstname.trim()) {
      return res.status(400).json({
        error: "First name cannot be empty",
      });
    }

    if (lastname !== undefined && !lastname.trim()) {
      return res.status(400).json({
        error: "Last name cannot be empty",
      });
    }

    const user = await User.updateUser(id, {
      storename:
        storename !== undefined ? storename.trim() : undefined,
      firstname:
        firstname !== undefined ? firstname.trim() : undefined,
      lastname:
        lastname !== undefined ? lastname.trim() : undefined,
      avatar,
      description,
    });

    if (!user) {
      return res.status(404).json({
        error: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      user,
    });
  } catch (err) {
    console.error("Update user error:", err);

    return res.status(500).json({
      error: "Failed to update profile",
    });
  }
};

const completeOnboarding = async (req, res) => {
  try {
    const { storeId } = req.params;
    const userId = req.user.id;

    const store = await Store.completeOnboarding(storeId, userId);

    if (!store) {
      return res.status(404).json({
        error: "Store not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Onboarding completed successfully",
      store,
    });
  } catch (err) {
    console.error("Complete onboarding error:", err);

    return res.status(500).json({
      error: "Failed to complete onboarding",
    });
  }
};

module.exports = {
  getUser,
  getAllUsers,
  updateUser,
  completeOnboarding,
};
