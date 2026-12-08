function gameKind(kind) {
  return kind === "gomoku" || kind === "junqi" ? kind : null;
}

export function onlineGameHash(kind) {
  return gameKind(kind) ? "#game?tab=online&kind=" + kind : null;
}

export function onlineGameLink(kind) {
  const hash = onlineGameHash(kind);
  return hash ? "/?mode=account" + hash : null;
}

export function gameAccountHash(kind) {
  return gameKind(kind) ? "#account?game=" + kind : "#account";
}

export function gameFromAccountHash(hash) {
  const [page, query] = hash.split("?", 2);
  if (page !== "#account") return null;
  return gameKind(new URLSearchParams(query).get("game"));
}

export function gameSignInLink(kind, provider) {
  const returnTo = onlineGameLink(kind);
  if (!returnTo) return "#account";
  if (provider === "sites") {
    return "/signin-with-chatgpt?return_to=" + encodeURIComponent(returnTo);
  }
  return "/login.html?game=" + kind;
}

export function accountSignInLink(provider, kind) {
  if (provider === "sites") {
    return "/signin-with-chatgpt?return_to=" + encodeURIComponent("/" + gameAccountHash(kind));
  }
  return "/login.html" + (gameKind(kind) ? "?bindGame=" + kind : "");
}

export function loginDestination(search) {
  const query = new URLSearchParams(search);
  if (gameKind(query.get("bindGame"))) return "/" + gameAccountHash(query.get("bindGame"));
  return onlineGameLink(query.get("game")) || "/#account";
}
