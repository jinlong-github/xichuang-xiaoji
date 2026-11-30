// Only the public sample photos have resized copies. The original also stays available.
export function setSamplePhoto(image, original, sizes) {
  const base = original.slice(0, -".jpg".length);
  image.sizes = sizes;
  image.srcset = [base + "-480.jpg 480w", base + "-900.jpg 900w", original + " 1400w"].join(", ");
  image.src = original;
}
