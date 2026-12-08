export function onlineGameLink(kind) {
  if (kind !== "gomoku" && kind !== "junqi") return null;
  return "/?mode=account#game?tab=online&kind=" + kind;
}

export function gameSignInLink(kind, provider) {
  const returnTo = onlineGameLink(kind);
  if (!returnTo) return "#account";
  if (provider === "sites") {
    return "/signin-with-chatgpt?return_to=" + encodeURIComponent(returnTo);
  }
  return "/login.html?game=" + kind;
}
