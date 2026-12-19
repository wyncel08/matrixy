(function () {
  "use strict";
  window.LALTools = window.LALTools || {};

  // Parse each observation as a finite ordered pair (x, y).
  function parsePoints(text) {
    const lines = String(text).trim().split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    if (!lines.length) throw new Error("Enter at least one (x, y) data point.");
    return lines.map((line, index) => {
      const values = line.split(/[,\s]+/).filter(Boolean).map(Number);
      if (values.length !== 2 || values.some(value => !Number.isFinite(value))) {
        throw new Error("Row " + (index + 1) + " must contain exactly two finite numbers: x and y.");
      }
      return values;
    });
  }

  // Format the polynomial sum c_j x^j represented by the fitted coefficient vector.
  function equationText(coefficients) {
    return coefficients.map((coefficient, power) => {
      const magnitude = LALMath.formatNumber(Math.abs(coefficient));
      const term = power === 0 ? magnitude : magnitude + "x" + (power === 1 ? "" : "^" + power);
      return { coefficient, term };
    }).reduce((text, item, index) => {
      const sign = item.coefficient < 0 ? " − " : (index ? " + " : "");
      return text + sign + item.term;
    }, "");
  }

  function plot(canvas, points, coefficients) {
    const context = canvas.getContext("2d");
    const width = canvas.width;
    const height = canvas.height;
    const margins = { left: 48, right: 18, top: 20, bottom: 40 };
    const style = getComputedStyle(document.documentElement);
    const grid = style.getPropertyValue("--grid").trim();
    const ink = style.getPropertyValue("--ink").trim();
    const accent = style.getPropertyValue("--acc").trim();
    context.clearRect(0, 0, width, height);
    let minX = points.length ? Math.min(...points.map(point => point[0])) : -5;
    let maxX = points.length ? Math.max(...points.map(point => point[0])) : 5;
    let minY = points.length ? Math.min(...points.map(point => point[1])) : -5;
    let maxY = points.length ? Math.max(...points.map(point => point[1])) : 5;
    if (maxX === minX) { minX -= 1; maxX += 1; }
    if (maxY === minY) { minY -= 1; maxY += 1; }
    const padX = (maxX - minX) * .15;
    const padY = (maxY - minY) * .15;
    minX -= padX; maxX += padX; minY -= padY; maxY += padY;
    const xToCanvas = x => margins.left + (x - minX) / (maxX - minX) * (width - margins.left - margins.right);
    const yToCanvas = y => height - margins.bottom - (y - minY) / (maxY - minY) * (height - margins.top - margins.bottom);
    context.strokeStyle = grid;
    context.lineWidth = 1;
    for (let index = 0; index <= 5; index++) {
      const x = margins.left + index * (width - margins.left - margins.right) / 5;
      const y = margins.top + index * (height - margins.top - margins.bottom) / 5;
      context.beginPath(); context.moveTo(x, margins.top); context.lineTo(x, height - margins.bottom); context.stroke();
      context.beginPath(); context.moveTo(margins.left, y); context.lineTo(width - margins.right, y); context.stroke();
    }
    context.strokeStyle = ink;
    context.lineWidth = 1.4;
    const axisY = minY <= 0 && maxY >= 0 ? yToCanvas(0) : height - margins.bottom;
    const axisX = minX <= 0 && maxX >= 0 ? xToCanvas(0) : margins.left;
    context.beginPath(); context.moveTo(margins.left, axisY); context.lineTo(width - margins.right, axisY); context.stroke();
    context.beginPath(); context.moveTo(axisX, margins.top); context.lineTo(axisX, height - margins.bottom); context.stroke();
    if (coefficients) {
      context.strokeStyle = accent;
      context.lineWidth = 2.5;
      context.beginPath();
      const sampleCount = 160;
      for (let index = 0; index <= sampleCount; index++) {
        const x = minX + (maxX - minX) * index / sampleCount;
        const y = coefficients.reduce((sum, coefficient, power) => sum + coefficient * Math.pow(x, power), 0);
        if (index === 0) context.moveTo(xToCanvas(x), yToCanvas(y));
        else context.lineTo(xToCanvas(x), yToCanvas(y));
      }
      context.stroke();
    }
    context.fillStyle = style.getPropertyValue("--acc2").trim();
    points.forEach(([x, y]) => {
      context.beginPath(); context.arc(xToCanvas(x), yToCanvas(y), 5, 0, Math.PI * 2); context.fill();
    });
    return { minX, maxX, minY, maxY, margins };
  }

  // Fit the chosen Vandermonde model, then evaluate residual error and coefficient of determination.
  function fit(container, shouldRecord) {
    const result = container.querySelector("#regression-result");
    try {
      const pointsText = container.querySelector("#points").value;
      const points = parsePoints(pointsText);
      const degree = Number(container.querySelector("#model").value);
      const detailed = LALSteps.solve("leastSquares", { points, degree });
      const calculated = detailed.result;
      const coefficients = calculated.coefficients;
      const sumSquaredError = calculated.sse;
      const rSquared = calculated.rSquared;
      let html = "<h3>Design matrix A (Vandermonde)</h3>" + LALApp.matrixHTML(calculated.design) +
        "<h3>Normal matrix AᵀA</h3>" + LALApp.matrixHTML(calculated.normalMatrix) +
        "<h3>Right-hand side Aᵀy</h3>" + LALApp.matrixHTML(calculated.normalVector.map(value => [value])) +
        '<h3>Coefficients c</h3><p class="mono">' +
        coefficients.map((value, index) => "c" + index + " = " + LALMath.formatNumber(value)).join(" · ") +
        "</p><p><strong>Fitted equation:</strong> <span class=\"mono\">y = " + equationText(coefficients) +
        "</span></p><p>SSE = <span class=\"mono\">" + LALMath.formatNumber(sumSquaredError) +
        "</span> · R² = <span class=\"mono\">" + LALMath.formatNumber(rSquared) + "</span></p>";
      result.innerHTML = html;
      LALApp.showSteps(result, detailed);
      plot(container.querySelector("#fit-canvas"), points, coefficients);
      if (shouldRecord) {
        LALApp.recordHistory("regression", { points: pointsText, degree },
          "degree " + degree + " · SSE " + LALMath.formatNumber(sumSquaredError));
      }
    } catch (error) {
      LALApp.showError(result, error);
      try { plot(container.querySelector("#fit-canvas"), parsePoints(container.querySelector("#points").value), null); }
      catch (_) { plot(container.querySelector("#fit-canvas"), [], null); }
    }
  }

  function mount(container, options) {
    const saved = options && options.input ? options.input : {};
    const points = typeof saved.points === "string" ? saved.points : "1 2\n2 4\n3 6";
    const degree = Number(saved.degree) || 1;
    container.innerHTML = `
      <header class="tool-head">
        <div><p class="eyebrow">Original lab · data modeling</p><h1>Curve Fitting by Least Squares</h1>
          <p class="subtitle">Fit a polynomial by solving its normal equations and inspect every matrix.</p></div>
        <span class="tool-icon" aria-hidden="true">∑</span>
      </header>
      <section class="panel">
        <div class="split-grid">
          <div class="field"><label for="points">Data points (one x, y pair per line)</label>
            <textarea id="points" spellcheck="false">${LALApp.escapeHtml(points)}</textarea></div>
          <div>
            <div class="field"><label for="model">Model</label><select id="model">
              <option value="1"${degree === 1 ? " selected" : ""}>Line (degree 1)</option>
              <option value="2"${degree === 2 ? " selected" : ""}>Quadratic (degree 2)</option>
              <option value="3"${degree === 3 ? " selected" : ""}>Cubic (degree 3)</option>
            </select></div>
            <div class="button-row"><button id="fit-model">Fit model</button>
              <button class="secondary" id="example-points">Example dataset</button>
              <button class="secondary" id="clear-points">Clear</button></div>
            <p class="hint">You can also click in the plot to add a point. Use at least degree + 1 points with distinct x-values.</p>
          </div>
        </div>
        <div class="section-heading"><h2>Data and fitted curve</h2></div>
        <canvas id="fit-canvas" width="640" height="360" tabindex="0" aria-label="Click to add a data point to the curve fitting plot"></canvas>
        <div class="result" id="regression-result" aria-live="polite"></div>
      </section>`;

    const pointField = container.querySelector("#points");
    const canvas = container.querySelector("#fit-canvas");
    container.querySelector("#fit-model").addEventListener("click", () => fit(container, true));
    container.querySelector("#example-points").addEventListener("click", () => {
      pointField.value = "1 2\n2 4\n3 6";
      container.querySelector("#model").value = "1";
      fit(container, true);
    });
    container.querySelector("#clear-points").addEventListener("click", () => {
      pointField.value = "";
      container.querySelector("#regression-result").innerHTML = "";
      plot(canvas, [], null);
    });
    canvas.addEventListener("click", event => {
      const existing = [];
      try { existing.push(...parsePoints(pointField.value)); } catch (_) { /* A new point can start a fresh data set. */ }
      const bounds = plot(canvas, existing, null);
      const rect = canvas.getBoundingClientRect();
      const pixelX = (event.clientX - rect.left) * canvas.width / rect.width;
      const pixelY = (event.clientY - rect.top) * canvas.height / rect.height;
      const { margins, minX, maxX, minY, maxY } = bounds;
      const x = minX + (pixelX - margins.left) / (canvas.width - margins.left - margins.right) * (maxX - minX);
      const y = minY + (canvas.height - margins.bottom - pixelY) /
        (canvas.height - margins.top - margins.bottom) * (maxY - minY);
      existing.push([Number(x.toFixed(3)), Number(y.toFixed(3))]);
      pointField.value = existing.map(point => point.join(" ")).join("\n");
      fit(container, false);
    });
    if (typeof saved.points === "string") fit(container, false);
    else plot(canvas, [], null);
  }

  window.LALTools.regression = {
    id: "regression",
    name: "Curve Fitting (Least Squares)",
    route: "#/tools/regression",
    description: "Fit line, quadratic, and cubic models to data points.",
    concept: "Vandermonde matrix · normal equations · least squares",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 20h16M4 20V4M6 17c3-10 5 4 12-10"/><circle cx="7" cy="15" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18" cy="7" r="1"/></svg>',
    mount
  };
})();
