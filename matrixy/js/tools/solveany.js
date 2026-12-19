(function () {
  "use strict";
  window.LALTools = window.LALTools || {};

  const examples = {
    addition: { a: "2 1\n5 3", b: "1 4\n0 2" },
    subtraction: { a: "2 1\n5 3", b: "1 4\n0 2" },
    multiplication: { a: "2 1\n5 3", b: "1 4\n0 2" },
    transpose: { a: "2 1\n5 3" },
    determinant: { a: "2 1\n5 3" },
    inverse: { a: "2 1\n5 3" },
    rank: { a: "1 2 3\n2 4 6\n1 1 1" },
    system: { matrix: "1 1 1 6\n0 2 5 -4\n2 5 -1 27" },
    eigen: { matrix: "4 1\n2 3" },
    transform: { matrix: "0 -1\n1 0", points: "1 0\n0 1\n2 1" },
    image: { matrix: "0 -1 0\n1 0 0\n0 0 1", points: "1 0\n0 1\n2 1" },
    pagerank: { adjacency: "0 1 1\n1 0 1\n1 0 0", damping: "0.85" },
    leastSquares: { points: "1 2\n2 4\n3 6", degree: "1" }
  };

  const labels = {
    addition: "Matrix addition",
    subtraction: "Matrix subtraction",
    multiplication: "Matrix multiplication",
    transpose: "Transpose",
    determinant: "Determinant",
    inverse: "Inverse",
    rank: "Rank",
    system: "System of equations",
    eigen: "Eigenvalues and eigenvectors",
    transform: "2D transformation",
    image: "Homogeneous image transformation",
    pagerank: "PageRank",
    leastSquares: "Least squares"
  };

  function fieldMarkup(type, values) {
    const textValue = value => Array.isArray(value)
      ? value.map(row => Array.isArray(row) ? row.join(" ") : row).join("\n")
      : value;
    const textarea = (id, label, value) =>
      '<div class="field"><label for="any-' + id + '">' + label + '</label><textarea id="any-' + id +
      '" spellcheck="false">' + LALApp.escapeHtml(textValue(value)) + "</textarea></div>";
    if (["addition", "subtraction", "multiplication"].includes(type)) {
      return '<div class="split-grid">' + textarea("a", "Matrix A", values.a) +
        textarea("b", "Matrix B", values.b) + "</div>";
    }
    if (["transpose", "determinant", "inverse", "rank"].includes(type)) {
      return textarea("a", "Matrix A", values.a);
    }
    if (type === "system") return textarea("matrix", "Augmented matrix [A | b]", values.matrix);
    if (type === "eigen") return textarea("matrix", "Square matrix (2×2 to 4×4)", values.matrix);
    if (type === "transform" || type === "image") {
      return '<div class="split-grid">' + textarea("matrix", type === "image" ? "Homogeneous 3×3 matrix" : "2×2 transformation matrix", values.matrix) +
        textarea("points", "Sample points (x, y; one per row)", values.points) + "</div>";
    }
    if (type === "pagerank") {
      return '<div class="split-grid">' + textarea("adjacency", "Link matrix (rows are source pages)", values.adjacency) +
        '<div class="field"><label for="any-damping">Damping factor</label><input id="any-damping" type="number" min="0.01" max="0.99" step="0.01" value="' +
        LALApp.escapeHtml(values.damping) + '"><p class="hint">Use a value strictly between 0 and 1.</p></div></div>';
    }
    return '<div class="split-grid">' + textarea("points", "Data points (x, y per row)", values.points) +
      '<div class="field"><label for="any-degree">Polynomial model</label><select id="any-degree">' +
      [1, 2, 3].map(degree => '<option value="' + degree + '"' + (Number(values.degree) === degree ? " selected" : "") +
        ">" + ["", "Line", "Quadratic", "Cubic"][degree] + " (degree " + degree + ")</option>").join("") +
      "</select></div></div>";
  }

  function parsePairs(text, label) {
    const lines = String(text).trim().split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    if (!lines.length) throw new Error("Enter at least one " + label + ".");
    return lines.map((line, index) => {
      const pair = line.split(/[,\s]+/).filter(Boolean).map(Number);
      if (pair.length !== 2 || pair.some(value => !Number.isFinite(value))) {
        throw new Error("Row " + (index + 1) + " must contain two finite numbers.");
      }
      return pair;
    });
  }

  function readValues(container, type) {
    const value = id => container.querySelector("#any-" + id).value;
    if (["addition", "subtraction", "multiplication"].includes(type)) {
      return { a: LALMath.parseMatrix(value("a")), b: LALMath.parseMatrix(value("b")) };
    }
    if (["transpose", "determinant", "inverse", "rank"].includes(type)) return { a: LALMath.parseMatrix(value("a")) };
    if (type === "system") return { matrix: LALMath.parseMatrix(value("matrix")) };
    if (type === "eigen") return { matrix: LALMath.parseMatrix(value("matrix")) };
    if (type === "transform" || type === "image") {
      return { matrix: LALMath.parseMatrix(value("matrix")), points: parsePairs(value("points"), "sample point") };
    }
    if (type === "pagerank") {
      return { adjacency: LALMath.parseMatrix(value("adjacency")), damping: Number(container.querySelector("#any-damping").value) };
    }
    return { points: parsePairs(value("points"), "data point"), degree: Number(container.querySelector("#any-degree").value) };
  }

  function resultMarkup(type, result) {
    const matrix = value => LALApp.matrixHTML(value);
    if (result && result.error) return '<p class="error">' + LALApp.escapeHtml(LALApp.friendlyError(result.error)) + "</p>";
    if (["addition", "subtraction", "multiplication", "transpose"].includes(type)) return matrix(result);
    if (type === "determinant") return '<p class="answer-value">det(A) = ' + LALMath.formatNumber(result) + "</p>";
    if (type === "inverse") return "<h3>A⁻¹</h3>" + matrix(result);
    if (type === "rank") return '<p class="answer-value">rank(A) = ' + result + "</p>";
    if (type === "system") {
      if (result.kind === "inconsistent") return '<p class="error">' +
        LALApp.escapeHtml("Hmm, " + result.message.charAt(0).toLowerCase() + result.message.slice(1)) + "</p>";
      if (result.kind === "unique") return '<p class="success">Unique solution: ' + result.values.map((value, index) =>
        "x" + (index + 1) + " = " + LALMath.formatNumber(value)).join(", ") + "</p>";
      return '<p class="success">Infinitely many solutions. Free variables: ' +
        result.freeVariables.map(index => "x" + (index + 1)).join(", ") + ".</p>";
    }
    if (type === "eigen") {
      if (result.eigen.complex) return '<p class="error">This matrix has complex eigenvalues: λ = ' +
        LALMath.formatNumber(result.eigen.real) + " ± " + LALMath.formatNumber(result.eigen.imaginary) +
        "i, so it has no real eigenvectors.</p>";
      return '<p class="answer-value">Eigenvalues: ' + result.eigen.values.map(LALMath.formatNumber).join(", ") +
        "</p><p>Trace = " + LALMath.formatNumber(result.trace) + " · det = " + LALMath.formatNumber(result.determinant) + "</p>";
    }
    if (type === "transform" || type === "image") return "";
    if (type === "pagerank") return '<p class="answer-value">Page ranks: ' + result.vector.map((value, index) =>
      "P" + (index + 1) + " = " + LALMath.formatNumber(value)).join(", ") + "</p><p>Sum = " +
      LALMath.formatNumber(result.vector.reduce((sum, value) => sum + value, 0)) + "</p>";
    return '<p class="answer-value">Coefficients: ' + result.coefficients.map((value, index) =>
      "c" + index + " = " + LALMath.formatNumber(value)).join(", ") + "</p><p>SSE = " +
      LALMath.formatNumber(result.sse) + " · R² = " + LALMath.formatNumber(result.rSquared) + "</p>";
  }

  function cleanMarkup(type, result) {
    if (type === "transform" || type === "image") {
      return '<p class="answer-value">det(T) = ' + LALMath.formatNumber(result.determinant) +
        " · sample images: " + result.mapped.map(point => "(" + point.map(LALMath.formatNumber).join(", ") + ")").join("; ") +
        "</p><p>" + LALApp.escapeHtml(result.geometry) + "</p>";
    }
    return resultMarkup(type, result);
  }

  function solve(container, input, shouldRecord) {
    const output = container.querySelector("#any-result");
    const type = input && input.type ? input.type : container.querySelector("#problem-type").value;
    try {
      const values = input && input.type ? input.values : readValues(container, type);
      if ((type === "transform" || type === "image") && typeof values.points === "string") {
        values.points = parsePairs(values.points, "sample point");
      }
      if (type === "pagerank" && values.adjacency.length !== values.adjacency[0].length) {
        throw new Error("The PageRank link matrix must be square.");
      }
      const solution = LALSteps.solve(type, values);
      output.innerHTML = '<div class="answer-box"><h2>Answer</h2>' + cleanMarkup(type, solution.result) + "</div>";
      LALApp.showSteps(output, solution);
      if (shouldRecord) {
        const historyInput = { type, values };
        const summary = type === "determinant" ? "det(A) = " + LALMath.formatNumber(solution.result) :
          type === "system" ? solution.result.kind + " system" : labels[type] + " solved";
        LALApp.recordHistory("solveany", historyInput, summary);
      }
    } catch (error) {
      LALApp.showError(output, error);
    }
  }

  function mount(container, options) {
    const saved = options && options.input ? options.input : {};
    const initialType = saved.type && examples[saved.type] ? saved.type : "determinant";
    const initialValues = saved.values || examples[initialType];
    container.innerHTML = `
      <header class="tool-head"><div><p class="eyebrow">Guided practice</p><h1>Solve Any Problem</h1>
        <p class="subtitle">Choose a problem type and follow a complete solution built from the numbers you enter.</p></div>
        <span class="tool-icon" aria-hidden="true">∴</span></header>
      <section class="panel">
        <div class="field"><label for="problem-type">Problem type</label><select id="problem-type">
          ${Object.keys(labels).map(type => '<option value="' + type + '"' + (type === initialType ? " selected" : "") +
            ">" + labels[type] + "</option>").join("")}</select></div>
        <div id="any-fields" class="space-top-sm"></div>
        <div class="button-row"><button id="solve-any">Solve</button>
          <button class="secondary" id="try-example">Try an example</button></div>
        <div class="result" id="any-result" aria-live="polite"></div>
      </section>
      <section class="panel space-top">
        <h2>Practice mode</h2><p class="hint">Generate a small determinant or a two-variable system with an integer solution.</p>
        <div class="button-row"><button class="secondary" id="practice-determinant">Random 2×2 determinant</button>
          <button class="secondary" id="practice-system">Random 2-variable system</button></div>
        <div class="split-grid"><div class="field"><label for="practice-answer">Your answer</label>
          <input id="practice-answer" type="text" placeholder="Enter your answer"></div>
          <div class="field"><label>Check</label><button id="check-practice" disabled>Check answer and reveal solution</button></div></div>
        <div id="practice-feedback" aria-live="polite"></div>
      </section>`;

    const typeField = container.querySelector("#problem-type");
    const fields = container.querySelector("#any-fields");
    const answerField = container.querySelector("#practice-answer");
    const checkButton = container.querySelector("#check-practice");
    let activePractice = null;

    function renderFields(type, values) {
      fields.innerHTML = fieldMarkup(type, values || examples[type]);
    }
    typeField.addEventListener("change", () => {
      renderFields(typeField.value, examples[typeField.value]);
      container.querySelector("#any-result").innerHTML = "";
    });
    container.querySelector("#try-example").addEventListener("click", () => {
      renderFields(typeField.value, examples[typeField.value]);
      solve(container, null, false);
    });
    container.querySelector("#solve-any").addEventListener("click", () => solve(container, null, true));

    function preparePractice(type) {
      const randomInteger = () => Math.floor(Math.random() * 11) - 5;
      if (type === "determinant") {
        let a, b, c, d, expected;
        do {
          a = randomInteger(); b = randomInteger(); c = randomInteger(); d = randomInteger();
          expected = a * d - b * c;
        } while (expected === 0);
        activePractice = { type, expected, values: { a: [[a, b], [c, d]] } };
        typeField.value = "determinant";
        renderFields("determinant", { a: a + " " + b + "\n" + c + " " + d });
        container.querySelector("#practice-feedback").textContent =
          "Find det([[" + a + ", " + b + "], [" + c + ", " + d + "]]).";
      } else {
        let a, b, c, d, determinant;
        do {
          a = randomInteger(); b = randomInteger(); c = randomInteger(); d = randomInteger();
          determinant = a * d - b * c;
        } while (determinant === 0);
        const x = randomInteger(), y = randomInteger();
        const augmented = [[a, b, a * x + b * y], [c, d, c * x + d * y]];
        activePractice = { type: "system", expected: [x, y], values: { matrix: augmented } };
        typeField.value = "system";
        renderFields("system", { matrix: augmented.map(row => row.join(" ")).join("\n") });
        container.querySelector("#practice-feedback").textContent = "Solve the augmented system for x₁ and x₂.";
      }
      answerField.value = "";
      checkButton.disabled = false;
      answerField.focus();
    }

    container.querySelector("#practice-determinant").addEventListener("click", () => preparePractice("determinant"));
    container.querySelector("#practice-system").addEventListener("click", () => preparePractice("system"));
    checkButton.addEventListener("click", () => {
      if (!activePractice) return;
      let correct = false;
      if (activePractice.type === "determinant") {
        correct = Number(answerField.value.trim()) === activePractice.expected;
      } else {
        const submitted = answerField.value.split(/[,\s]+/).filter(Boolean).map(Number);
        correct = submitted.length === 2 && submitted.every(Number.isFinite) &&
          submitted.every((value, index) => Math.abs(value - activePractice.expected[index]) < 1e-8);
      }
      container.querySelector("#practice-feedback").innerHTML =
        '<p class="' + (correct ? "success" : "error") + '">' +
        (correct ? "Correct!" : "Not quite. The correct answer is " +
          (activePractice.type === "system" ? "x₁ = " + activePractice.expected[0] +
            ", x₂ = " + activePractice.expected[1] : activePractice.expected) + ".") +
        "</p>";
      solve(container, { type: activePractice.type, values: activePractice.values }, false);
      checkButton.disabled = true;
    });

    renderFields(initialType, initialValues);
    if (saved.type) solve(container, saved, false);
  }

  window.LALTools.solveany = {
    id: "solveany",
    name: "Solve Any Problem",
    route: "#/solve-any",
    mount
  };
})();
