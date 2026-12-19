(function () {
  "use strict";
  window.LALTools = window.LALTools || {};

  // Return an example adjacency matrix whose rows are source pages.
  function exampleLinks(size) {
    const presets = [
      [[0, 1, 1], [1, 0, 1], [1, 0, 0]],
      [[0, 1, 1, 0], [0, 0, 1, 1], [1, 0, 0, 0], [0, 1, 0, 0]],
      [[0, 1, 1, 0, 0], [0, 0, 1, 1, 0], [1, 0, 0, 0, 1], [0, 1, 0, 0, 1], [1, 0, 0, 1, 0]],
      [[0, 1, 1, 0, 0, 0], [0, 0, 1, 1, 0, 0], [1, 0, 0, 0, 1, 0],
        [0, 1, 0, 0, 0, 1], [0, 0, 0, 1, 0, 1], [1, 0, 0, 0, 0, 0]]
    ];
    return presets[size - 3].map(row => row.join(" ")).join("\n");
  }

  function drawBarChart(canvas, values) {
    const context = canvas.getContext("2d");
    const width = canvas.width;
    const height = canvas.height;
    const style = getComputedStyle(document.documentElement);
    const ink = style.getPropertyValue("--ink").trim();
    const accent = style.getPropertyValue("--acc").trim();
    const grid = style.getPropertyValue("--grid").trim();
    context.clearRect(0, 0, width, height);
    context.strokeStyle = grid;
    context.beginPath(); context.moveTo(38, 18); context.lineTo(38, height - 34); context.lineTo(width - 12, height - 34); context.stroke();
    const max = Math.max(...values, 1 / values.length);
    const slot = (width - 65) / values.length;
    values.forEach((value, index) => {
      const barHeight = (height - 72) * value / max;
      const x = 48 + index * slot;
      context.fillStyle = accent;
      context.fillRect(x + slot * .18, height - 35 - barHeight, slot * .64, barHeight);
      context.fillStyle = ink;
      context.font = "13px system-ui";
      context.textAlign = "center";
      context.fillText("P" + (index + 1), x + slot / 2, height - 13);
      context.fillText(value.toFixed(3), x + slot / 2, height - 41 - barHeight);
    });
  }

  function drawNetwork(canvas, adjacency, ranks) {
    const context = canvas.getContext("2d");
    const size = adjacency.length;
    const center = { x: canvas.width / 2, y: canvas.height / 2 };
    const radius = Math.min(canvas.width, canvas.height) * .34;
    const points = Array.from({ length: size }, (_, index) => {
      const angle = -Math.PI / 2 + 2 * Math.PI * index / size;
      return { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) };
    });
    const style = getComputedStyle(document.documentElement);
    const ink = style.getPropertyValue("--ink").trim();
    const accent = style.getPropertyValue("--acc").trim();
    const muted = style.getPropertyValue("--mute").trim();
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.lineWidth = 1.5;
    for (let source = 0; source < size; source++) {
      for (let destination = 0; destination < size; destination++) {
        if (adjacency[source][destination] <= 0) continue;
        const from = points[source];
        const to = points[destination];
        context.strokeStyle = muted;
        context.fillStyle = muted;
        context.beginPath();
        if (source === destination) {
          context.arc(from.x, from.y - 17, 15, .2, Math.PI * 1.75);
          context.stroke();
          continue;
        }
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const length = Math.hypot(dx, dy);
        const ux = dx / length;
        const uy = dy / length;
        const startX = from.x + ux * 21;
        const startY = from.y + uy * 21;
        const endX = to.x - ux * 25;
        const endY = to.y - uy * 25;
        context.moveTo(startX, startY);
        context.lineTo(endX, endY);
        context.stroke();
        context.beginPath();
        context.moveTo(endX, endY);
        context.lineTo(endX - ux * 8 - uy * 4, endY - uy * 8 + ux * 4);
        context.lineTo(endX - ux * 8 + uy * 4, endY - uy * 8 - ux * 4);
        context.closePath();
        context.fill();
      }
    }
    points.forEach((point, index) => {
      const nodeRadius = 16 + (ranks[index] || 0) * 28;
      context.fillStyle = accent;
      context.beginPath(); context.arc(point.x, point.y, nodeRadius, 0, Math.PI * 2); context.fill();
      context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--panel").trim();
      context.font = "bold 12px system-ui";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText("P" + (index + 1), point.x, point.y);
    });
    context.fillStyle = ink;
  }

  function run(container) {
    const output = container.querySelector("#pagerank-result");
    const pageCount = Number(container.querySelector("#page-count").value);
    const damping = Number(container.querySelector("#damping").value);
    const text = container.querySelector("#links").value;
    try {
      if (!Number.isInteger(pageCount) || pageCount < 3 || pageCount > 6) throw new Error("Choose between 3 and 6 pages.");
      if (!(damping > 0 && damping < 1)) throw new Error("The damping factor must be between 0 and 1.");
      const adjacency = LALMath.parseMatrix(text);
      if (adjacency.length !== pageCount || adjacency.some(row => row.length !== pageCount)) {
        throw new Error("The link matrix must have exactly " + pageCount + " rows and columns.");
      }
      if (adjacency.some(row => row.some(value => value < 0))) throw new Error("Link weights must be non-negative.");
      const detailed = LALSteps.solve("pagerank", { adjacency, damping });
      const iteration = detailed.result;
      let html = "<h3>Column-stochastic transition matrix M</h3>" + LALApp.matrixHTML(iteration.transition) +
        "<h3>Google matrix G = dM + (1 − d)/n · J</h3>" + LALApp.matrixHTML(iteration.google) +
        '<p class="hint">A dangling page is treated as linking equally to every page.</p>' +
        '<p class="' + (iteration.converged ? "success" : "error") + '">' +
        (iteration.converged ? "Converged" : "Stopped at the iteration limit") + " after " +
        (iteration.iterations.length - 1) + " iterations.</p><div class=\"data-table-wrap\"><table class=\"data-table\"><thead><tr><th>Iteration</th>" +
        iteration.vector.map((_, index) => "<th>Page " + (index + 1) + "</th>").join("") +
        "</tr></thead><tbody>";
      iteration.iterations.forEach((vector, index) => {
        html += "<tr><th>" + index + "</th>" + vector.map(value => "<td>" + value.toFixed(8) + "</td>").join("") + "</tr>";
      });
      html += "</tbody></table></div><h3>Stationary distribution</h3><p class=\"mono\">" +
        iteration.vector.map((value, index) => "P" + (index + 1) + " = " + value.toFixed(8)).join(" · ") +
        "</p><p>Sum = <span class=\"mono\">" + iteration.vector.reduce((sum, value) => sum + value, 0).toFixed(10) +
        "</span>. Verification ‖Gv − v‖₂ = <span class=\"mono\">" + iteration.difference.toExponential(3) +
        "</span>; hence Gv ≈ v (eigenvalue 1).</p>";
      output.innerHTML = html;
      LALApp.showSteps(output, detailed);
      drawBarChart(container.querySelector("#rank-chart"), iteration.vector);
      drawNetwork(container.querySelector("#network-chart"), adjacency, iteration.vector);
      LALApp.recordHistory("pagerank", { pages: pageCount, damping, links: text },
        "converged in " + (iteration.iterations.length - 1) + " iterations");
    } catch (error) {
      LALApp.showError(output, error);
    }
  }

  function mount(container, options) {
    const saved = options && options.input ? options.input : {};
    const pageCount = Number(saved.pages) || 4;
    const damping = Number(saved.damping) || 0.85;
    const links = typeof saved.links === "string" ? saved.links : exampleLinks(pageCount);
    container.innerHTML = `
      <header class="tool-head">
        <div><p class="eyebrow">Original lab · network science</p><h1>PageRank / Markov Chain</h1>
          <p class="subtitle">Follow the long-run probability flow through a directed network of pages.</p></div>
        <span class="tool-icon" aria-hidden="true">↗</span>
      </header>
      <section class="panel">
        <div class="split-grid">
          <div class="field"><label for="page-count">Number of pages</label>
            <select id="page-count">${[3, 4, 5, 6].map(count => '<option value="' + count + '"' + (count === pageCount ? " selected" : "") + ">" + count + " pages</option>").join("")}</select></div>
          <div class="field"><label for="damping">Damping factor d: <span id="damping-value">${damping.toFixed(2)}</span></label>
            <input id="damping" type="range" min="0.5" max="0.99" step="0.01" value="${damping}"></div>
        </div>
        <div class="field"><label for="links">Link matrix (row i links from page i to each destination)</label>
          <textarea id="links" spellcheck="false">${LALApp.escapeHtml(links)}</textarea></div>
        <div class="button-row"><button id="run-pagerank">Run PageRank</button><button class="secondary" id="example-network">Load example network</button></div>
        <div class="page-rank-layout">
          <div><h3>Page rank bars</h3><canvas id="rank-chart" width="520" height="250" aria-label="Bar chart of page rank scores"></canvas></div>
          <div><h3>Link network</h3><canvas id="network-chart" width="420" height="320" aria-label="Directed graph of page links"></canvas></div>
        </div>
        <div class="result" id="pagerank-result" aria-live="polite"></div>
      </section>`;

    const countField = container.querySelector("#page-count");
    const linksField = container.querySelector("#links");
    container.querySelector("#damping").addEventListener("input", event => {
      container.querySelector("#damping-value").textContent = Number(event.target.value).toFixed(2);
    });
    countField.addEventListener("change", () => { linksField.value = exampleLinks(Number(countField.value)); });
    container.querySelector("#example-network").addEventListener("click", () => {
      linksField.value = exampleLinks(Number(countField.value));
      run(container);
    });
    container.querySelector("#run-pagerank").addEventListener("click", () => run(container));
    if (typeof saved.links === "string") run(container);
  }

  window.LALTools.pagerank = {
    id: "pagerank",
    name: "PageRank (Markov Chain)",
    route: "#/tools/pagerank",
    description: "Rank a small web network with a stochastic transition model.",
    concept: "Markov matrices · stochastic processes · eigenvectors",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="M10.5 6.5 6 16M13.5 6.5 18 16M7 18h10"/></svg>',
    mount
  };
})();
