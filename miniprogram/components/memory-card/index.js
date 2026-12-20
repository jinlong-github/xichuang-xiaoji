/* global Component */
const { image } = require("../../lib/media");
Component({
  properties: { note: Object, variant: String, sample: Boolean },
  data: { src: "", photoError: false },
  observers: {
    note(note) {
      this.version = (this.version || 0) + 1;
      this.setData({ src: "", photoError: false });
      if (note?.assets?.length) this.load();
    }
  },
  lifetimes: { detached() { this.version++; } },
  methods: {
    async load() {
      const generation = this.version;
      const asset = this.data.note?.assets?.[0];
      if (!asset) return;
      try {
        const src = await image(asset);
        if (generation === this.version) this.setData({ src, photoError: false });
      } catch {
        if (generation === this.version) this.setData({ photoError: true });
      }
    },
    open() {
      const { id, assets } = this.data.note;
      this.triggerEvent("open", { id, photoId: assets?.[0]?.id });
    },
    story() { this.triggerEvent("story", { id: this.data.note.id }); }
  }
});
