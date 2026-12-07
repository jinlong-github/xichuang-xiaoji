export function timelineMonths(notes, offset = 0) {
  const months = [];
  let group;
  notes.forEach((note, index) => {
    const month = note.date.slice(0, 7);
    if (group?.month !== month) {
      group = { month, events: [] };
      months.push(group);
    }
    const number = index + offset;
    group.events.push({ note, number: number + 1, side: number % 2 ? "right" : "left" });
  });
  return months;
}
