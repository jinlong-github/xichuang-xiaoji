// Shared models use ES2022 helpers; do not depend on the user's JavaScriptCore version.
if (!Object.hasOwn) {
  Object.defineProperty(Object, "hasOwn", {
    value: (object, key) => Object.prototype.hasOwnProperty.call(object, key)
  });
}
