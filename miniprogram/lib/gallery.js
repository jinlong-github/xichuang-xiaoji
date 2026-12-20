function startingPhoto(assets, id) {
  return Math.max(0, assets.findIndex(asset => asset.id === id));
}
module.exports = { startingPhoto };
