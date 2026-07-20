(() => {
  "use strict";

  const PALETTE = ["#1a9b63", "#e8a317", "#0d9488", "#7c6bc4", "#0ea5e9", "#e11d48", "#65a30d", "#f97316"];

  const state = {
    raw: [],
    section: "overview",
    filters: {
      categorias: [],
      nomes: [],
      search: "",
    },
    highlight: {
      key: null,
      value: null,
    },
    charts: {
      category: null,
      donut: null,
      names: null,
      product: null,
    },
    slicerNomeQuery: "",
  };

  const SECTIONS = {
    overview: {
      eyebrow: "Visão geral",
      title: "Dashboard de Vendas",
      desc: "Use as segmentações para filtrar e clique nos gráficos para destacar.",
    },
    categories: {
      eyebrow: "Análise",
      title: "Categorias",
      desc: "Compare categorias e destaque segmentos sem ocultar o restante.",
    },
    people: {
      eyebrow: "Análise",
      title: "Nomes",
      desc: "Veja o ranking de nomes e destaque performers nos gráficos.",
    },
    insights: {
      eyebrow: "Inteligência",
      title: "Insights",
      desc: "Leituras automáticas geradas a partir dos dados filtrados.",
    },
  };

  const els = {
    fileInput: document.getElementById("fileInput"),
    fileInputEmpty: document.getElementById("fileInputEmpty"),
    reloadBtn: document.getElementById("reloadBtn"),
    searchInput: document.getElementById("searchInput"),
    clearFilters: document.getElementById("clearFilters"),
    filterChips: document.getElementById("filterChips"),
    slicerCategoria: document.getElementById("slicerCategoria"),
    slicerNome: document.getElementById("slicerNome"),
    slicerNomeSearch: document.getElementById("slicerNomeSearch"),
    slicerCategoriaCount: document.getElementById("slicerCategoriaCount"),
    slicerNomeCount: document.getElementById("slicerNomeCount"),
    emptyState: document.getElementById("emptyState"),
    tableBody: document.getElementById("tableBody"),
    rowCount: document.getElementById("rowCount"),
    toast: document.getElementById("toast"),
    themeToggle: document.getElementById("themeToggle"),
    menuToggle: document.getElementById("menuToggle"),
    sidebar: document.getElementById("sidebar"),
    kpiTotal: document.getElementById("kpiTotal"),
    kpiCount: document.getElementById("kpiCount"),
    kpiAvg: document.getElementById("kpiAvg"),
    kpiCategories: document.getElementById("kpiCategories"),
    kpiQty: document.getElementById("kpiQty"),
    kpiTop: document.getElementById("kpiTop"),
    kpiTotalHint: document.getElementById("kpiTotalHint"),
    kpiCountHint: document.getElementById("kpiCountHint"),
    kpiAvgHint: document.getElementById("kpiAvgHint"),
    kpiCategoriesHint: document.getElementById("kpiCategoriesHint"),
    kpiQtyHint: document.getElementById("kpiQtyHint"),
    kpiTopHint: document.getElementById("kpiTopHint"),
    pageEyebrow: document.getElementById("pageEyebrow"),
    pageTitle: document.getElementById("pageTitle"),
    pageDesc: document.getElementById("pageDesc"),
    categoryRankList: document.getElementById("categoryRankList"),
    peopleRankList: document.getElementById("peopleRankList"),
    insightSummary: document.getElementById("insightSummary"),
    insightCards: document.getElementById("insightCards"),
  };

  const money = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 2,
  });

  const number = new Intl.NumberFormat("pt-BR");

  function parseNumber(value) {
    if (typeof value === "number") return value;
    if (!value) return 0;
    const cleaned = String(value).replace(/\./g, "").replace(",", ".").replace(/[^\d.-]/g, "");
    // CSV already uses 1234.56 style — prefer that
    const direct = Number(String(value).replace(/[^\d.-]/g, ""));
    return Number.isFinite(direct) ? direct : Number(cleaned) || 0;
  }

  function normalizeRow(row) {
    return {
      nome: String(row.Nome ?? row.nome ?? "").trim(),
      categoria: String(row.Categoria ?? row.categoria ?? "").trim(),
      produto: String(row.Produto ?? row.produto ?? "").trim(),
      valor: parseNumber(row.Valor ?? row.valor),
      quantidade: parseNumber(row.Quantidade ?? row.quantidade),
      total: parseNumber(row.Total ?? row.total),
    };
  }

  function showToast(message, type = "success") {
    els.toast.textContent = message;
    els.toast.className = `toast show ${type}`;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => {
      els.toast.classList.remove("show");
    }, 2800);
  }

  function setTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("datapulse-theme", theme);
    refreshCharts();
    if (window.lucide) lucide.createIcons();
  }

  function isDark() {
    return document.documentElement.getAttribute("data-theme") === "dark";
  }

  function chartDefaults() {
    const dark = isDark();
    Chart.defaults.color = dark ? "#8fa098" : "#5f7268";
    Chart.defaults.borderColor = dark ? "rgba(232,240,235,0.08)" : "rgba(15,31,23,0.06)";
    Chart.defaults.font.family = "'DM Sans', system-ui, sans-serif";
    if (window.ChartDataLabels && !chartDefaults._registered) {
      Chart.register(ChartDataLabels);
      chartDefaults._registered = true;
    }
  }

  function getFilteredData() {
    const { categorias, nomes, search } = state.filters;
    const q = search.trim().toLowerCase();

    return state.raw.filter((row) => {
      if (categorias.length && !categorias.includes(row.categoria)) return false;
      if (nomes.length && !nomes.includes(row.nome)) return false;
      if (q) {
        const hay = `${row.nome} ${row.categoria} ${row.produto}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function uniqueSorted(key) {
    return [...new Set(state.raw.map((r) => r[key]).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, "pt-BR")
    );
  }

  function hasHighlight() {
    return Boolean(state.highlight.key && state.highlight.value);
  }

  function isRelatedToHighlight(dimension, label, rows) {
    const { key, value } = state.highlight;
    if (!key || !value) return true;
    if (key === dimension) return label === value;
    return rows.some((r) => r[key] === value && r[dimension] === label);
  }

  function dimFill() {
    return isDark() ? "rgba(148, 163, 184, 0.18)" : "rgba(100, 116, 139, 0.2)";
  }

  function colorsFor(labels, dimension, rows, colorAt) {
    const dim = dimFill();
    const active = hasHighlight();
    return labels.map((label, i) => {
      if (!active) return colorAt(label, i);
      return isRelatedToHighlight(dimension, label, rows) ? colorAt(label, i) : dim;
    });
  }

  function bordersFor(labels, dimension, rows) {
    if (!hasHighlight()) {
      return { borderWidth: 0, borderColor: "transparent" };
    }
    return {
      borderWidth: labels.map((label) =>
        isRelatedToHighlight(dimension, label, rows) ? 2 : 0
      ),
      borderColor: labels.map((label) =>
        isRelatedToHighlight(dimension, label, rows) ? "#38bdf8" : "transparent"
      ),
    };
  }

  function toggleHighlight(key, value) {
    const same = state.highlight.key === key && state.highlight.value === value;
    state.highlight = same ? { key: null, value: null } : { key, value };
    updateFilterUI();
    updateRankLists(getFilteredData());
    refreshCharts();
    showToast(
      same ? "Destaque removido." : `Destaque: ${value}`,
      "success"
    );
  }

  function toggleSlicer(key, value, checked) {
    const list = state.filters[key];
    const idx = list.indexOf(value);
    if (checked && idx < 0) list.push(value);
    if (!checked && idx >= 0) list.splice(idx, 1);
    renderAll();
  }

  function clearSlicer(key) {
    state.filters[key] = [];
    renderAll();
  }

  function selectAllSlicer(key, values) {
    state.filters[key] = [...values];
    renderAll();
  }

  function aggregate(rows, key) {
    const map = new Map();
    for (const row of rows) {
      const k = row[key] || "—";
      map.set(k, (map.get(k) || 0) + row.total);
    }
    return [...map.entries()]
      .map(([label, total]) => ({ label, total }))
      .sort((a, b) => b.total - a.total);
  }

  function switchSection(section) {
    if (!SECTIONS[section]) return;
    state.section = section;

    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.section === section);
    });

    const meta = SECTIONS[section];
    els.pageEyebrow.textContent = meta.eyebrow;
    els.pageTitle.textContent = meta.title;
    els.pageDesc.textContent = meta.desc;

    document.querySelectorAll(".view-block").forEach((el) => {
      const views = (el.dataset.views || "")
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
      el.hidden = views.length > 0 && !views.includes(section);
    });

    els.sidebar.classList.remove("open");
    window.scrollTo({ top: 0, behavior: "smooth" });
    renderAll();
  }

  function updateRankLists(rows) {
    if (!els.categoryRankList || !els.peopleRankList) return;

    const cats = aggregate(rows, "categoria");
    els.categoryRankList.innerHTML = cats.length
      ? cats
          .map(
            (item, i) => `
      <button type="button" class="rank-item ${
        state.highlight.key === "categoria" && state.highlight.value === item.label ? "active" : ""
      }" data-highlight-key="categoria" data-highlight-value="${escapeAttr(item.label)}">
        <span class="rank-pos">${i + 1}</span>
        <span class="rank-name">${escapeHtml(item.label)}</span>
        <span class="rank-value">${money.format(item.total)}</span>
      </button>`
          )
          .join("")
      : `<p style="color:var(--text-muted);margin:0">Sem categorias no filtro atual.</p>`;

    const people = aggregate(rows, "nome").slice(0, 15);
    els.peopleRankList.innerHTML = people.length
      ? people
          .map(
            (item, i) => `
      <button type="button" class="rank-item ${
        state.highlight.key === "nome" && state.highlight.value === item.label ? "active" : ""
      }" data-highlight-key="nome" data-highlight-value="${escapeAttr(item.label)}">
        <span class="rank-pos">${i + 1}</span>
        <span class="rank-name">${escapeHtml(item.label)}</span>
        <span class="rank-value">${money.format(item.total)}</span>
      </button>`
          )
          .join("")
      : `<p style="color:var(--text-muted);margin:0">Sem nomes no filtro atual.</p>`;

    [...els.categoryRankList.querySelectorAll("[data-highlight-key]"), ...els.peopleRankList.querySelectorAll("[data-highlight-key]")].forEach((btn) => {
      btn.addEventListener("click", () => {
        toggleHighlight(btn.dataset.highlightKey, btn.dataset.highlightValue);
      });
    });
  }

  function updateInsights(rows) {
    if (!els.insightSummary || !els.insightCards) return;

    if (!rows.length) {
      els.insightSummary.textContent = "Não há registros no filtro atual para gerar insights.";
      els.insightCards.innerHTML = "";
      return;
    }

    const total = rows.reduce((s, r) => s + r.total, 0);
    const qty = rows.reduce((s, r) => s + r.quantidade, 0);
    const avg = total / rows.length;
    const byCat = aggregate(rows, "categoria");
    const byName = aggregate(rows, "nome");
    const byProduct = aggregate(rows, "produto");
    const topCat = byCat[0];
    const topName = byName[0];
    const topProduct = byProduct[0];
    const topCatShare = topCat ? (topCat.total / total) * 100 : 0;
    const concentration = byName.slice(0, 3).reduce((s, r) => s + r.total, 0);
    const concentrationPct = total ? (concentration / total) * 100 : 0;

    els.insightSummary.textContent =
      `Com ${number.format(rows.length)} registros filtrados, o faturamento chega a ${money.format(total)}. ` +
      `A categoria líder é ${topCat?.label || "—"} (${topCatShare.toFixed(1)}% do total)` +
      (topName ? ` e o maior contribuinte individual é ${topName.label}.` : ".");

    const cards = [
      {
        icon: "trending-up",
        title: "Categoria dominante",
        metric: topCat?.label || "—",
        text: topCat
          ? `Concentra ${money.format(topCat.total)} (${topCatShare.toFixed(1)}% do total filtrado).`
          : "Sem dados de categoria.",
      },
      {
        icon: "user-round",
        title: "Maior contribuinte",
        metric: topName?.label || "—",
        text: topName
          ? `Soma ${money.format(topName.total)} em total. Clique no ranking de Nomes para isolar.`
          : "Sem dados de nome.",
      },
      {
        icon: "package-search",
        title: "Produto em destaque",
        metric: topProduct?.label || "—",
        text: topProduct
          ? `Gera ${money.format(topProduct.total)} no recorte atual.`
          : "Sem dados de produto.",
      },
      {
        icon: "gauge",
        title: "Ticket médio",
        metric: money.format(avg),
        text: `Média por registro considerando ${number.format(rows.length)} linhas.`,
      },
      {
        icon: "boxes",
        title: "Volume movimentado",
        metric: number.format(qty),
        text: `Unidades totais no filtro. Relação média de ${(qty / rows.length).toFixed(1)} por registro.`,
      },
      {
        icon: "pie-chart",
        title: "Concentração Top 3",
        metric: `${concentrationPct.toFixed(1)}%`,
        text: `Os 3 maiores nomes representam ${money.format(concentration)} do total filtrado.`,
      },
    ];

    els.insightCards.innerHTML = cards
      .map(
        (c, i) => `
      <article class="insight-card" style="animation-delay:${i * 0.05}s">
        <div class="insight-icon"><i data-lucide="${c.icon}"></i></div>
        <h3>${c.title}</h3>
        <div class="insight-metric">${escapeHtml(c.metric)}</div>
        <p>${escapeHtml(c.text)}</p>
      </article>`
      )
      .join("");

    if (window.lucide) lucide.createIcons();
  }

  function escapeAttr(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll('"', "&quot;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  }

  function updateFilterUI() {
    const chips = [];
    const { categorias, nomes } = state.filters;

    categorias.forEach((c) => chips.push({ kind: "slicer", key: "categorias", value: c, label: `Categoria: ${c}` }));
    nomes.forEach((n) => chips.push({ kind: "slicer", key: "nomes", value: n, label: `Nome: ${n}` }));
    if (hasHighlight()) {
      chips.push({
        kind: "highlight",
        label: `Destaque: ${state.highlight.value}`,
      });
    }

    els.filterChips.innerHTML = chips
      .map((c) => {
        if (c.kind === "highlight") {
          return `
      <span class="chip chip-highlight">
        ${escapeHtml(c.label)}
        <button type="button" data-clear-highlight="1" aria-label="Remover destaque">
          <i data-lucide="x"></i>
        </button>
      </span>`;
        }
        return `
      <span class="chip">
        ${escapeHtml(c.label)}
        <button type="button" data-clear-slicer="${c.key}" data-clear-value="${escapeAttr(c.value)}" aria-label="Remover filtro">
          <i data-lucide="x"></i>
        </button>
      </span>`;
      })
      .join("");

    els.clearFilters.hidden = chips.length === 0;
    if (window.lucide) lucide.createIcons();

    els.filterChips.querySelectorAll("[data-clear-slicer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.clearSlicer;
        const value = btn.dataset.clearValue;
        state.filters[key] = state.filters[key].filter((v) => v !== value);
        renderAll();
      });
    });

    els.filterChips.querySelectorAll("[data-clear-highlight]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.highlight = { key: null, value: null };
        updateFilterUI();
        updateRankLists(getFilteredData());
        refreshCharts();
      });
    });

    renderSlicers();
  }

  function renderSlicers() {
    if (!els.slicerCategoria || !els.slicerNome) return;

    const cats = uniqueSorted("categoria");
    const nomes = uniqueSorted("nome");
    const q = state.slicerNomeQuery.trim().toLowerCase();
    const nomesFiltered = q ? nomes.filter((n) => n.toLowerCase().includes(q)) : nomes;

    if (els.slicerCategoriaCount) {
      els.slicerCategoriaCount.textContent = state.filters.categorias.length
        ? `${state.filters.categorias.length} de ${cats.length}`
        : `Todas (${cats.length})`;
    }
    if (els.slicerNomeCount) {
      els.slicerNomeCount.textContent = state.filters.nomes.length
        ? `${state.filters.nomes.length} de ${nomes.length}`
        : `Todos (${nomes.length})`;
    }

    els.slicerCategoria.innerHTML = cats
      .map((c) => {
        const checked = state.filters.categorias.includes(c);
        return `
      <label class="slicer-item ${checked ? "is-checked" : ""}">
        <input type="checkbox" data-slicer="categorias" value="${escapeAttr(c)}" ${checked ? "checked" : ""} />
        <span class="slicer-check"></span>
        <span class="slicer-text">${escapeHtml(c)}</span>
      </label>`;
      })
      .join("");

    els.slicerNome.innerHTML = nomesFiltered.length
      ? nomesFiltered
          .map((n) => {
            const checked = state.filters.nomes.includes(n);
            return `
      <label class="slicer-item ${checked ? "is-checked" : ""}">
        <input type="checkbox" data-slicer="nomes" value="${escapeAttr(n)}" ${checked ? "checked" : ""} />
        <span class="slicer-check"></span>
        <span class="slicer-text">${escapeHtml(n)}</span>
      </label>`;
          })
          .join("")
      : `<p class="slicer-empty">Nenhum nome encontrado.</p>`;

    els.slicerCategoria.querySelectorAll("input[data-slicer]").forEach((input) => {
      input.addEventListener("change", () => {
        toggleSlicer(input.dataset.slicer, input.value, input.checked);
      });
    });
    els.slicerNome.querySelectorAll("input[data-slicer]").forEach((input) => {
      input.addEventListener("change", () => {
        toggleSlicer(input.dataset.slicer, input.value, input.checked);
      });
    });
  }

  function animateKpis() {
    document.querySelectorAll(".kpi-card").forEach((card) => {
      card.classList.remove("updating");
      void card.offsetWidth;
      card.classList.add("updating");
    });
  }

  function updateKpis(rows) {
    const total = rows.reduce((s, r) => s + r.total, 0);
    const qty = rows.reduce((s, r) => s + r.quantidade, 0);
    const avg = rows.length ? total / rows.length : 0;
    const cats = new Set(rows.map((r) => r.categoria));
    const byCat = aggregate(rows, "categoria");
    const top = byCat[0];

    els.kpiTotal.textContent = money.format(total);
    els.kpiCount.textContent = number.format(rows.length);
    els.kpiAvg.textContent = money.format(avg);
    els.kpiCategories.textContent = number.format(cats.size);
    els.kpiQty.textContent = number.format(qty);
    els.kpiTop.textContent = top ? top.label : "—";

    els.kpiTotalHint.textContent = rows.length ? `${rows.length} registros no filtro` : "Sem dados";
    els.kpiCountHint.textContent = state.raw.length
      ? `de ${number.format(state.raw.length)} no arquivo`
      : "linhas filtradas";
    els.kpiAvgHint.textContent = "média por registro";
    els.kpiCategoriesHint.textContent = "categorias distintas";
    els.kpiQtyHint.textContent = "unidades totais";
    els.kpiTopHint.textContent = top ? money.format(top.total) : "maior faturamento";

    animateKpis();
  }

  function updateTable(rows) {
    els.rowCount.textContent = `${number.format(rows.length)} linha${rows.length === 1 ? "" : "s"}`;

    const limited = rows.slice(0, 100);
    els.tableBody.innerHTML = limited
      .map(
        (r) => `
      <tr>
        <td>${escapeHtml(r.nome)}</td>
        <td><span class="cat-pill">${escapeHtml(r.categoria)}</span></td>
        <td>${escapeHtml(r.produto)}</td>
        <td>${money.format(r.valor)}</td>
        <td>${number.format(r.quantidade)}</td>
        <td>${money.format(r.total)}</td>
      </tr>`
      )
      .join("");

    if (rows.length > 100) {
      els.tableBody.insertAdjacentHTML(
        "beforeend",
        `<tr><td colspan="6" style="color:var(--text-muted);text-align:center">
          Exibindo 100 de ${number.format(rows.length)} registros filtrados
        </td></tr>`
      );
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function formatShortMoney(v) {
    if (!Number.isFinite(v)) return "";
    if (Math.abs(v) >= 1000000) return `R$ ${(v / 1000000).toFixed(1)}M`;
    if (Math.abs(v) >= 1000) return `R$ ${(v / 1000).toFixed(1)}k`;
    return money.format(v);
  }

  function labelColor() {
    return isDark() ? "#e8f0eb" : "#15231c";
  }

  function barDataLabels(orientation = "vertical") {
    const isVertical = orientation === "vertical";
    return {
      display: true,
      anchor: "end",
      align: isVertical ? "top" : "right",
      offset: 2,
      clamp: true,
      clip: false,
      color: labelColor,
      font: {
        weight: "700",
        size: 10,
        family: "'DM Sans', sans-serif",
      },
      formatter: (value) => formatShortMoney(value),
    };
  }

  function donutDataLabels(values) {
    const sum = values.reduce((a, b) => a + b, 0) || 1;
    return {
      display: true,
      color: "#fff",
      textAlign: "center",
      textStrokeColor: "rgba(0,0,0,0.35)",
      textStrokeWidth: 3,
      font: {
        weight: "700",
        size: 10,
        family: "'DM Sans', sans-serif",
      },
      formatter: (value) => {
        const pct = (value / sum) * 100;
        if (pct < 5) return "";
        return `${formatShortMoney(value)}\n${pct.toFixed(0)}%`;
      },
    };
  }

  function commonOptions(extra = {}) {
    const basePlugins = {
      legend: { display: false },
      tooltip: {
        backgroundColor: isDark() ? "#0b1210" : "#15231c",
        titleFont: { family: "'Outfit', sans-serif", weight: "600" },
        bodyFont: { family: "'DM Sans', sans-serif" },
        padding: 12,
        cornerRadius: 10,
        callbacks: {
          label: (ctx) => ` ${money.format(ctx.parsed.y ?? ctx.parsed.x ?? ctx.parsed)}`,
        },
      },
      datalabels: { display: false },
    };

    const { plugins: extraPlugins = {}, ...rest } = extra;

    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: {
        duration: 650,
        easing: "easeOutQuart",
      },
      plugins: {
        ...basePlugins,
        ...extraPlugins,
        legend: {
          ...basePlugins.legend,
          ...(extraPlugins.legend || {}),
        },
        tooltip: {
          ...basePlugins.tooltip,
          ...(extraPlugins.tooltip || {}),
          callbacks: {
            ...basePlugins.tooltip.callbacks,
            ...((extraPlugins.tooltip && extraPlugins.tooltip.callbacks) || {}),
          },
        },
        datalabels: {
          ...basePlugins.datalabels,
          ...(extraPlugins.datalabels || {}),
        },
      },
      ...rest,
    };
  }

  function destroyCharts() {
    Object.keys(state.charts).forEach((k) => {
      if (state.charts[k]) {
        state.charts[k].destroy();
        state.charts[k] = null;
      }
    });
  }

  function buildCategoryChart(rows) {
    const data = aggregate(rows, "categoria");
    const labels = data.map((d) => d.label);
    const values = data.map((d) => d.total);
    const borders = bordersFor(labels, "categoria", rows);

    const ctx = document.getElementById("chartCategory");
    state.charts.category = new Chart(ctx, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Total",
            data: values,
            backgroundColor: colorsFor(labels, "categoria", rows, (_l, i) => PALETTE[i % PALETTE.length]),
            borderWidth: borders.borderWidth,
            borderColor: borders.borderColor,
            borderRadius: 10,
            borderSkipped: false,
            maxBarThickness: 48,
          },
        ],
      },
      options: commonOptions({
        layout: { padding: { top: 22 } },
        plugins: {
          datalabels: barDataLabels("vertical"),
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { maxRotation: 0 },
          },
          y: {
            beginAtZero: true,
            grace: "8%",
            grid: { color: isDark() ? "rgba(232,240,235,0.06)" : "rgba(15,31,23,0.06)" },
            ticks: {
              callback: (v) =>
                v >= 1000 ? `R$ ${(v / 1000).toFixed(0)}k` : money.format(v),
            },
          },
        },
        onClick: (_evt, elements) => {
          if (!elements.length) return;
          const label = labels[elements[0].index];
          toggleHighlight("categoria", label);
        },
        onHover: (event, elements) => {
          event.native.target.style.cursor = elements.length ? "pointer" : "default";
        },
      }),
    });
  }

  function buildDonutChart(rows) {
    const data = aggregate(rows, "categoria");
    const labels = data.map((d) => d.label);
    const values = data.map((d) => d.total);

    const ctx = document.getElementById("chartDonut");
    state.charts.donut = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels,
        datasets: [
          {
            data: values,
            backgroundColor: colorsFor(labels, "categoria", rows, (_l, i) => PALETTE[i % PALETTE.length]),
            borderWidth: 0,
            hoverOffset: 10,
          },
        ],
      },
      options: commonOptions({
        cutout: "58%",
        plugins: {
          legend: {
            display: true,
            position: "bottom",
            labels: {
              usePointStyle: true,
              pointStyle: "circle",
              padding: 14,
              font: { size: 11 },
            },
          },
          tooltip: {
            backgroundColor: isDark() ? "#0b1210" : "#15231c",
            callbacks: {
              label: (ctx) => {
                const sum = values.reduce((a, b) => a + b, 0) || 1;
                const pct = ((ctx.parsed / sum) * 100).toFixed(1);
                return ` ${money.format(ctx.parsed)} (${pct}%)`;
              },
            },
          },
          datalabels: donutDataLabels(values),
        },
        onClick: (_evt, elements) => {
          if (!elements.length) return;
          toggleHighlight("categoria", labels[elements[0].index]);
        },
        onHover: (event, elements) => {
          event.native.target.style.cursor = elements.length ? "pointer" : "default";
        },
      }),
    });
  }

  function buildNamesChart(rows) {
    const data = aggregate(rows, "nome").slice(0, 10).reverse();
    const labels = data.map((d) => d.label);
    const values = data.map((d) => d.total);
    const borders = bordersFor(labels, "nome", rows);

    const ctx = document.getElementById("chartNames");
    state.charts.names = new Chart(ctx, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Total",
            data: values,
            backgroundColor: colorsFor(labels, "nome", rows, () => "#1a9b63"),
            borderWidth: borders.borderWidth,
            borderColor: borders.borderColor,
            borderRadius: 8,
            borderSkipped: false,
            maxBarThickness: 22,
          },
        ],
      },
      options: commonOptions({
        indexAxis: "y",
        layout: { padding: { right: 48 } },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: isDark() ? "#0b1210" : "#15231c",
            callbacks: {
              label: (ctx) => ` ${money.format(ctx.parsed.x)}`,
            },
          },
          datalabels: barDataLabels("horizontal"),
        },
        scales: {
          x: {
            beginAtZero: true,
            grace: "12%",
            grid: { color: isDark() ? "rgba(232,240,235,0.06)" : "rgba(15,31,23,0.06)" },
            ticks: {
              callback: (v) =>
                v >= 1000 ? `R$ ${(v / 1000).toFixed(0)}k` : money.format(v),
            },
          },
          y: {
            grid: { display: false },
            ticks: {
              callback(value) {
                const label = this.getLabelForValue(value);
                return label.length > 18 ? `${label.slice(0, 16)}…` : label;
              },
            },
          },
        },
        onClick: (_evt, elements) => {
          if (!elements.length) return;
          toggleHighlight("nome", labels[elements[0].index]);
        },
        onHover: (event, elements) => {
          event.native.target.style.cursor = elements.length ? "pointer" : "default";
        },
      }),
    });
  }

  function buildProductChart(rows) {
    const data = aggregate(rows, "produto").slice(0, 8);
    const labels = data.map((d) => d.label);
    const values = data.map((d) => d.total);
    const borders = bordersFor(labels, "produto", rows);

    const ctx = document.getElementById("chartProduct");
    state.charts.product = new Chart(ctx, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Total",
            data: values,
            backgroundColor: colorsFor(labels, "produto", rows, (_l, i) => PALETTE[(i + 2) % PALETTE.length]),
            borderWidth: borders.borderWidth,
            borderColor: borders.borderColor,
            borderRadius: 10,
            borderSkipped: false,
            maxBarThickness: 42,
          },
        ],
      },
      options: commonOptions({
        layout: { padding: { top: 22 } },
        plugins: {
          datalabels: barDataLabels("vertical"),
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              maxRotation: 45,
              minRotation: 0,
              callback(value) {
                const label = this.getLabelForValue(value);
                return label.length > 10 ? `${label.slice(0, 9)}…` : label;
              },
            },
          },
          y: {
            beginAtZero: true,
            grace: "8%",
            grid: { color: isDark() ? "rgba(232,240,235,0.06)" : "rgba(15,31,23,0.06)" },
            ticks: {
              callback: (v) =>
                v >= 1000 ? `R$ ${(v / 1000).toFixed(0)}k` : money.format(v),
            },
          },
        },
        onClick: (_evt, elements) => {
          if (!elements.length) return;
          toggleHighlight("produto", labels[elements[0].index]);
        },
        onHover: (event, elements) => {
          event.native.target.style.cursor = elements.length ? "pointer" : "default";
        },
      }),
    });
  }

  function refreshCharts() {
    if (!state.raw.length) return;
    chartDefaults();
    const rows = getFilteredData();
    destroyCharts();

    const section = state.section;
    if (section === "overview" || section === "categories") {
      buildCategoryChart(rows);
      buildDonutChart(rows);
      buildProductChart(rows);
    }
    if (section === "overview" || section === "people") {
      buildNamesChart(rows);
    }
  }

  function renderAll() {
    const hasData = state.raw.length > 0;
    els.emptyState.hidden = hasData;

    if (!hasData) {
      destroyCharts();
      updateKpis([]);
      updateTable([]);
      updateFilterUI();
      updateRankLists([]);
      updateInsights([]);
      return;
    }

    const rows = getFilteredData();
    updateFilterUI();
    updateKpis(rows);
    updateTable(rows);
    updateRankLists(rows);
    updateInsights(rows);
    refreshCharts();
  }

  function loadFromText(text, sourceLabel) {
    const parsed = Papa.parse(text, {
      header: true,
      skipEmptyLines: true,
    });

    if (parsed.errors?.length && !parsed.data?.length) {
      showToast("Erro ao ler o CSV. Verifique o arquivo.", "error");
      return;
    }

    const rows = parsed.data
      .map(normalizeRow)
      .filter((r) => r.nome || r.categoria || r.total);

    if (!rows.length) {
      showToast("Nenhum registro válido encontrado.", "error");
      return;
    }

    state.raw = rows;
    state.filters.categorias = [];
    state.filters.nomes = [];
    state.highlight = { key: null, value: null };
    state.slicerNomeQuery = "";
    if (els.slicerNomeSearch) els.slicerNomeSearch.value = "";
    renderAll();
    showToast(`${rows.length} registros carregados${sourceLabel ? ` de ${sourceLabel}` : ""}.`);
  }

  function handleFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => loadFromText(String(reader.result), file.name);
    reader.onerror = () => showToast("Falha ao ler o arquivo.", "error");
    reader.readAsText(file, "UTF-8");
  }

  async function tryAutoLoad() {
    try {
      const res = await fetch("dados_aleatorios.csv", { cache: "no-store" });
      if (!res.ok) throw new Error("not found");
      const text = await res.text();
      loadFromText(text, "dados_aleatorios.csv");
    } catch {
      els.emptyState.hidden = false;
      if (window.lucide) lucide.createIcons();
    }
  }

  function bindEvents() {
    els.fileInput.addEventListener("change", (e) => handleFile(e.target.files?.[0]));
    els.fileInputEmpty.addEventListener("change", (e) => handleFile(e.target.files?.[0]));

    els.reloadBtn.addEventListener("click", () => {
      els.reloadBtn.style.transition = "transform 0.5s ease";
      els.reloadBtn.style.transform = "rotate(360deg)";
      setTimeout(() => {
        els.reloadBtn.style.transform = "";
      }, 500);
      tryAutoLoad();
    });

    let searchTimer;
    els.searchInput.addEventListener("input", (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.filters.search = e.target.value;
        renderAll();
      }, 180);
    });

    els.clearFilters.addEventListener("click", () => {
      state.filters.categorias = [];
      state.filters.nomes = [];
      state.highlight = { key: null, value: null };
      renderAll();
      showToast("Filtros e destaques limpos.");
    });

    if (els.slicerNomeSearch) {
      let slicerTimer;
      els.slicerNomeSearch.addEventListener("input", (e) => {
        clearTimeout(slicerTimer);
        slicerTimer = setTimeout(() => {
          state.slicerNomeQuery = e.target.value;
          renderSlicers();
        }, 120);
      });
    }

    document.querySelectorAll("[data-slicer-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.slicerKey;
        const action = btn.dataset.slicerAction;
        if (action === "clear") clearSlicer(key);
        if (action === "all") {
          const field = key === "categorias" ? "categoria" : "nome";
          selectAllSlicer(key, uniqueSorted(field));
        }
      });
    });

    els.themeToggle.addEventListener("click", () => {
      setTheme(isDark() ? "light" : "dark");
    });

    els.menuToggle.addEventListener("click", () => {
      els.sidebar.classList.toggle("open");
    });

    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchSection(btn.dataset.section);
      });
    });

    document.addEventListener("click", (e) => {
      if (
        window.innerWidth <= 980 &&
        els.sidebar.classList.contains("open") &&
        !els.sidebar.contains(e.target) &&
        !els.menuToggle.contains(e.target)
      ) {
        els.sidebar.classList.remove("open");
      }
    });
  }

  function init() {
    const saved = localStorage.getItem("datapulse-theme");
    document.documentElement.setAttribute("data-theme", saved || "dark");
    chartDefaults();
    bindEvents();
    switchSection("overview");
    if (window.lucide) lucide.createIcons();
    tryAutoLoad();
  }

  init();
})();
