(function () {
  "use strict";
  window.LALTools = window.LALTools || {};

  function mount(container, options) {
    const saved = options && options.input ? options.input : {};
    container.innerHTML = `
      <header class="tool-head">
        <div><p class="eyebrow">Core tool · matrix operations</p><h1>Matrix Calculator</h1>
          <p class="subtitle">Explore matrix arithmetic, determinants, inverses, and rank.</p></div>
        <span class="tool-icon" aria-hidden="true">▦</span>
      </header>
      <section class="panel">
        <div class="split-grid">
          <div class="field"><label for="matrix-a">Matrix A</label>
            <textarea id="matrix-a" spellcheck="false">${LALApp.escapeHtml(saved.a || "2 1\n5 3")}</textarea></div>
          <div class="field"><label for="matrix-b">Matrix B</label>
            <textarea id="matrix-b" spellcheck="false">${LALApp.escapeHtml(saved.b || "1 4\n0 2")}</textarea></div>
        </div>
        <div class="button-row" aria-label="Matrix operations">
          <button data-operation="add">A + B</button><button data-operation="subtract">A − B</button>
          <button data-operation="multiply">A × B</button><button data-operation="transpose">Aᵀ</button>
          <button data-operation="determinant">det(A)</button><button data-operation="inverse">A⁻¹</button>
          <button data-operation="rank">rank(A)</button>
        </div>
        <div class="result" id="calculator-result" aria-live="polite"></div>
      </section>`;

    const result = container.querySelector("#calculator-result");
    container.querySelectorAll("[data-operation]").forEach(button => {
      button.addEventListener("click", () => {
        const aText = container.querySelector("#matrix-a").value;
        const bText = container.querySelector("#matrix-b").value;
        try {
          const a = LALMath.parseMatrix(aText);
          const operation = button.dataset.operation;
          const type = operation === "add" ? "addition" :
            operation === "subtract" ? "subtraction" :
              operation === "multiply" ? "multiplication" : operation;
          const values = { a };
          if (["add", "subtract", "multiply"].includes(operation)) values.b = LALMath.parseMatrix(bText);
          const solution = LALSteps.solve(type, values);
          let output = "";
          let historyResult = operation + " completed";
          if (operation === "transpose") {
            output = "<h3>Transpose of A</h3>" + LALApp.matrixHTML(solution.result);
          } else if (["add", "subtract", "multiply"].includes(operation)) {
            output = "<h3>Result</h3>" + LALApp.matrixHTML(solution.result);
          } else if (operation === "determinant") {
            const value = solution.result;
            historyResult = "det(A) = " + LALMath.formatNumber(value);
            output = "<h3>Determinant</h3><p>" + (value === 0
              ? '<span class="error">Oops! This matrix is singular, so det(A) = 0.</span>'
              : '<span class="mono">' + LALMath.formatNumber(value) + "</span>") + "</p>";
          } else if (operation === "inverse") {
            if (solution.result.error) {
              output = '<p class="error">' + LALApp.escapeHtml(LALApp.friendlyError(solution.result.error)) + "</p>";
              historyResult = "A is singular; inverse does not exist";
            } else {
              historyResult = "Inverse calculated; A × A⁻¹ checked.";
              output = "<h3>Inverse of A</h3>" + LALApp.matrixHTML(solution.result) +
                "<h3>A × A⁻¹ (identity check)</h3>" + LALApp.matrixHTML(LALMath.multiplyMatrices(a, solution.result));
            }
          } else if (operation === "rank") {
            const matrixRank = solution.result;
            output = "<h3>Rank of A</h3><p>" + matrixRank + "</p>";
            historyResult = "rank(A) = " + matrixRank;
          }
          result.innerHTML = output;
          LALApp.showSteps(result, solution);
          LALApp.recordHistory("calculator", { a: aText, b: bText, operation }, historyResult);
        } catch (error) {
          LALApp.showError(result, error);
        }
      });
    });

    if (saved.operation) {
      const savedButton = Array.from(container.querySelectorAll("[data-operation]"))
        .find(button => button.dataset.operation === saved.operation);
      if (savedButton) savedButton.click();
    }
  }

  window.LALTools.calculator = {
    id: "calculator",
    name: "Matrix Calculator",
    route: "#/tools/calculator",
    description: "Add, multiply, transpose, and analyze matrices.",
    concept: "Matrix operations · determinants · inverses · rank",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M7 3H4v18h3M17 3h3v18h-3M9 8h6M9 12h6M9 16h6"/></svg>',
    mount
  };
})();
