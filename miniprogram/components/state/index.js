/* global Component */
Component({
  properties: { loading: Boolean, error: String, empty: Boolean, title: String, hint: String },
  methods: { retry() { this.triggerEvent("retry"); } }
});
