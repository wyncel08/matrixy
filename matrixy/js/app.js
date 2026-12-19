(function () {
  "use strict";

  const toolOrder = ["calculator", "solver", "eigen", "transform", "imagelab", "pagerank", "regression"];
  const tools = toolOrder.map(id => window.LALTools[id]);
  const historyKey = "matrixy:history";
  const countKey = "matrixy:calculation-count";
  const themeKey = "matrixy:theme";
  const legacyStorageKeys = {
    [historyKey]: "linear-algebra-lab:history",
    [countKey]: "linear-algebra-lab:calculation-count",
    [themeKey]: "linear-algebra-lab:theme"
  };
  let memoryHistory = [];
  let memoryCount = 0;
  let pendingInput = null;
  let renderedRoute = "";
  let historyTimer;
  let toolsMenuWrapper = null;
  let toolsMenuButton = null;
  let toolsMenuElement = null;
  let toolsMenuHoverSuppressed = false;
  let toolsMenuOpenedByHover = false;
  let toolsMenuHoverCloseTimer = null;

  // Close the tools dropdown, clear focus from hidden links, and suppress hover reopening.
  function closeToolsMenu() {
    if (!toolsMenuWrapper || !toolsMenuButton || !toolsMenuElement) return;
    toolsMenuWrapper.classList.remove("open");
    toolsMenuWrapper.open = false;
    toolsMenuButton.setAttribute("aria-expanded", "false");
    const activeElement = document.activeElement;
    if (activeElement && toolsMenuElement.contains(activeElement)) activeElement.blur();
    toolsMenuOpenedByHover = false;
    toolsMenuHoverSuppressed = true;
    toolsMenuWrapper.classList.add("suppress-hover");
    if (!toolsMenuWrapper.matches(":hover")) {
      toolsMenuHoverSuppressed = false;
      toolsMenuWrapper.classList.remove("suppress-hover");
    }
  }

  // Open the menu through one JS-controlled state for click, keyboard, and desktop hover.
  function openToolsMenu(openedByHover) {
    if (!toolsMenuWrapper || !toolsMenuButton || !toolsMenuElement ||
        (openedByHover && toolsMenuHoverSuppressed)) return;
    toolsMenuWrapper.classList.add("open");
    toolsMenuWrapper.open = true;
    toolsMenuButton.setAttribute("aria-expanded", "true");
    toolsMenuOpenedByHover = Boolean(openedByHover);
  }

  // Cancel a pending hover close when the pointer returns to the wrapper.
  function cancelToolsMenuHoverClose() {
    if (toolsMenuHoverCloseTimer !== null) {
      window.clearTimeout(toolsMenuHoverCloseTimer);
      toolsMenuHoverCloseTimer = null;
    }
  }

  // Escape dynamic text before inserting it into HTML templates.
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
  }

  // Build a bracketed monospace table for a numeric matrix.
  function matrixHTML(matrix, highlight, fractions) {
    const rows = matrix.map((row, rowIndex) => {
      const changed = highlight && (highlight.rows || []).includes(rowIndex);
      return '<tr' + (changed ? ' class="changed-row"' : "") + ">" + row.map((value, colIndex) => {
        const pivot = highlight && (highlight.cells || []).some(cell => cell[0] === rowIndex && cell[1] === colIndex);
        const displayed = fractions && window.LALSteps ? window.LALSteps.fraction(value) : LALMath.formatNumber(value);
        return '<td' + (pivot ? ' class="pivot-highlight"' : "") + ">" + displayed + "</td>";
      }).join("") + "</tr>";
    }).join("");
    return '<span class="matrix-wrap" aria-label="matrix"><span class="matrix-bracket left"></span>' +
      '<table class="matrix">' + rows + '</table><span class="matrix-bracket right"></span></span>';
  }

  // Display a readable, escaped validation or computation error.
  function showError(element, error) {
    const message = friendlyError(error && error.message ? error.message : error);
    element.innerHTML = '<p class="error">' + escapeHtml(message) + "</p>";
  }

  // Keep validation meaning intact while presenting common input mistakes in a friendlier voice.
  function friendlyError(value) {
    const message = String(value);
    if (/requires a square matrix/i.test(message)) return "Oops! That matrix isn't square.";
    if (/requires matrices of equal size/i.test(message)) {
      return "Hmm, the sizes don't match. Check your rows and columns.";
    }
    if (/columns of A to equal the rows of B/i.test(message)) {
      return "Hmm, matrix multiplication needs A's columns to match B's rows.";
    }
    if (/Every row must have the same number of entries/i.test(message)) {
      return "Hmm, the rows have different numbers of entries. Check the row lengths.";
    }
    if (/contains a non-numeric entry/i.test(message)) {
      return "Oops! One of the entries isn't a number.";
    }
    if (/^Oops!|^Hmm,/i.test(message)) return message;
    return "Oops! " + message;
  }

  // Read an optional localStorage value while tolerating private or blocked storage.
  function storageRead(key) {
    try {
      const current = window.localStorage.getItem(key);
      if (current !== null || !legacyStorageKeys[key]) return current;
      const legacy = window.localStorage.getItem(legacyStorageKeys[key]);
      if (legacy !== null) {
        window.localStorage.setItem(key, legacy);
        window.localStorage.removeItem(legacyStorageKeys[key]);
      }
      return legacy;
    }
    catch (error) {
      console.warn("Local storage is unavailable; this session will use memory only.", error);
      return null;
    }
  }

  // Save an optional localStorage value without preventing the app from running.
  function storageWrite(key, value) {
    try { window.localStorage.setItem(key, value); return true; }
    catch (error) {
      console.warn("Local storage is unavailable; this session will use memory only.", error);
      return false;
    }
  }

  // Load valid stored calculation entries and safely fall back to in-memory state.
  function getHistory() {
    const stored = storageRead(historyKey);
    if (stored === null) return memoryHistory.slice();
    try {
      const entries = JSON.parse(stored);
      return Array.isArray(entries) ? entries.filter(entry =>
        entry && typeof entry.toolId === "string" && entry.time && entry.input !== undefined).slice(0, 20) : [];
    } catch (error) {
      console.warn("Saved calculation history was invalid and has been ignored.", error);
      return memoryHistory.slice();
    }
  }

  // Record a calculation, keeping only the newest 20 entries and a lifetime count.
  function recordHistory(toolId, input, result) {
    const entry = {
      toolId,
      input,
      result: String(result || "Calculation completed"),
      time: new Date().toISOString()
    };
    memoryHistory = [entry].concat(getHistory()).slice(0, 20);
    memoryCount = getCalculationCount() + 1;
    storageWrite(historyKey, JSON.stringify(memoryHistory));
    storageWrite(countKey, String(memoryCount));
  }

  // Return the all-time calculation count, falling back to the saved history length.
  function getCalculationCount() {
    const stored = storageRead(countKey);
    if (stored === null) return Math.max(memoryCount, getHistory().length);
    const count = Number(stored);
    return Number.isFinite(count) && count >= 0 ? count : getHistory().length;
  }

  // Remove saved history and reset the session counters.
  function clearHistory() {
    memoryHistory = [];
    memoryCount = 0;
    try {
      window.localStorage.removeItem(historyKey);
      window.localStorage.removeItem(countKey);
      window.localStorage.removeItem(legacyStorageKeys[historyKey]);
      window.localStorage.removeItem(legacyStorageKeys[countKey]);
    } catch (error) {
      console.warn("Local storage could not be cleared; clearing in-memory history instead.", error);
    }
  }

  // Navigate to a route and optionally provide history data to the tool being reopened.
  function navigate(route, input) {
    pendingInput = input === undefined ? null : input;
    if (location.hash === route) renderRoute();
    else location.hash = route;
  }

  // Return a friendly label for a tool id, including old entries for unavailable ids.
  function toolName(id) {
    const tool = window.LALTools[id];
    return tool ? tool.name : id;
  }

  // Format a saved time using the browser's locale without trusting stored markup.
  function formatTime(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Unknown time" : date.toLocaleString();
  }

  // Render the activity list shared by the dashboard and the full history page.
  function renderActivity(entries, limit) {
    if (!entries.length) return emptyState("Nothing here yet! Try solving a problem.");
    return '<div class="history-list">' + entries.slice(0, limit).map((entry, index) => {
      return '<article class="history-item"><div><strong>' + escapeHtml(toolName(entry.toolId)) +
        '</strong><p>' + escapeHtml(entry.result) + " · " + escapeHtml(formatTime(entry.time)) +
        '</p></div><div class="history-actions"><button class="secondary" data-open-history="' + index +
        '">Reopen</button></div></article>';
    }).join("") + "</div>";
  }

  // Pair the friendly empty-state prompt with the accessible Matrixy logo.
  function emptyState(message) {
    return '<div class="empty-state"><img src="matrixy.png" alt="Matrixy smiling logo" width="64" height="64">' +
      "<p>" + escapeHtml(message) + "</p></div>";
  }

  // Create the seven tool cards with inline vector icons and concept labels.
  function renderToolCards() {
    return '<div class="tool-grid">' + tools.map(tool =>
      '<article class="card tool-card"><span class="tool-icon">' + tool.icon + "</span><h3>" +
      escapeHtml(tool.name) + "</h3><p>" + escapeHtml(tool.description) +
      '</p><div class="card-bottom"><span class="concept-tag">' + escapeHtml(tool.concept) +
      '</span><a class="button secondary" href="' + tool.route + '">Open</a></div></article>').join("") + "</div>";
  }

  const concepts = [
    { name: "Matrix operations", definition: "Entrywise addition and subtraction combine same-sized matrices; multiplication composes linear maps by row-column dot products.", formula: "(AB)ᵢⱼ = Σₖ aᵢₖbₖⱼ", example: "If A is 2×3 and B is 3×2, AB is defined and is 2×2." },
    { name: "Determinant", definition: "A scalar that measures signed area or volume scaling and detects whether a square matrix is invertible.", formula: "For 2×2 A: det(A) = ad − bc", example: "det([[2,1],[5,3]]) = 2·3 − 1·5 = 1." },
    { name: "Inverse", definition: "The inverse reverses the action of an invertible square matrix.", formula: "AA⁻¹ = A⁻¹A = I", example: "The inverse of [[2,1],[5,3]] is [[3,−1],[−5,2]]." },
    { name: "RREF", definition: "Reduced row-echelon form uses elementary row operations to expose pivots and solve systems.", formula: "Pivot entries are 1 and are the only nonzero entries in their columns.", example: "[[1,0|5],[0,1|3]] represents x₁=5 and x₂=3." },
    { name: "Rank", definition: "The rank is the number of pivot columns, equivalently the dimension of the column space.", formula: "rank(A) = number of pivots in RREF(A)", example: "A 3×3 identity matrix has rank 3." },
    { name: "Eigenvalues and eigenvectors", definition: "An eigenvector keeps its direction under a square linear map, scaled by its eigenvalue.", formula: "Av = λv, with v ≠ 0", example: "For diag(2,3), the coordinate vectors have eigenvalues 2 and 3." },
    { name: "Linear transformation", definition: "A linear map preserves addition and scalar multiplication; a matrix represents the map in coordinates.", formula: "T(u + v) = T(u) + T(v), T(cu) = cT(u)", example: "[[0,−1],[1,0]] rotates each vector 90° counterclockwise." },
    { name: "Markov matrix", definition: "A column-stochastic matrix has nonnegative entries and each column sums to one, so it updates probability vectors.", formula: "pₖ₊₁ = Mpₖ", example: "Each column of the PageRank transition matrix gives a page's destination probabilities." },
    { name: "Least squares", definition: "Least squares chooses model coefficients that minimize the sum of squared residuals.", formula: "AᵀAc = Aᵀy", example: "Points (1,2), (2,4), (3,6) fit the line y=2x exactly." }
  ];

  // Render an overview and live-updating quick calculator on the dashboard.
  function renderDashboard() {
    const history = getHistory();
    const counts = {};
    history.forEach(entry => { counts[entry.toolId] = (counts[entry.toolId] || 0) + 1; });
    const mostUsed = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    const last = history[0];
    const daily = concepts[Math.floor(Math.random() * concepts.length)];
    document.querySelector("#app").innerHTML = `
      <section class="hero hero-grid">
        <div><p class="eyebrow">MATH 018 · Long Exam 2</p><h1>Matrixy</h1>
          <p class="subtitle">A hands-on workspace for exploring matrices, systems, eigenvectors, transformations, and data models.</p>
          <a class="button" href="#/tools/calculator">Start with the Matrix Calculator <span aria-hidden="true">→</span></a>
          <a class="button secondary" href="#/solve-any">Solve a problem step by step</a>
        </div>
        <div class="hero-art" aria-hidden="true"><svg viewBox="0 0 240 200" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M37 33h54v54H37zM149 33h54v54h-54zM37 113h54v54H37zM149 113h54v54h-54z"/>
          <path d="m91 60 58 0M64 87v26M176 87v26M91 140h58" stroke-dasharray="5 6"/>
          <path d="m114 48 13 12-13 12M164 100l12 13 12-13M138 128l13 12-13 12"/>
          <circle cx="64" cy="60" r="8" fill="currentColor"/><circle cx="176" cy="60" r="8" fill="currentColor"/>
        </svg></div>
      </section>
      <section class="stats-grid" aria-label="Lab statistics">
        <div class="stat-card"><span class="stat-value">7</span><span class="stat-label">Interactive tools</span></div>
        <div class="stat-card"><span class="stat-value">${getCalculationCount()}</span><span class="stat-label">Calculations done</span></div>
        <div class="stat-card"><span class="stat-value">${escapeHtml(mostUsed ? toolName(mostUsed) : "—")}</span><span class="stat-label">Most-used tool (recent history)</span></div>
        <div class="stat-card"><span class="stat-value">${escapeHtml(last ? toolName(last.toolId) : "—")}</span><span class="stat-label">Last tool used</span></div>
      </section>
      <div class="section-heading"><h2>Explore the tools</h2><a href="#/learn">Browse the glossary →</a></div>
      ${renderToolCards()}
      <section class="panel space-top"><h2>Solve Any Problem</h2>
        <p>Choose a matrix, system, eigenvalue, transformation, PageRank, or least-squares problem and work through its solution.</p>
        <a class="button" href="#/solve-any">Open the step-by-step solver</a></section>
      <section class="dashboard-lower">
        <div class="panel"><h2>Quick calculator</h2><p class="hint">Enter compatible 2×2 or 3×3 matrices; results update as you type.</p>
          <div class="quick-grid">
            <div class="field"><label for="quick-a">Matrix A</label><textarea id="quick-a" spellcheck="false">2 1\n5 3</textarea></div>
            <div class="field"><label for="quick-b">Matrix B</label><textarea id="quick-b" spellcheck="false">1 4\n0 2</textarea></div>
          </div><div id="quick-result" class="result" aria-live="polite"></div>
        </div>
        <div class="panel"><div class="section-heading"><h2>Recent activity</h2><a href="#/history">View all</a></div>
          <div id="recent-activity">${renderActivity(history, 5)}</div></div>
      </section>
      <section class="panel space-top"><p class="eyebrow">Concept of the day</p>
        <h2>${escapeHtml(daily.name)}</h2><p>${escapeHtml(daily.definition)}</p>
        <p class="mono">${escapeHtml(daily.formula)}</p><a href="#/learn">Explore the glossary →</a>
      </section>`;
    bindHistoryButtons(document.querySelector("#app"));
    bindQuickCalculator();
  }

  // Calculate determinant, inverse, and product when either dashboard matrix changes.
  function bindQuickCalculator() {
    const app = document.querySelector("#app");
    const aField = app.querySelector("#quick-a");
    const bField = app.querySelector("#quick-b");
    const output = app.querySelector("#quick-result");
    function calculate(shouldRecord) {
      try {
        const a = LALMath.parseMatrix(aField.value);
        const b = LALMath.parseMatrix(bField.value);
        if (a.length !== a[0].length || b.length !== b[0].length ||
            ![2, 3].includes(a.length) || ![2, 3].includes(b.length)) {
          throw new Error("Enter square 2×2 or 3×3 matrices.");
        }
        let inverseOutput;
        try { inverseOutput = matrixHTML(LALMath.inverse(a)); }
        catch (error) { inverseOutput = '<span class="error">Oops! This matrix is singular, so it has no inverse.</span>'; }
        let productOutput;
        try { productOutput = matrixHTML(LALMath.multiplyMatrices(a, b)); }
        catch (error) { productOutput = '<span class="error">' + escapeHtml(friendlyError(error.message)) + "</span>"; }
        output.innerHTML = "<p>det(A) = <span class=\"mono\">" + LALMath.formatNumber(LALMath.determinant(a)) +
          "</span></p><p>A⁻¹: " + inverseOutput + "</p><p>A × B: " + productOutput + "</p>";
        LALSteps.renderPanel(output, LALSteps.solve("determinant", { a }));
        try { LALSteps.renderPanel(output, LALSteps.solve("inverse", { a })); }
        catch (error) { console.warn("Inverse step generation failed.", error); }
        try { LALSteps.renderPanel(output, LALSteps.solve("multiplication", { a, b })); }
        catch (error) { console.warn("Product step generation failed.", error); }
        if (shouldRecord) {
          clearTimeout(historyTimer);
          historyTimer = setTimeout(() => {
            recordHistory("calculator", { a: aField.value, b: bField.value, operation: "quick" }, "Quick calculator updated");
          }, 900);
        }
      } catch (error) { showError(output, error); }
    }
    aField.addEventListener("input", () => calculate(true));
    bField.addEventListener("input", () => calculate(true));
    calculate(false);
  }

  // Render glossary entries and filter them by name, definition, formula, or example.
  function renderLearn() {
    document.querySelector("#app").innerHTML = `
      <header><p class="eyebrow">Learn</p><h1>Linear Algebra Glossary</h1>
        <p class="subtitle">A quick reference for the ideas used throughout the lab.</p></header>
      <div class="field search-field"><label for="concept-search">Search concepts</label>
        <input id="concept-search" type="search" placeholder="Try “eigenvector” or “AᵀA”"></div>
      <div id="glossary-list" class="split-grid"></div>`;
    const search = document.querySelector("#concept-search");
    const list = document.querySelector("#glossary-list");
    function update() {
      const query = search.value.toLowerCase().trim();
      const matches = concepts.filter(concept =>
        [concept.name, concept.definition, concept.formula, concept.example].join(" ").toLowerCase().includes(query));
      list.innerHTML = matches.length ? matches.map(concept =>
        '<article class="card glossary-item"><h3>' + escapeHtml(concept.name) + "</h3><p>" +
        escapeHtml(concept.definition) + '</p><p class="mono">' + escapeHtml(concept.formula) +
        "</p><p><strong>Example:</strong> " + escapeHtml(concept.example) + "</p></article>").join("") :
        emptyState("No concepts found. Try a different search, or solve a problem.");
    }
    search.addEventListener("input", update);
    update();
  }

  // Display all saved calculations, with reopen and clear controls.
  function renderHistoryPage() {
    const entries = getHistory();
    document.querySelector("#app").innerHTML = `
      <header class="tool-head"><div><p class="eyebrow">Your workspace</p><h1>Calculation History</h1>
        <p class="subtitle">Your most recent 20 calculations are stored in this browser.</p></div>
        <button class="secondary" id="clear-history" ${entries.length ? "" : "disabled"}>Clear all history</button>
      </header><div id="history-page-list">${renderActivity(entries, 20)}</div>`;
    bindHistoryButtons(document.querySelector("#app"));
    document.querySelector("#clear-history").addEventListener("click", () => {
      clearHistory();
      renderHistoryPage();
    });
  }

  // Attach reopen actions to history entries, passing original inputs into their tool.
  function bindHistoryButtons(root) {
    root.querySelectorAll("[data-open-history]").forEach(button => {
      button.addEventListener("click", () => {
        const entry = getHistory()[Number(button.dataset.openHistory)];
        if (entry && window.LALTools[entry.toolId]) navigate(window.LALTools[entry.toolId].route, entry.input);
      });
    });
  }

  // Show project objectives, the team, and acknowledgements.
  function renderAbout() {
    const teamGroups = [
      {
        name: "Coding",
        members: [
          ["WS", "Wyncel Salomia", "Developer"],
          ["EM", "Emmanuel Mutas", "Developer"]
        ]
      },
      {
        name: "Documentation",
        members: [
          ["HS", "Hesed Suñga", "Documentation"],
          ["RM", "Ralph Manangat", "Documentation"],
          ["RL", "Rhian Lagman", "Documentation"],
          ["SA", "Samantha Arig", "Documentation"]
        ]
      }
    ];
    document.querySelector("#app").innerHTML = `
      <header><p class="eyebrow">About the project</p><h1>Matrixy</h1>
        <p class="brand-tagline">Your friendly matrix buddy</p>
        <p class="subtitle">A browser-based programming project for MATH 018 · Long Exam 2.</p></header>
      <section class="panel"><h2>Team</h2><p class="hint">The people behind Matrixy.</p>
        <div class="about-groups">${teamGroups.map(group =>
          '<section class="about-team-group"><h3 class="eyebrow team-group-title">' + group.name + '</h3>' +
          '<div class="about-team">' + group.members.map(member =>
            '<article class="member-card"><span class="member-initials" aria-hidden="true">' + member[0] +
            '</span><div><strong>' + member[1] + '</strong><span>Role: ' + member[2] +
            '</span></div></article>').join("") + '</div></section>').join("")}</div></section>
      <section class="panel space-top"><h2>Project objectives</h2>
        <ul><li>Connect linear algebra ideas to visible, interactive computations.</li>
        <li>Make intermediate matrices and row operations explorable rather than hidden.</li>
        <li>Demonstrate transformations, Markov processes, and least-squares modeling with vanilla browser APIs.</li>
        <li>Keep the project easy to run, inspect, and explain without external dependencies.</li></ul></section>
      <section class="panel space-top"><h2>References &amp; acknowledgements</h2>
        <ul><li>David C. Lay, Steven R. Lay, and Judi J. McDonald, <em>Linear Algebra and Its Applications</em> — general reference; confirm the edition used in class.</li>
        <li>MDN Web Docs — reference for HTML, CSS, JavaScript, canvas, and browser storage APIs.</li>
        <li>AI tools used: AI-assisted coding suggestions and explanations; the project team should review, test, and acknowledge the tools used for its submission.</li></ul></section>`;
  }

  // Render a concise not-found page for unsupported hash routes.
  function renderNotFound() {
    document.querySelector("#app").innerHTML =
      '<section class="panel not-found"><div class="code">404</div><h1>Page not found</h1>' +
      '<p class="subtitle">That lab page does not exist. Head back to the dashboard to continue.</p>' +
      '<a class="button" href="#/dashboard">Back to dashboard</a></section>';
  }

  // Render the current route from the URL fragment and update active navigation state.
  function renderRoute() {
    closeToolsMenu();
    const route = location.hash || "#/dashboard";
    if (route === renderedRoute && pendingInput === null) return;
    renderedRoute = route;
    document.querySelectorAll("[data-nav-route]").forEach(link => {
      if (link.dataset.navRoute === route) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    const toolsLink = document.querySelector(".tools-dropdown > summary");
    if (tools.some(item => item.route === route)) toolsLink.setAttribute("aria-current", "page");
    else toolsLink.removeAttribute("aria-current");
    const app = document.querySelector("#app");
    const tool = tools.find(item => item.route === route);
    if (tool) {
      const input = pendingInput;
      pendingInput = null;
      app.innerHTML = "";
      tool.mount(app, { input });
    } else if (route === "#/solve-any" && window.LALTools.solveany) {
      const input = pendingInput;
      pendingInput = null;
      app.innerHTML = "";
      window.LALTools.solveany.mount(app, { input });
    } else if (route === "#/dashboard" || route === "" || route === "#") {
      pendingInput = null;
      renderDashboard();
    } else if (route === "#/learn") {
      pendingInput = null;
      renderLearn();
    } else if (route === "#/history") {
      pendingInput = null;
      renderHistoryPage();
    } else if (route === "#/about") {
      pendingInput = null;
      renderAbout();
    } else {
      pendingInput = null;
      renderNotFound();
    }
    document.querySelector("#primary-nav").classList.remove("is-open");
    document.querySelector("#menu-toggle").setAttribute("aria-expanded", "false");
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  // Set up tool dropdown, responsive navigation, theme choice, and footer date.
  function initializeShell() {
    toolsMenuWrapper = document.querySelector(".tools-dropdown");
    toolsMenuButton = document.querySelector(".tools-dropdown > summary");
    toolsMenuElement = document.querySelector("#tool-menu");
    toolsMenuElement.innerHTML = tools.map(tool =>
      '<a href="' + tool.route + '">' + escapeHtml(tool.name) + "</a>").join("");
    toolsMenuButton.addEventListener("click", event => {
      event.preventDefault();
      if (toolsMenuButton.getAttribute("aria-expanded") === "true") {
        if (toolsMenuOpenedByHover) toolsMenuOpenedByHover = false;
        else closeToolsMenu();
      } else {
        openToolsMenu(false);
      }
    });
    toolsMenuElement.addEventListener("click", closeToolsMenu);
    toolsMenuWrapper.addEventListener("mouseenter", () => {
      cancelToolsMenuHoverClose();
      if (toolsMenuHoverSuppressed) {
        toolsMenuHoverSuppressed = false;
        toolsMenuWrapper.classList.remove("suppress-hover");
      }
      if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) openToolsMenu(true);
    });
    toolsMenuWrapper.addEventListener("mouseleave", () => {
      cancelToolsMenuHoverClose();
      toolsMenuHoverCloseTimer = window.setTimeout(() => {
        toolsMenuHoverCloseTimer = null;
        if (toolsMenuWrapper.matches(":hover")) return;
        if (toolsMenuOpenedByHover) closeToolsMenu();
        toolsMenuHoverSuppressed = false;
        toolsMenuWrapper.classList.remove("suppress-hover");
      }, 180);
    });
    toolsMenuWrapper.addEventListener("focusout", event => {
      if (!toolsMenuWrapper.contains(event.relatedTarget)) closeToolsMenu();
    });
    document.addEventListener("click", event => {
      if (!toolsMenuWrapper.contains(event.target)) closeToolsMenu();
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && toolsMenuButton.getAttribute("aria-expanded") === "true") {
        closeToolsMenu();
        toolsMenuButton.focus();
      }
    });
    document.querySelector("#menu-toggle").addEventListener("click", event => {
      const nav = document.querySelector("#primary-nav");
      const open = nav.classList.toggle("is-open");
      event.currentTarget.setAttribute("aria-expanded", String(open));
    });
    document.querySelectorAll("#primary-nav a").forEach(link => {
      link.addEventListener("click", () => {
        closeToolsMenu();
        document.querySelector("#primary-nav").classList.remove("is-open");
        document.querySelector("#menu-toggle").setAttribute("aria-expanded", "false");
      });
    });
    document.querySelector(".brand").addEventListener("click", closeToolsMenu);
    const savedTheme = storageRead(themeKey);
    if (savedTheme === "light" || savedTheme === "dark") document.documentElement.dataset.theme = savedTheme;
    const themeButton = document.querySelector("#theme-toggle");
    function updateThemeLabel() {
      const dark = document.documentElement.dataset.theme === "dark" ||
        (!document.documentElement.dataset.theme && window.matchMedia("(prefers-color-scheme: dark)").matches);
      themeButton.textContent = dark ? "Light mode" : "Dark mode";
      themeButton.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
    }
    themeButton.addEventListener("click", () => {
      const isDark = document.documentElement.dataset.theme === "dark" ||
        (!document.documentElement.dataset.theme && window.matchMedia("(prefers-color-scheme: dark)").matches);
      const next = isDark ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      storageWrite(themeKey, next);
      updateThemeLabel();
    });
    updateThemeLabel();
  }

  window.LALApp = {
    escapeHtml,
    matrixHTML,
    friendlyError,
    showSteps: (container, solution) => window.LALSteps.renderPanel(container, solution),
    showError,
    recordHistory,
    getHistory,
    getCalculationCount,
    navigate,
    concepts
  };

  initializeShell();
  if (!location.hash) location.hash = "#/dashboard";
  renderRoute();
  window.addEventListener("hashchange", () => {
    closeToolsMenu();
    renderRoute();
  });
})();
