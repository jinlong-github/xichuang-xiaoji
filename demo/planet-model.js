// Fibonacci sphere: deterministic, nearly uniform positions, independent of rendering.
export function spherePoints(count) {
  const angle = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - 2 * (i + .5) / count;
    const r = Math.sqrt(1 - y * y);
    return { x: r * Math.cos(i * angle), y, z: r * Math.sin(i * angle) };
  });
}

export function projectPoint(point, yaw, pitch) {
  const x = point.x * Math.cos(yaw) + point.z * Math.sin(yaw);
  const z = -point.x * Math.sin(yaw) + point.z * Math.cos(yaw);
  const y = point.y * Math.cos(pitch) - z * Math.sin(pitch);
  const depth = point.y * Math.sin(pitch) + z * Math.cos(pitch);
  return { x: 50 + 42 * x, y: 50 - 42 * y, depth, scale: .7 + .3 * (depth + 1) / 2 };
}

export function planetPage(notes, index, size = 24) {
  const pages = Math.max(1, Math.ceil(notes.length / size));
  const page = Math.min(pages - 1, Math.max(0, index));
  return { notes: notes.slice(page * size, (page + 1) * size), page, pages };
}
