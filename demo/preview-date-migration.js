// One-time IndexedDB v1 -> v2 data migration; no legacy API or runtime dual reads.
export function migrateDateState(data) {
  const old = data.anniversary;
  const dates = data.dates || { value: { items: [] }, revision: null };
  if (old?.value && !dates.value.items.some(item => item.id === "legacy-anniversary")) {
    const { name, month, day } = old.value;
    dates.value.items.push({ id: "legacy-anniversary", name, month, day,
      kind: "anniversary", repeat: "annual" });
    dates.revision = crypto.randomUUID();
  }
  data.dates = dates;
  delete data.anniversary;
  return data;
}
