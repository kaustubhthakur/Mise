const cloudinary = require("../config/cloudinary");
const { uploadToCloudinary } = require("../middlewares/upload");

const uploadImageFile = async (folder, file) => {
  const result = await uploadToCloudinary(file.buffer, folder);

  return result.secure_url;
};

const deleteImageByUrl = async (folder, imageUrl) => {
  if (!imageUrl) {
    return;
  }

  try {
    const start = imageUrl.indexOf(`/${folder}/`);

    if (!imageUrl.startsWith("https://res.cloudinary.com/") || start === -1) {
      return;
    }

    const publicId = imageUrl.slice(start + 1).replace(/\.[^./]+$/, "");

    await cloudinary.uploader.destroy(publicId, { invalidate: true });
  } catch (err) {
    console.error("Delete image error:", err);
  }
};

module.exports = {
  uploadImageFile,
  deleteImageByUrl,
};