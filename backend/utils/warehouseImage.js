const cloudinary = require("../config/cloudinary");
const { uploadToCloudinary } = require("../middleware/upload");

const getFolder = (storeId) => `stores/${storeId}/warehouses`;

const uploadWarehouseImage = async (storeId, file) => {
  const result = await uploadToCloudinary(file.buffer, getFolder(storeId));

  return result.secure_url;
};


const deleteWarehouseImage = async (storeId, imageUrl) => {
  if (!imageUrl) {
    return;
  }

  try {
  
    const folder = `${getFolder(storeId)}/`;
    const start = imageUrl.indexOf(`/${folder}`);

    if (!imageUrl.startsWith("https://res.cloudinary.com/") || start === -1) {
      return; 
    }

    const publicId = imageUrl.slice(start + 1).replace(/\.[^./]+$/, "");

    await cloudinary.uploader.destroy(publicId, { invalidate: true });
  } catch (err) {
    console.error("Delete warehouse image error:", err);
  }
};

module.exports = {
  uploadWarehouseImage,
  deleteWarehouseImage,
};