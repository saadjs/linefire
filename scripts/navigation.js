"use strict";

function navigateMode(id, start) {
  const url = location.href.split("#")[0] + (id ? "#" + id : "");
  if (location.href !== url) {
    try {
      // Frame navigations share the host's Back stack. Only push from a standalone menu.
      if (window === window.top && !location.hash && id) {
        history.pushState({ fromMenu: true }, "", url);
      } else if (window === window.top && !id && history.state?.fromMenu) {
        // The hashchange handler restores the menu and leaves Forward available.
        history.back();
        return;
      } else {
        history.replaceState(history.state, "", url);
      }
    } catch {
      // Some local files restrict the History API.
      location.replace(url);
    }
  }
  start(id);
}
