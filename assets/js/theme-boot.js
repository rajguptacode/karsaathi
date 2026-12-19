/* Paint the saved theme before first paint (external file: CSP forbids inline scripts). */
(function () {
  try {
    var saved = JSON.parse(localStorage.getItem("ks.state.v1") || "null");
    var pref = saved && saved.settings && saved.settings.ui && saved.settings.ui.theme;
    var dark = pref === "dark" || (pref !== "light" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  } catch (e) {}
})();
