export function node(tag, text, className) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (className) item.className = className;
  return item;
}

export function action(text, callback, secondary = false) {
  const item = node("button", text, secondary ? "button secondary" : "button");
  item.type = "button";
  item.addEventListener("click", callback);
  return item;
}

export function status(text = "") {
  const item = node("p", text, "account-status");
  item.setAttribute("role", "status");
  return item;
}

export function setCardBusy(card, busy) {
  card.dataset.busy = String(busy);
  card.setAttribute("aria-busy", String(busy));
  card.querySelectorAll("button").forEach(button => {
    button.disabled = busy || button.dataset.locked === "true";
  });
}
