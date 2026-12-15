export const careKinds = ["feed", "pet", "play"];
export const feelings = ["miss", "hug", "kiss", "goodnight"];
export const levelGoals = [3, 10, 20];

export function petView(value, revision = value?.revision ?? null) {
  const pet = value || { count: 0, last: null, lastAt: 0, by: null };
  const level = 1 + levelGoals.filter(goal => pet.count >= goal).length;
  return { ...pet, revision, readyAt: pet.lastAt + 15000, level };
}

export function nextPet(previous, action, slot, now) {
  return { count: Math.min(previous.count + 1, 999999), last: action, by: slot, lastAt: now };
}

export function signalResting(sent, now) {
  return Boolean(sent && now < sent.sentAt + 8000);
}
