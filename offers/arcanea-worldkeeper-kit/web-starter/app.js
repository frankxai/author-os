(function () {
  "use strict";

  var dataEl = document.getElementById("world-atlas-data");
  if (!dataEl) return;
  var DATA = JSON.parse(dataEl.textContent || "{}");
  var gates = Array.isArray(DATA.gates) ? DATA.gates : [];
  var activeElement = "All";
  var activeOrder = gates.length ? gates[0].order : 1;

  function esc(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function matchesElement(gate, filter) {
    if (filter === "All") return true;
    if (filter === "Void") {
      return gate.element.indexOf("Void") !== -1 || gate.element.indexOf("Spirit") !== -1 || gate.element === "Light";
    }
    return gate.element === filter;
  }

  function renderInspector(gate) {
    if (!gate) return;
    document.getElementById("insp-name").textContent = gate.gate + " Gate";
    document.getElementById("insp-domain").textContent = gate.domain;
    document.getElementById("insp-hz").textContent = gate.hz + " Hz";
    document.getElementById("insp-god").textContent = gate.god;
    document.getElementById("insp-beast").textContent = gate.godbeast;
    document.getElementById("insp-element").textContent = gate.element;
    document.getElementById("insp-wisdom").textContent = gate.wisdom;
    document.getElementById("insp-cli").textContent =
      "# Gate " + gate.order + ": " + gate.gate + " (" + gate.hz + " Hz)\nnode tools/lint.mjs example-world/chapter-01.md";
  }

  function renderTable() {
    var tbody = document.getElementById("gate-tbody");
    if (!tbody) return;
    var visible = gates.filter(function (g) {
      return matchesElement(g, activeElement);
    });
    if (visible.length && !visible.some(function (g) { return g.order === activeOrder; })) {
      activeOrder = visible[0].order;
    }

    tbody.innerHTML = visible.map(function (g) {
      var isActive = g.order === activeOrder;
      return (
        '<tr data-active="' + (isActive ? "true" : "false") + '">' +
        "<td>" + esc(g.order) + "</td>" +
        '<td><button type="button" class="row-btn" data-order="' + esc(g.order) + '">' + esc(g.gate) + "</button></td>" +
        "<td>" + esc(g.hz) + " Hz</td>" +
        "<td>" + esc(g.god) + "</td>" +
        "<td>" + esc(g.godbeast) + "</td>" +
        "</tr>"
      );
    }).join("");

    var selected = visible.find(function (g) { return g.order === activeOrder; }) || visible[0];
    renderInspector(selected);

    Array.prototype.forEach.call(tbody.querySelectorAll(".row-btn"), function (btn) {
      btn.addEventListener("click", function () {
        activeOrder = Number(btn.getAttribute("data-order"));
        renderTable();
      });
    });
  }

  function renderCards(targetId, items) {
    var el = document.getElementById(targetId);
    if (!el || !Array.isArray(items)) return;
    el.innerHTML = items.map(function (item) {
      return (
        '<article class="card">' +
        '<p class="eyebrow">' + esc(item.eyebrow) + "</p>" +
        "<h3>" + esc(item.title) + "</h3>" +
        "<p>" + esc(item.description) + "</p>" +
        '<pre class="code-block">' + esc(item.command) + "</pre>" +
        "</article>"
      );
    }).join("");
  }

  function initTabs() {
    var tablist = document.getElementById("element-tabs");
    if (!tablist) return;
    var tabs = Array.prototype.slice.call(tablist.querySelectorAll('[role="tab"]'));
    var panel = document.getElementById("atlas-panel");

    function activateTab(tab) {
      tabs.forEach(function (t) {
        var selected = t === tab;
        t.setAttribute("aria-selected", selected ? "true" : "false");
        t.setAttribute("tabindex", selected ? "0" : "-1");
      });
      if (panel) panel.setAttribute("aria-labelledby", tab.id);
      activeElement = tab.getAttribute("data-element") || "All";
      renderTable();
    }

    tabs.forEach(function (tab, idx) {
      tab.addEventListener("click", function () {
        activateTab(tab);
      });
      tab.addEventListener("keydown", function (ev) {
        var nextIdx = null;
        if (ev.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
        else if (ev.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
        else if (ev.key === "Home") nextIdx = 0;
        else if (ev.key === "End") nextIdx = tabs.length - 1;
        if (nextIdx !== null) {
          ev.preventDefault();
          tabs[nextIdx].focus();
          activateTab(tabs[nextIdx]);
        }
      });
    });
  }

  function initThemeToggle() {
    var btn = document.getElementById("theme-toggle");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var root = document.documentElement;
      var isPaper = root.getAttribute("data-theme") === "paper";
      if (isPaper) {
        root.removeAttribute("data-theme");
        btn.setAttribute("aria-pressed", "false");
        btn.textContent = "Switch to Paper Theme";
      } else {
        root.setAttribute("data-theme", "paper");
        btn.setAttribute("aria-pressed", "true");
        btn.textContent = "Switch to Void Theme";
      }
    });
  }

  initTabs();
  initThemeToggle();
  renderTable();
  renderCards("modes-grid", DATA.modes);
  renderCards("disclosures-grid", DATA.disclosures);
})();
