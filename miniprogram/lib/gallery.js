function sections(rows) {
  const months = new Map();
  let count = 0;
  for (const note of rows) {
    for (const asset of note.assets) {
      const month = note.date?.match(/^(\d{4})-(\d{2})/) || [];
      const key = month[0] || "undated";
      if (!months.has(key)) months.set(key, { key,
        label: month.length ? month[1] + " 年 " + Number(month[2]) + " 月" : "日期未记",
        items: [] });
      months.get(key).items.push({ key: note.id + "/" + asset.id, noteId: note.id, asset });
      count++;
    }
  }
  return { groups: Array.from(months.values()), count };
}

function startingPhoto(assets, id) {
  return Math.max(0, assets.findIndex(asset => asset.id === id));
}
module.exports = { sections, startingPhoto };
