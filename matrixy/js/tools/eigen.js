(function () {
  "use strict";
  window.LALTools = window.LALTools || {};

  function displayEigen(container, matrixText) {
    const result = container.querySelector("#eigen-result");
    try {
      const matrix = LALMath.parseMatrix(matrixText);
      LALMath.requireSquare(matrix, "Eigenvalue calculation");
      if (matrix.length < 2 || matrix.length > 4) throw new Error("Enter a square matrix from 2×2 to 4×4.");
      const detailed = LALSteps.solve("eigen", { matrix });
      const trace = detailed.result.trace;
      const det = detailed.result.determinant;
      const eigen = detailed.result.eigen;
      let historyResult;
      let html = "<p>Trace: <span class=\"mono\">" + LALMath.formatNumber(trace) +
        "</span> · Determinant: <span class=\"mono\">" + LALMath.formatNumber(det) + "</span></p>";
      if (eigen.complex) {
        historyResult = "Complex eigenvalues · " + LALMath.formatNumber(eigen.real) +
          " ± " + LALMath.formatNumber(eigen.imaginary) + "i";
        html += '<p class="error">This matrix has complex eigenvalues: ' + LALMath.formatNumber(eigen.real) +
          " ± " + LALMath.formatNumber(eigen.imaginary) + "i, so it has no real eigenvectors.</p>";
      } else {
        const distinct = [];
        eigen.values.forEach(value => {
          if (!distinct.some(existing => Math.abs(existing - value) < 1e-5)) distinct.push(value);
        });
        historyResult = "Eigenvalues · " + distinct.map(LALMath.formatNumber).join(", ");
        if (matrix.length > 2 && !eigen.converged) {
          html += '<p class="hint">The QR subdiagonal did not converge to 0; the matrix has complex eigenvalues, and this prototype lists only real ones.</p>';
        }
        html += "<h3>Real eigenvalues</h3><p class=\"mono\">" +
          distinct.map(value => "λ = " + LALMath.formatNumber(value)).join(" · ") + "</p>";
        distinct.forEach(lambda => {
          html += '<div class="eigen-item"><strong>λ = ' + LALMath.formatNumber(lambda) + "</strong>";
          const vectors = LALMath.eigenvectors(matrix, lambda, 1e-6);
          if (!vectors.length) {
            html += '<p class="hint">A real eigenvector could not be resolved at this numerical tolerance.</p>';
          } else {
            vectors.forEach(vector => {
              const product = LALMath.multiplyMatrixVector(matrix, vector);
              const scaled = vector.map(value => lambda * value);
              html += "<p>Unit eigenvector v: " + LALApp.matrixHTML(vector.map(value => [value])) + "</p>";
              html += '<p class="hint">A·v = ' + product.map(LALMath.formatNumber).join(", ") +
                " · λ·v = " + scaled.map(LALMath.formatNumber).join(", ") + "</p>";
            });
          }
          html += "</div>";
        });
      }
      result.innerHTML = html;
      LALApp.showSteps(result, detailed);
      LALApp.recordHistory("eigen", { matrix: matrixText }, historyResult);
    } catch (error) {
      LALApp.showError(result, error);
    }
  }

  function mount(container, options) {
    const saved = options && options.input ? options.input : {};
    const initial = typeof saved.matrix === "string" ? saved.matrix : "4 1\n2 3";
    container.innerHTML = `
      <header class="tool-head">
        <div><p class="eyebrow">Core tool · spectral analysis</p><h1>Eigenvalues &amp; Eigenvectors</h1>
          <p class="subtitle">Approximate spectra for 3×3 and 4×4 matrices, with normalized eigenspace vectors and checks.</p></div>
        <span class="tool-icon" aria-hidden="true">λ</span>
      </header>
      <section class="panel">
        <div class="field"><label for="eigen-matrix">Square matrix (2×2 to 4×4)</label>
          <textarea id="eigen-matrix" spellcheck="false">${LALApp.escapeHtml(initial)}</textarea></div>
        <div class="button-row">
          <button id="find-eigen">Find eigenvalues and eigenvectors</button>
          <button class="secondary" id="example-eigen">Example: 3×3</button>
        </div>
        <div class="result" id="eigen-result" aria-live="polite"></div>
      </section>`;

    const textarea = container.querySelector("#eigen-matrix");
    container.querySelector("#find-eigen").addEventListener("click", () => displayEigen(container, textarea.value));
    container.querySelector("#example-eigen").addEventListener("click", () => {
      textarea.value = "2 0 0\n0 3 4\n0 4 9";
      displayEigen(container, textarea.value);
    });
    if (typeof saved.matrix === "string") displayEigen(container, textarea.value);
  }

  window.LALTools.eigen = {
    id: "eigen",
    name: "Eigenvalues",
    route: "#/tools/eigen",
    description: "Find eigenvalues and unit eigenvectors with numerical checks.",
    concept: "Eigenvalues · eigenvectors · QR algorithm",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 19 18 5M8 5h4M5 8v4M16 16h4M16 20h4M8 16v4"/><circle cx="7" cy="7" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
    mount
  };
})();
