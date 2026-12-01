(() => {
  "use strict";

  const DEVELOPER_PAGE_URL = "https://apps.apple.com/es/developer/marta-rodriguez/id1873973295";

  function setYear() {
    const year = document.getElementById("year");
    if (year) year.textContent = String(new Date().getFullYear());
  }

  function watchScroll() {
    const header = document.querySelector(".site-header");
    if (!header) return;
    const update = () => header.classList.toggle("is-scrolled", window.scrollY > 8);
    update();
    window.addEventListener("scroll", update, { passive: true });
  }

  function isSafeUrl(value) {
    try {
      return new URL(value).protocol === "https:";
    } catch {
      return false;
    }
  }

  function createAppCard(app) {
    const item = document.createElement("li");

    const link = document.createElement("a");
    link.className = "app-card";
    link.href = app.url;
    link.target = "_blank";
    link.rel = "noopener";

    const icon = document.createElement("img");
    icon.className = "app-icon";
    icon.src = app.icon;
    icon.alt = "";
    icon.width = 72;
    icon.height = 72;
    icon.loading = "lazy";
    icon.decoding = "async";

    const name = document.createElement("span");
    name.className = "app-name";
    name.textContent = app.name;

    link.append(icon, name);

    if (app.genre) {
      const genre = document.createElement("span");
      genre.className = "app-genre";
      genre.textContent = app.genre;
      link.append(genre);
    }

    const hint = document.createElement("span");
    hint.className = "visually-hidden";
    hint.textContent = " (opens in a new tab)";
    link.append(hint);

    item.append(link);
    return item;
  }

  function showStatus(status, message) {
    status.textContent = "";
    status.append(document.createTextNode(message + " "));
    const link = document.createElement("a");
    link.href = DEVELOPER_PAGE_URL;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "Browse them on the App Store.";
    status.append(link);
    status.hidden = false;
  }

  async function loadApps() {
    const grid = document.getElementById("apps-grid");
    const status = document.getElementById("apps-status");
    if (!grid || !status) return;

    try {
      const response = await fetch("data/apps.json", { cache: "no-cache" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const apps = (data.apps || []).filter(
        (app) => app && app.name && isSafeUrl(app.url) && isSafeUrl(app.icon)
      );

      if (apps.length === 0) {
        showStatus(status, "The app list is not available right now.");
        return;
      }

      const fragment = document.createDocumentFragment();
      apps.forEach((app) => fragment.append(createAppCard(app)));
      grid.append(fragment);
    } catch {
      showStatus(status, "The app list could not be loaded.");
    } finally {
      grid.setAttribute("aria-busy", "false");
    }
  }

  setYear();
  watchScroll();
  loadApps();
})();
