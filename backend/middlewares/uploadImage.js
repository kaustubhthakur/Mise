const { upload } = require("./upload");

const uploadImage = (field) => (req, res, next) => {
  upload.single(field)(req, res, (err) => {
    if (!err) {
      return next();
    }

    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ error: "Image cannot be larger than 5 MB" });
    }

    return res.status(400).json({ error: err.message });
  });
};

module.exports = uploadImage;