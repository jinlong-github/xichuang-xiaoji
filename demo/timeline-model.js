export function timelineMonths(notes) {
  const months = [];
  let group;
  notes.forEach((note, index) => {
    const month = note.date.slice(0, 7);
    if (group?.month !== month) {
      group = { month, events: [] };
      months.push(group);
    }
    group.events.push({ note, number: index + 1, side: index % 2 ? "right" : "left" });
  });
  return months;
}
