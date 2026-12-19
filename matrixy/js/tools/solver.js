(function () {
  "use strict";
  window.LALTools = window.LALTools || {};

  // Express a pivot variable as its constant plus terms in the free variables.
  function linearExpression(constant, terms) {
    let expression = Math.abs(constant) < LALMath.DEFAULT_TOLERANCE ? "" : LALMath.formatNumber(constant);
    terms.forEach(([coefficient, variable]) => {
      if (Math.abs(coefficient) < LALMath.DEFAULT_TOLERANCE) return;
      const sign = coefficient < 0 ? " − " : (expression ? " + " : "");
      const magnitude = Math.abs(coefficient);
      expression += sign + (Math.abs(magnitude - 1) < LALMath.DEFAULT_TOLERANCE
        ? "" : LALMath.formatNumber(magnitude) + "·") + variable;
    });
    return expression || "0";
  }

  function solve(container, inputText) {
    const output = container.querySelector("#solver-result");
    try {
      const augmented = LALMath.parseMatrix(inputText);
      if (augmented[0].length < 2) throw new Error("The augmented matrix needs at least one variable column and a constants column.");
      const variableCount = augmented[0].length - 1;
      const reduced = LALMath.rref(augmented, LALMath.DEFAULT_TOLERANCE, true);
      let html = "<h3>Starting matrix</h3>" + LALApp.matrixHTML(augmented) + '<div class="steps">';
      let historyResult;
      reduced.steps.forEach((step, index) => {
        html += '<div class="step"><div class="step-title">Step ' + (index + 1) + ": " +
          LALApp.escapeHtml(step.operation) + "</div>" + LALApp.matrixHTML(step.matrix) + "</div>";
      });
      html += '</div><h3>Final RREF</h3>' + LALApp.matrixHTML(reduced.matrix);
      const inconsistent = reduced.matrix.some(row =>
        row.slice(0, variableCount).every(value => Math.abs(value) <= LALMath.DEFAULT_TOLERANCE) &&
        Math.abs(row[variableCount]) > LALMath.DEFAULT_TOLERANCE);
      if (inconsistent) {
        html += '<p class="error">Hmm, this system has no solution: a pivot occurs in the constants column.</p>';
        historyResult = "No solution (inconsistent)";
      } else {
        const pivots = reduced.pivotColumns.filter(column => column < variableCount);
        if (pivots.length === variableCount) {
          html += '<p class="success">Unique solution</p><ul>';
          const solution = [];
          pivots.forEach((column, row) => {
            const value = LALMath.formatNumber(reduced.matrix[row][variableCount]);
            html += "<li><span class=\"mono\">x" + (column + 1) + " = " + value + "</span></li>";
            solution.push("x" + (column + 1) + "=" + value);
          });
          historyResult = "Unique solution · " + solution.join(", ");
          html += "</ul>";
        } else {
          const freeColumns = Array.from({ length: variableCount }, (_, index) => index)
            .filter(column => !pivots.includes(column));
          html += '<p class="success">Infinitely many solutions. Free variable' +
            (freeColumns.length === 1 ? "" : "s") + ": " +
            freeColumns.map(column => "x" + (column + 1)).join(", ") + ".</p><ul>";
          historyResult = "Infinite solutions · free " + freeColumns.map(column => "x" + (column + 1)).join(", ");
          pivots.forEach((column, row) => {
            const terms = freeColumns.map(free => [-reduced.matrix[row][free], "x" + (free + 1)]);
            html += "<li><span class=\"mono\">x" + (column + 1) + " = " +
              linearExpression(reduced.matrix[row][variableCount], terms) + "</span></li>";
          });
          html += "</ul>";
        }
      }
      output.innerHTML = html;
      LALApp.showSteps(output, LALSteps.solve("system", { matrix: augmented }));
      LALApp.recordHistory("solver", { matrix: inputText }, historyResult);
    } catch (error) {
      LALApp.showError(output, error);
    }
  }

  function mount(container, options) {
    const saved = options && options.input ? options.input : {};
    const initial = typeof saved.matrix === "string" ? saved.matrix : "1 1 1 6\n0 2 5 -4\n2 5 -1 27";
    container.innerHTML = `
      <header class="tool-head">
        <div><p class="eyebrow">Core tool · systems of equations</p><h1>System Solver</h1>
          <p class="subtitle">Reduce an augmented matrix to RREF and inspect each Gauss-Jordan row operation.</p></div>
        <span class="tool-icon" aria-hidden="true">⇄</span>
      </header>
      <section class="panel">
        <p class="hint">Enter the augmented matrix [A | b]; the last column is the constants column.</p>
        <div class="field"><label for="augmented">Augmented matrix</label>
          <textarea id="augmented" spellcheck="false">${LALApp.escapeHtml(initial)}</textarea></div>
        <div class="button-row">
          <button id="solve-system">Solve with Gauss-Jordan</button>
          <button class="secondary" id="example-infinite">Example: infinitely many</button>
          <button class="secondary" id="example-inconsistent">Example: inconsistent</button>
        </div>
        <div class="result" id="solver-result" aria-live="polite"></div>
      </section>`;

    const textarea = container.querySelector("#augmented");
    container.querySelector("#solve-system").addEventListener("click", () => solve(container, textarea.value));
    container.querySelector("#example-infinite").addEventListener("click", () => {
      textarea.value = "1 1 2\n2 2 4";
      solve(container, textarea.value);
    });
    container.querySelector("#example-inconsistent").addEventListener("click", () => {
      textarea.value = "1 1 2\n2 2 5";
      solve(container, textarea.value);
    });
    if (typeof saved.matrix === "string") solve(container, textarea.value);
  }

  window.LALTools.solver = {
    id: "solver",
    name: "System Solver",
    route: "#/tools/solver",
    description: "Solve linear systems with fully logged Gauss-Jordan steps.",
    concept: "Augmented matrices · RREF · solution sets",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 6h11M4 12h16M4 18h11M15 4l4 2-4 2M9 16l-4 2 4 2"/></svg>',
    mount
  };
})();
