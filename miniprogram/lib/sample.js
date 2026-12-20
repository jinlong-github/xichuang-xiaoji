const { notes } = require("./shared/sample-data");
const webSamples = notes.map(note => {
  const photo = note.photo.split("/").pop();
  const local = photo === "platform.jpg" ? "rose/sample-platform.jpg" : photo;
  const [mine, yours, after] = note.voices;
  return { id: "sample-" + note.id, path: note.id + ".md", date: note.date,
    time: note.time, title: note.title, place: note.place, tags: note.tags,
    body: note.body, excerpt: note.excerpt, fields: { mine, yours }, after,
    assets: [{ id: note.id, path: photo, local: "/assets/" + local }], published: false };
});
module.exports = webSamples.reverse();
