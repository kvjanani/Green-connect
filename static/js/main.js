/* Global theme toggle & notification helpers */
(function () {
  const htmlEl = document.documentElement;
  const toggleBtn = document.getElementById("themeToggleBtn");
  const iconEl = document.getElementById("themeToggleIcon");

  function applyTheme(theme) {
    htmlEl.setAttribute("data-bs-theme", theme);
    localStorage.setItem("gc_theme", theme);
    if (iconEl) {
      iconEl.className = theme === "dark" ? "bi bi-sun-fill" : "bi bi-moon-stars-fill";
    }
    if (toggleBtn) {
      toggleBtn.setAttribute(
        "aria-label",
        theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
      );
    }
  }

  const saved = localStorage.getItem("gc_theme");
  const defaultTheme = saved || htmlEl.getAttribute("data-bs-theme") || "light";
  applyTheme(defaultTheme);

  if (toggleBtn) {
    toggleBtn.addEventListener("click", function () {
      const current = htmlEl.getAttribute("data-bs-theme") === "dark" ? "dark" : "light";
      applyTheme(current === "dark" ? "light" : "dark");
    });
  }
})();
