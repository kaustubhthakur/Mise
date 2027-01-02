const { uploadImageFile, deleteImageByUrl } = require("./cloudinaryImage");

const getFolder = (storeId) => `stores/${storeId}/warehouses`;

const uploadWarehouseImage = (storeId, file) =>
  uploadImageFile(getFolder(storeId), file);

const deleteWarehouseImage = (storeId, imageUrl) =>
  deleteImageByUrl(getFolder(storeId), imageUrl);

module.exports = {
  uploadWarehouseImage,
  deleteWarehouseImage,
};