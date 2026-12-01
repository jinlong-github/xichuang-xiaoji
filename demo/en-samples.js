import { notes } from "./sample-data.js";

const translations = {
  hello: [
    "It started with a hello", "Online chat", "Paper lanterns illustrating our first online chat",
    "That evening, a hello appeared in my chat window.",
    "I rewrote my opening line so many times. In the end I just sent a hello.",
    "I put everything down to reply. It turned out we'd both saved the same song.",
    "Our story began with that one reply."
  ],
  closer: [
    "Five more minutes before goodnight", "Evening chat", "Tea and oranges for an evening chat",
    "I wanted to know all the little things: your tastes, your habits.",
    "You said strawberry desserts always cheered you up. I quietly made a note of it.",
    "From favorite films to childhood mishaps, we kept messaging long after saying goodnight.",
    "When we meet, let's find a quiet teahouse and finish this conversation."
  ],
  "first-date": [
    "Finally, face to face", "South Street Teahouse", "Two hot teas and oranges on a wooden table",
    "Sitting across from you was even better than chatting on a screen.",
    "I recognized you at the door. All the lines I'd rehearsed dissolved into a smile.",
    "Over two hot teas, we picked up where our messages left off. It felt so easy.",
    "Before we left, we made plans to watch the sunset by the sea."
  ],
  together: [
    "Holding your hand at sunset", "Sunset Beach", "A couple holding hands by the sea at sunset",
    "From today on, every tomorrow I imagine has you in it.",
    "The sea turned pink at dusk. I finally asked if we could keep walking together.",
    "I said yes and took your hand. The breeze was cool, but your palm was warm all the way home.",
    "Let's make ordinary days worth remembering."
  ],
  rain: [
    "Two sides of an umbrella", "Lantern Lane", "Paper lanterns reflected in the wet paving stones",
    "At the teahouse, your left shoulder was wet and so was my right.",
    "You insisted one umbrella would do. You stopped me at the corner. I looked down and saw " +
      "two upside-down lanterns swaying in a puddle.",
    "I noticed our umbrella in the water first. You tilted it toward me and I nudged it back. " +
      "At the teahouse, your left shoulder was wet and so was my right.",
    "Let's share one again next time. Maybe a bigger one."
  ],
  tea: [
    "Half an orange for you", "South Street Teahouse", "Two cups of tea and a peeled orange",
    "You left the sweetest slice beside my cup.",
    "Our umbrella dripped by the teahouse door. You split an orange and gave me the bigger half.",
    "Both cups had a chip in the glaze. Your story was so good I only ate one slice.",
    "Let's sit by this window again."
  ],
  train: [
    "An afternoon with the slow train", "Nanshan Station", "A green train at a shady platform",
    "The train was ten minutes late. We got ten more minutes of wind in the trees.",
    "I thought you were checking the timetable. You were watching leaves circle the platform.",
    "We sat side by side listening to the wind. You said to leave room in our next itinerary too.",
    "Let's take the slow train again. We can linger when we arrive."
  ],
  strawberry: [
    "The strawberry is yours, and so is today", "Corner Café", "A strawberry drink and shared cake",
    "We had no plans. Sitting across from you was enough.",
    "I took a detour after work for your favorite strawberry cake. The day felt a little lighter.",
    "You saved the biggest strawberry for me. I gave you the first bite of cake.",
    "Next time, let's try that little table by the window."
  ]
};

export const samples = Object.fromEntries(notes.flatMap(note => {
  if (!translations[note.id]) return [];
  const fields = [note.title, note.place, note.alt, note.excerpt, ...note.voices];
  return fields.map((field, index) => [field, translations[note.id][index]]);
}));
