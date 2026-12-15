"use strict";

{
  const root = document.documentElement;
  const home = () => ["", "#home"].includes(location.hash);
  // Don't discover the lazy portrait while the first non-home route is starting.
  if (!home() && location.hash !== "#main") root.dataset.deferHomePortrait = "";
  const release = state => {
    root.dataset.entranceBoot = state;
    document.querySelector("#entrance-loading")?.removeAttribute("open");
    document.removeEventListener("click", enter);
    window.removeEventListener("hashchange", route);
    window.removeEventListener("journal:entrance", handoff);
  };
  const enter = event => {
    if (!event.target.closest?.("#entrance-loading-enter")) return;
    event.preventDefault();
    release("entered");
    document.querySelector("#main")?.focus({ preventScroll: true });
  };
  const route = () => { if (!home()) release("bypassed"); };
  const handoff = () => {
    if (root.dataset.introActive === "true" &&
      document.querySelector("#love-entrance[open]")) release("handed");
  };
  if (root.dataset.entranceBoot === "waiting") {
    if (!home()) release("bypassed");
    else {
      document.addEventListener("click", enter);
      window.addEventListener("hashchange", route);
      window.addEventListener("journal:entrance", handoff);
    }
  }
}
