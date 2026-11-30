"use strict";
// Change only after the selected store listing is publicly installable in the release regions.
const playPubliclyInstallable = false;
const install = document.getElementById("install");
if (playPubliclyInstallable) {
  const link = document.createElement("a");
  link.className = install.className;
  link.href = install.dataset.storeUrl;
  link.textContent = "下载安装";
  install.replaceWith(link);
  document.getElementById("availability").textContent = "通过 Google Play 安装 Android 版本";
}
async function showCatalog() {
  const status = document.getElementById("catalog-status");
  const container = document.getElementById("apps");
  try {
    const official = "https://lihywh.github.io";
    let base = location.origin;
    let response;
    try {
      response = await fetch("/download/apps.json", {cache:"no-cache"});
      if (!response.ok) throw Error("local catalog unavailable");
    } catch (error) {
      base = official;
      response = await fetch(official + "/download/apps.json", {cache:"no-cache"});
    }
    if (!response.ok) throw Error("catalog unavailable");
    const apps = await response.json();
    if (!Array.isArray(apps)) throw Error("invalid catalog");
    const seen = new Set();
    for (const app of apps) {
      if (!app || typeof app.page !== "string" || !/^\/(?!\/)[a-z0-9/_-]+\/$/i.test(app.page)) continue;
      if (app.page === "/download/rideledger/" || seen.has(app.page) || !(app.hans || app.en)) continue;
      seen.add(app.page);
      const link = document.createElement("a");
      link.href = new URL(app.page, base).href;
      const icon = document.createElement("img");
      icon.src = new URL(app.page + "icon.png", base).href;
      icon.alt = "";
      icon.loading = "lazy";
      icon.width = 38;
      icon.height = 38;
      link.append(icon, document.createTextNode(app.hans || app.en));
      container.append(link);
    }
    status.textContent = seen.size ? "" : "官网目录暂无其他应用。";
    status.hidden = seen.size > 0;
  } catch {
    status.textContent = "暂时无法读取官网目录。";
    const retry = document.createElement("button");
    retry.textContent = "重试";
    retry.onclick = () => { retry.remove(); showCatalog(); };
    status.append(" ", retry);
  }
}
showCatalog();
