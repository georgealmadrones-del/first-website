/* Shared theme toggle + year for static pages */
(function () {
  "use strict";
  var root = document.documentElement;
  var btn = document.getElementById("theme-toggle");
  var sun = document.getElementById("icon-sun");
  var moon = document.getElementById("icon-moon");
  var year = document.getElementById("year");

  function apply(dark) {
    root.classList.toggle("dark", dark);
    if (sun) sun.classList.toggle("hidden", dark);
    if (moon) moon.classList.toggle("hidden", !dark);
    if (btn) btn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  }

  if (year) year.textContent = String(new Date().getFullYear());
  apply(root.classList.contains("dark"));

  if (btn) {
    btn.addEventListener("click", function () {
      var next = !root.classList.contains("dark");
      apply(next);
      try {
        localStorage.setItem("snapconvert-theme", next ? "dark" : "light");
      } catch (e) {}
    });
  }
})();
