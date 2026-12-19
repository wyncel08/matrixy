(function () {
  "use strict";
  let panelCounter = 0;

  // Format a finite decimal as a small rational when a close fraction is available.
  function fraction(value) {
    if (!Number.isFinite(value)) return String(value);
    if (Math.abs(value) < 1e-12) return "0";
    const sign = value < 0 ? "−" : "";
    let remainder = Math.abs(value);
    let previousNumerator = 0;
    let numerator = 1;
    let previousDenominator = 1;
    let denominator = 0;
    for (let iteration = 0; iteration < 16; iteration++) {
      const integer = Math.floor(remainder);
      const nextNumerator = integer * numerator + previousNumerator;
      const nextDenominator = integer * denominator + previousDenominator;
      if (nextDenominator > 10000) break;
      previousNumerator = numerator;
      numerator = nextNumerator;
      previousDenominator = denominator;
      denominator = nextDenominator;
      if (Math.abs(numerator / denominator - Math.abs(value)) < 1e-9) {
        return sign + (denominator === 1 ? String(numerator) : numerator + "/" + denominator);
      }
      const part = remainder - integer;
      if (part < 1e-12) break;
      remainder = 1 / part;
    }
    return LALMath.formatNumber(value);
  }

  // Create a consistent student-facing step record.
  function makeStep(title, explanation, formula, matrices, note, extra) {
    return Object.assign({
      title,
      explanation: explanation || "",
      formula: formula || "",
      matrices: matrices || [],
      note: note || ""
    }, extra || {});
  }

  function matrixInput(input, key) {
    const value = input[key];
    return Array.isArray(value) ? LALMath.copyMatrix(value) : LALMath.parseMatrix(value);
  }

  function vectorMatrix(vector) {
    return vector.map(value => [value]);
  }

  function format(value, fractions) {
    return fractions ? fraction(value) : LALMath.formatNumber(value);
  }

  function equationList(matrix) {
    const variables = matrix[0].length - 1;
    return matrix.map(row => {
      const terms = row.slice(0, variables).map((coefficient, index) => ({ coefficient, index }))
        .filter(term => Math.abs(term.coefficient) > LALMath.DEFAULT_TOLERANCE);
      const left = terms.map((term, position) => {
        const magnitude = Math.abs(term.coefficient);
        const variable = (magnitude === 1 ? "" : LALMath.formatNumber(magnitude) + "·") + "x" + (term.index + 1);
        if (position === 0) return (term.coefficient < 0 ? "−" : "") + variable;
        return (term.coefficient < 0 ? " − " : " + ") + variable;
      }).join("") || "0";
      return left + " = " + LALMath.formatNumber(row[variables]);
    });
  }

  function matrixCopy(matrix) {
    return matrix.map(row => row.slice());
  }

  function compareNumbers(left, right) {
    if (typeof left === "number" && typeof right === "number") return Math.abs(left - right) < 1e-7;
    if (Array.isArray(left) && Array.isArray(right)) {
      return left.length === right.length && left.every((value, index) => compareNumbers(value, right[index]));
    }
    if (left && right && typeof left === "object" && typeof right === "object") {
      const keys = Object.keys(left);
      return keys.length === Object.keys(right).length &&
        keys.every(key => compareNumbers(left[key], right[key]));
    }
    return left === right;
  }

  function finish(result, steps, independentlyComputed) {
    if (!steps.length || !compareNumbers(result, independentlyComputed)) {
      console.error("Matrixy step self-check failed.", { result, independentlyComputed });
    }
    steps[steps.length - 1].answer = independentlyComputed;
    return { result, steps };
  }

  function arithmeticSteps(kind, input) {
    const left = matrixInput(input, "a");
    const right = kind === "transpose" ? null : matrixInput(input, "b");
    const operator = kind === "addition" ? "+" : kind === "subtraction" ? "−" : "×";
    const steps = [];
    if (kind === "addition" || kind === "subtraction") {
      const result = kind === "addition"
        ? LALMath.addMatrices(left, right) : LALMath.subtractMatrices(left, right);
      const partial = left.map(row => row.map(() => 0));
      steps.push(makeStep("Set up the matrices", "Add or subtract matching entries. Both matrices must have the same size.",
        "cᵢⱼ = aᵢⱼ " + operator + " bᵢⱼ", [left, right]));
      result.forEach((row, i) => row.forEach((value, j) => {
        partial[i][j] = value;
        steps.push(makeStep("Compute entry c" + (i + 1) + (j + 1),
          "Use the entries in the same row and column of A and B.",
          "c" + (i + 1) + (j + 1) + " = " + LALMath.formatNumber(left[i][j]) + " " + operator + " " +
            LALMath.formatNumber(right[i][j]) + " = " + LALMath.formatNumber(value),
          [matrixCopy(partial)], "", { highlights: [{ matrix: 0, cells: [[i, j]] }] }));
      }));
      return finish(result, steps, partial);
    }
    if (kind === "multiplication") {
      const result = LALMath.multiplyMatrices(left, right);
      const partial = result.map(row => row.map(() => 0));
      steps.push(makeStep("Check the size rule", "The inside dimensions must match; the outside dimensions give the result size.",
        "m×n times n×p = m×p", [left, right],
        "Here the result has " + left.length + " rows and " + right[0].length + " columns."));
      result.forEach((row, i) => row.forEach((value, j) => {
        const terms = left[i].map((entry, k) =>
          "(" + LALMath.formatNumber(entry) + ")(" + LALMath.formatNumber(right[k][j]) + ")");
        partial[i][j] = value;
        steps.push(makeStep("Compute entry c" + (i + 1) + (j + 1),
          "Multiply the matching row of A and column of B, then add the products.",
          "c" + (i + 1) + (j + 1) + " = " + terms.join(" + ") + " = " + LALMath.formatNumber(value),
          [matrixCopy(partial)], "Each entry is a row-by-column dot product.",
          { highlights: [{ matrix: 0, cells: [[i, j]] }] }));
      }));
      return finish(result, steps, partial);
    }
    const result = LALMath.transpose(left);
    steps.push(makeStep("Read the rows as columns", "The first row becomes the first column, and so on.",
      "Aᵀ[j,i] = A[i,j]", [left]));
    left.forEach((row, index) => steps.push(makeStep("Move row " + (index + 1),
      "Row " + (index + 1) + " of A becomes column " + (index + 1) + " of Aᵀ.",
      "[" + row.map(LALMath.formatNumber).join(", ") + "]ᵀ becomes column " + (index + 1),
      [result], "", { highlights: [{ matrix: 0, cells: row.map((_, col) => [col, index]) }] })));
    steps.push(makeStep("Transpose", "The rows and columns have exchanged roles.", "Aᵀ", [result]));
    return finish(result, steps, LALMath.transpose(left));
  }

  function determinantSteps(input) {
    const matrix = matrixInput(input, "a");
    LALMath.requireSquare(matrix, "The determinant");
    const direct = LALMath.determinant(matrix);
    const steps = [makeStep("Start with A", "A determinant is defined only for a square matrix.",
      "det(A)", [matrix])];
    let independentlyComputed;
    if (matrix.length === 2) {
      const [[a, b], [c, d]] = matrix;
      independentlyComputed = a * d - b * c;
      steps.push(makeStep("Use the 2×2 formula", "Multiply the main diagonal, then subtract the product on the other diagonal.",
        "det(A) = ad − bc = (" + LALMath.formatNumber(a) + ")(" + LALMath.formatNumber(d) + ") − (" +
        LALMath.formatNumber(b) + ")(" + LALMath.formatNumber(c) + ") = " + LALMath.formatNumber(independentlyComputed),
        [matrix], "This result is checked against Gaussian elimination."));
    } else if (matrix.length === 3) {
      const minors = [0, 1, 2].map(col =>
        matrix.filter((_, row) => row !== 0).map(row => row.filter((_, index) => index !== col)));
      const minorDeterminants = minors.map(minor => LALMath.determinant(minor));
      independentlyComputed = matrix[0][0] * minorDeterminants[0] -
        matrix[0][1] * minorDeterminants[1] + matrix[0][2] * minorDeterminants[2];
      steps.push(makeStep("Expand along the first row",
        "The signs alternate +, −, +. Each term uses a 2×2 minor formed by deleting the first row and one column.",
        "det(A) = a₁₁det(M₁₁) − a₁₂det(M₁₂) + a₁₃det(M₁₃)", [matrix]));
      minors.forEach((minor, index) => {
        const sign = index === 1 ? "−" : "+";
        const first = minor[0][0], second = minor[0][1], third = minor[1][0], fourth = minor[1][1];
        steps.push(makeStep("Evaluate minor M₁" + (index + 1),
          "Delete row 1 and column " + (index + 1) + " to form this 2×2 determinant.",
          "M₁" + (index + 1) + " = " + LALMath.formatNumber(first) + "·" + LALMath.formatNumber(fourth) +
            " − " + LALMath.formatNumber(second) + "·" + LALMath.formatNumber(third) + " = " +
            LALMath.formatNumber(minorDeterminants[index]),
          [minor], "Cofactor sign for this term: " + sign));
      });
      steps.push(makeStep("Combine the cofactors", "Multiply each minor determinant by its first-row entry and cofactor sign.",
        "det(A) = " + [0, 1, 2].map(index =>
          (index === 1 ? "− " : (index ? "+ " : "")) + LALMath.formatNumber(matrix[0][index]) +
          "·(" + LALMath.formatNumber(minorDeterminants[index]) + ")").join(" ") +
          " = " + LALMath.formatNumber(independentlyComputed), [matrix]));
    } else {
      const detail = LALMath.determinantDetailed(matrix);
      independentlyComputed = detail.result;
      detail.operations.forEach((operation, index) => {
        steps.push(makeStep("Elimination " + (index + 1),
          "Use partial pivoting and track every row swap because each swap changes the determinant sign.",
          operation.operation, [operation.matrix], "Swap sign so far: " + operation.swapSign,
          { highlights: operation.row === undefined ? [] : [{ matrix: 0, rows: [operation.row], cells: operation.pivot ? [operation.pivot] : [] }] }));
      });
      steps.push(makeStep("Apply the triangular determinant rule",
        "The determinant is the signed product of the pivots after elimination.",
        "det(A) = (swap sign) × (product of pivots) = " + LALMath.formatNumber(detail.result),
        [detail.operations.length ? detail.operations[detail.operations.length - 1].matrix : matrix],
        detail.result === 0 ? "A zero pivot means A is singular." : ""));
    }
    if (Math.abs(direct - independentlyComputed) > 1e-7) {
      console.error("Determinant cofactor step disagrees with Gaussian elimination.", { direct, independentlyComputed });
    }
    return finish(direct, steps, independentlyComputed);
  }

  function inverseSteps(input) {
    const matrix = matrixInput(input, "a");
    LALMath.requireSquare(matrix, "The inverse");
    const determinant = LALMath.determinant(matrix);
    const steps = [makeStep("Check the determinant", "An inverse exists exactly when the determinant is nonzero.",
      "A is invertible ⇔ det(A) ≠ 0; det(A) = " + LALMath.formatNumber(determinant), [matrix],
      determinant === 0 ? "A is singular, so no inverse exists." : "")];
    if (Math.abs(determinant) < 1e-12) {
      return { result: { error: "A is singular, so it has no inverse." },
        steps: steps.concat(makeStep("No inverse", "A singular matrix cannot be reduced to the identity on the left.",
          "det(A) = 0 ⇒ A⁻¹ does not exist", [matrix])) };
    }
    const size = matrix.length;
    const augmented = matrix.map((row, index) => row.concat(LALMath.identity(size)[index]));
    steps.push(makeStep("Form [A | I]", "Append the identity matrix and reduce the left block to I.",
      "[A | I] → [I | A⁻¹]", [augmented]));
    const reduced = LALMath.rref(augmented, 1e-12, true);
    reduced.steps.forEach((operation, index) => {
      steps.push(makeStep("Gauss–Jordan operation " + (index + 1),
        "Apply the same elementary row operation to every entry in the augmented row.",
        operation.operation, [operation.matrix], "", {
          highlights: [{ matrix: 0, rows: operation.rows || [], cells: operation.pivot ? [operation.pivot] : [] }],
          formulaDecimal: operation.operation,
          formulaFraction: rowOperationFraction(operation)
        }));
    });
    const result = reduced.matrix.map(row => row.slice(size));
    const direct = LALMath.inverse(matrix);
    if (size === 2) {
      steps.push(makeStep("Alternative 2×2 formula", "For a 2×2 matrix, swap the diagonal entries and negate the off-diagonal entries.",
        "A⁻¹ = (1/" + LALMath.formatNumber(determinant) + ")·[[" +
        LALMath.formatNumber(matrix[1][1]) + ", " + LALMath.formatNumber(-matrix[0][1]) + "], [" +
        LALMath.formatNumber(-matrix[1][0]) + ", " + LALMath.formatNumber(matrix[0][0]) + "]]",
        [direct]));
    }
    steps.push(makeStep("Read A⁻¹ and verify", "The right block is the inverse. Multiplying A by it should give I.",
      "A × A⁻¹ = I", [result, LALMath.multiplyMatrices(matrix, result)]));
    return finish(direct, steps, result);
  }

  function rankSteps(input) {
    const matrix = matrixInput(input, "a");
    const reduced = LALMath.rref(matrix, LALMath.DEFAULT_TOLERANCE, true);
    const result = reduced.pivotColumns.length;
    const steps = [makeStep("Start with A", "Rank counts the pivot columns after reducing A to RREF.",
      "rank(A) = number of pivots in RREF(A)", [matrix])];
    reduced.steps.forEach((operation, index) => steps.push(makeStep("Row operation " + (index + 1),
      "Each elementary row operation preserves rank.",
      operation.operation, [operation.matrix], "", {
        highlights: [{ matrix: 0, rows: operation.rows || [], cells: operation.pivot ? [operation.pivot] : [] }],
        formulaDecimal: operation.operation,
        formulaFraction: rowOperationFraction(operation)
      })));
    steps.push(makeStep("Count the pivots", "The pivot columns are " +
      (reduced.pivotColumns.length ? reduced.pivotColumns.map(col => col + 1).join(", ") : "none") + ".",
      "rank(A) = " + result, [reduced.matrix],
      "Pivot locations: " + reduced.pivotColumns.map((col, row) => "R" + (row + 1) + "C" + (col + 1)).join(", "),
      { highlights: [{ matrix: 0, cells: reduced.pivotColumns.map((col, row) => [row, col]) }] }));
    return finish(result, steps, reduced.pivotColumns.length);
  }

  function rowOperationFraction(operation) {
    if (operation.factor !== undefined) {
      const sign = operation.factor < 0 ? "+" : "−";
      return operation.operation.replace(LALMath.formatNumber(Math.abs(operation.factor)), fraction(Math.abs(operation.factor)))
        .replace(" + ", " + ").replace(" − ", " − ");
    }
    if (operation.divisor !== undefined) {
      return operation.operation.replace(LALMath.formatNumber(operation.divisor), fraction(operation.divisor));
    }
    return operation.operation;
  }

  function systemSteps(input) {
    const augmented = matrixInput(input, "matrix");
    if (augmented[0].length < 2) throw new Error("The augmented matrix needs at least one variable column and a constants column.");
    const variableCount = augmented[0].length - 1;
    const reduced = LALMath.rref(augmented, LALMath.DEFAULT_TOLERANCE, true);
    const inconsistentRow = reduced.matrix.find(row =>
      row.slice(0, variableCount).every(value => Math.abs(value) <= LALMath.DEFAULT_TOLERANCE) &&
      Math.abs(row[variableCount]) > LALMath.DEFAULT_TOLERANCE);
    const pivotColumns = reduced.pivotColumns.filter(column => column < variableCount);
    const steps = [
      makeStep("Write the equations", "Translate each augmented-matrix row into an equation in the variables.",
        equationList(augmented).join("\n"), [augmented]),
      makeStep("Write the augmented matrix", "The final column contains the right-hand-side constants.",
        "[A | b]", [augmented])
    ];
    reduced.steps.forEach((operation, index) => steps.push(makeStep("Row operation " + (index + 1),
      "Elementary row operations preserve the solution set.",
      operation.operation, [operation.matrix], "", {
        highlights: [{ matrix: 0, rows: operation.rows || [], cells: operation.pivot ? [operation.pivot] : [] }],
        formulaDecimal: operation.operation,
        formulaFraction: rowOperationFraction(operation)
      })));
    steps.push(makeStep("Read the final RREF", "Look for a row of zeros with a nonzero constant, then count variable pivots.",
      "RREF([A | b])", [reduced.matrix]));
    let result;
    if (inconsistentRow) {
      result = { kind: "inconsistent", message: "No solution: a row states 0 = " + LALMath.formatNumber(inconsistentRow[variableCount]) + ".", reduced };
      steps.push(makeStep("Interpret the contradiction", "A zero left side cannot equal a nonzero number, so the system is inconsistent.",
        "0 = " + LALMath.formatNumber(inconsistentRow[variableCount]) + " ⇒ no solution", [reduced.matrix]));
    } else if (pivotColumns.length === variableCount) {
      const values = Array(variableCount).fill(0);
      pivotColumns.forEach((column, row) => { values[column] = reduced.matrix[row][variableCount]; });
      result = { kind: "unique", values, reduced };
      steps.push(makeStep("State the unique solution", "Every variable column has a pivot, so each variable has one value.",
        values.map((value, index) => "x" + (index + 1) + " = " + LALMath.formatNumber(value)).join(", "),
        [vectorMatrix(values)]));
      const checks = augmented.map((row, index) => ({
        left: row.slice(0, variableCount).reduce((sum, value, col) => sum + value * values[col], 0),
        right: row[variableCount],
        index
      }));
      steps.push(makeStep("Check by substitution", "Substitute the solution into each original equation.",
        checks.map(check => "Equation " + (check.index + 1) + ": left side = " +
          LALMath.formatNumber(check.left) + " = " + LALMath.formatNumber(check.right)).join("\n"),
        [vectorMatrix(values)], checks.every(check => Math.abs(check.left - check.right) < 1e-7)
          ? "All original equations are satisfied." : "A substitution check failed."));
    } else {
      const free = Array.from({ length: variableCount }, (_, column) => column)
        .filter(column => !pivotColumns.includes(column));
      const expressions = {};
      pivotColumns.forEach((column, row) => {
        expressions[column] = {
          constant: reduced.matrix[row][variableCount],
          terms: free.map(freeColumn => [-reduced.matrix[row][freeColumn], freeColumn])
        };
      });
      result = { kind: "infinite", freeVariables: free, expressions, reduced };
      steps.push(makeStep("Identify the free variables", "Columns without pivots may be assigned parameters.",
        "Free variables: " + free.map(column => "x" + (column + 1)).join(", "), [reduced.matrix]));
      steps.push(makeStep("Write the solution family", "Express each pivot variable using the free variables.",
        Object.keys(expressions).map(key => {
          const expression = expressions[key];
          return "x" + (Number(key) + 1) + " = " + LALMath.formatNumber(expression.constant) +
            expression.terms.map(([coefficient, freeColumn]) => " " + (coefficient < 0 ? "− " : "+ ") +
              LALMath.formatNumber(Math.abs(coefficient)) + "·x" + (freeColumn + 1)).join("");
        }).join("\n"), [reduced.matrix]));
    }
    return finish(result, steps, result);
  }

  function polynomialText(coefficients) {
    const degree = coefficients.length - 1;
    return coefficients.map((coefficient, index) => {
      const power = degree - index;
      const magnitude = Math.abs(coefficient);
      const variable = power === 0 ? "" : "λ" + (power > 1 ? "^" + power : "");
      const body = (power === 0 || magnitude !== 1 ? LALMath.formatNumber(magnitude) : "") + variable;
      if (index === 0) return (coefficient < 0 ? "−" : "") + body;
      return (coefficient < 0 ? " − " : " + ") + body;
    }).join("") + " = 0";
  }

  function eigenSteps(input) {
    const matrix = matrixInput(input, "matrix");
    LALMath.requireSquare(matrix, "Eigenvalue calculation");
    if (matrix.length < 2 || matrix.length > 4) throw new Error("Enter a square matrix from 2×2 to 4×4.");
    const trace = matrix.reduce((sum, row, index) => sum + row[index], 0);
    const determinant = LALMath.determinant(matrix);
    const steps = [
      makeStep("Form A − λI", "Subtract λ from each diagonal entry; eigenvectors satisfy (A − λI)v = 0.",
        "[" + matrix.map((row, i) => "[" + row.map((value, j) =>
          i === j ? LALMath.formatNumber(value) + " − λ" : LALMath.formatNumber(value)).join(", ") + "]").join(", ") + "]",
        [matrix]),
      makeStep("Set the characteristic equation", "Eigenvalues occur when A − λI is singular, so its determinant is zero.",
        "det(A − λI) = 0", [matrix])
    ];
    let eigen;
    let independentlyComputed;
    if (matrix.length === 2) {
      const polynomial = [1, -trace, determinant];
      const polynomialTextValue = "λ² " + (trace < 0 ? "+ " : "− ") + LALMath.formatNumber(Math.abs(trace)) +
        "λ " + (determinant < 0 ? "− " : "+ ") + LALMath.formatNumber(Math.abs(determinant)) + " = 0";
      eigen = LALMath.eigenvalues2x2(matrix);
      independentlyComputed = eigen;
      steps[1].formula = "det(A − λI) = λ² − tr(A)λ + det(A) = " + polynomialTextValue;
      steps.push(makeStep("Solve the quadratic", "Use the quadratic formula. A negative discriminant gives a complex conjugate pair.",
        "λ = (tr(A) ± √(tr(A)² − 4det(A)))/2; " + polynomialTextValue,
        [matrix], "Trace = " + LALMath.formatNumber(trace) + ", determinant = " + LALMath.formatNumber(determinant) + "."));
    } else {
      const polynomial = LALMath.characteristicPolynomial(matrix);
      const qr = LALMath.qrEigenvaluesDetailed(matrix, 2000, 3);
      eigen = qr.result;
      independentlyComputed = eigen;
      steps[1].formula = "det(A − λI) = " + polynomialText(polynomial.coefficients);
      qr.snapshots.forEach((snapshot, index) => steps.push(makeStep("QR iteration " + (index + 1),
        "Decompose the current matrix as QR, then replace it with RQ. The diagonal approaches the eigenvalues.",
        "Aₖ₊₁ = RₖQₖ", [snapshot], "First iterations of the Gram–Schmidt QR algorithm.")));
      steps.push(makeStep("Read the real eigenvalue estimates",
        eigen.converged ? "The subdiagonal entries are small, so the diagonal gives the real eigenvalue estimates." :
          "The subdiagonal did not converge to zero; this prototype reports the real diagonal estimates only.",
        "λ ≈ " + eigen.values.map(LALMath.formatNumber).join(", "), [eigen.matrix]));
    }
    const values = eigen.complex ? [] : eigen.values;
    const eigenvectorResults = [];
    if (eigen.complex) {
      steps.push(makeStep("Complex eigenvalues", "A real eigenvector is not available for a non-real eigenvalue.",
        "λ = " + LALMath.formatNumber(eigen.real) + " ± " + LALMath.formatNumber(eigen.imaginary) + "i",
        [matrix], "There are no real eigenvectors for this complex pair."));
    } else {
      const distinct = [];
      values.forEach(value => { if (!distinct.some(other => Math.abs(value - other) < 1e-5)) distinct.push(value); });
      distinct.forEach(lambda => {
        const shifted = matrix.map((row, i) => row.map((value, j) => value - (i === j ? lambda : 0)));
        const reduced = LALMath.rref(shifted, 1e-6, true);
        steps.push(makeStep("Substitute λ = " + LALMath.formatNumber(lambda),
          "Build A − λI, then solve its homogeneous system for a nonzero vector.",
          "(A − " + LALMath.formatNumber(lambda) + "I)v = 0", [shifted]));
        reduced.steps.forEach((operation, index) => steps.push(makeStep("Eigenspace row operation " + (index + 1),
          "Reduce the shifted matrix to find its free variables.",
          operation.operation, [operation.matrix], "", {
            highlights: [{ matrix: 0, rows: operation.rows || [], cells: operation.pivot ? [operation.pivot] : [] }],
            formulaDecimal: operation.operation,
            formulaFraction: rowOperationFraction(operation)
          })));
        const vectors = LALMath.eigenvectors(matrix, lambda, 1e-6);
        vectors.forEach(vector => {
          const product = LALMath.multiplyMatrixVector(matrix, vector);
          const scaled = vector.map(value => lambda * value);
          eigenvectorResults.push({ lambda, vector, product, scaled });
          steps.push(makeStep("Normalize and verify an eigenvector",
            "The null-space vector is scaled to unit length. Check that A·v agrees with λ·v.",
            "A·v = λ·v; ‖v‖₂ = 1", [vectorMatrix(vector), vectorMatrix(product), vectorMatrix(scaled)],
            "For λ = " + LALMath.formatNumber(lambda) + "."));
        });
      });
    }
    const result = { trace, determinant, eigen, eigenvectors: eigenvectorResults };
    const check = { trace, determinant, eigen, eigenvectors: eigenvectorResults };
    return finish(result, steps, check);
  }

  function transformSteps(input) {
    const matrix = matrixInput(input, "matrix");
    LALMath.requireSquare(matrix, "Transformation");
    if (matrix.length !== 2 && matrix.length !== 3) throw new Error("Use a 2×2 or homogeneous 3×3 transformation matrix.");
    const points = input.points || [[0, 0], [1, 0], [0, 1]];
    const determinant = LALMath.determinant(matrix);
    const mapped = points.map(point => matrix.length === 2
      ? LALMath.multiplyMatrixVector(matrix, point) : LALMath.transformHomogeneous(matrix, point));
    let geometry = "general linear transformation";
    if (Math.abs(determinant) < 1e-12) geometry = "collapsing transformation (area becomes zero)";
    else if (determinant < 0) geometry = "orientation-reversing map (a reflection is present)";
    else if (matrix.length === 2 && determinant > 0 &&
        Math.abs(matrix[0][0] - matrix[1][1]) < 1e-9 && Math.abs(matrix[0][1] + matrix[1][0]) < 1e-9) {
      geometry = "rotation combined with uniform scaling";
    } else if (matrix.length === 2 && matrix[0][1] === 0 && matrix[1][0] === 0) {
      geometry = "axis-aligned scaling";
    }
    const steps = [makeStep("Read the transformation", "The matrix acts on each coordinate column vector.",
      "T·v", [matrix], "Geometrically this is a " + geometry + ".")];
    points.forEach((point, index) => {
      const inputColumn = point.map(value => [value]).concat(matrix.length === 3 ? [[1]] : []);
      const outputColumn = mapped[index].map(value => [value]);
      steps.push(makeStep("Transform sample point " + (index + 1),
        "Multiply T by the coordinate vector, then divide by w for homogeneous coordinates when needed.",
        "[" + point.map(LALMath.formatNumber).join("; ") + "] maps to [" +
          mapped[index].map(LALMath.formatNumber).join("; ") + "]",
        [matrix, inputColumn, outputColumn], "Full matrix-vector product shown by the displayed matrices.",
        { highlights: [{ matrix: 0 }] }));
    });
    const perspective = matrix.length === 3 &&
      (Math.abs(matrix[2][0]) > 1e-10 || Math.abs(matrix[2][1]) > 1e-10 || Math.abs(matrix[2][2] - 1) > 1e-10);
    const determinantMeaning = perspective
      ? "det(T) indicates whether the homogeneous map is invertible; perspective maps have position-dependent local area scaling."
      : "The absolute determinant is the area scale factor.";
    steps.push(makeStep("Interpret the determinant", determinantMeaning,
      (perspective ? "det(T) = " : "Area factor = |det(T)| = ") + LALMath.formatNumber(perspective ? determinant : Math.abs(determinant)) +
        (determinant < 0 ? "; orientation flips." : determinant === 0 ? "; the shape collapses." : "; orientation is preserved."),
      [matrix]));
    const result = { determinant, geometry, points, mapped };
    return finish(result, steps, { determinant, geometry, points, mapped });
  }

  function pageRankSteps(input) {
    const adjacency = matrixInput(input, "adjacency");
    const damping = Number(input.damping);
    const result = LALMath.pageRank(adjacency, damping, 1e-8);
    const steps = [
      makeStep("Read the link matrix", "Rows list outgoing links from each source page. A zero row is a dangling page.",
        "Adjacency[source,destination]", [result.adjacency]),
      makeStep("Normalize the columns", "Each source page becomes one probability column. A dangling column is replaced by a uniform distribution.",
        "M[destination,source] = links / total outgoing links", [result.transition]),
      makeStep("Add teleportation", "The Google matrix mixes link-following with a uniform jump to every page.",
        "G = dM + (1 − d)/n · J; d = " + LALMath.formatNumber(damping), [result.google])
    ];
    for (let iteration = 1; iteration < Math.min(4, result.iterations.length); iteration++) {
      const previous = result.iterations[iteration - 1];
      const current = result.iterations[iteration];
      const products = result.google.map(row => row.map((value, col) =>
        "(" + LALMath.formatNumber(value) + ")(" + LALMath.formatNumber(previous[col]) + ")").join(" + "));
      steps.push(makeStep("Power iteration " + iteration,
        "Multiply the current probability vector by G. The entries still sum to 1.",
        "v" + iteration + " = Gv" + (iteration - 1) + "\n" +
          current.map((value, row) => "v" + iteration + "[" + (row + 1) + "] = " + products[row] +
            " = " + LALMath.formatNumber(value)).join("\n"),
        [result.google, vectorMatrix(previous), vectorMatrix(current)]));
    }
    steps.push(makeStep("Converged ranking and eigenvector check",
      result.converged ? "Successive probability vectors differ by less than 10⁻⁸." :
        "The iteration limit was reached before the requested tolerance.",
      "Gv ≈ v; ‖Gv − v‖₂ = " + LALMath.formatNumber(result.difference) +
        "; sum(v) = " + LALMath.formatNumber(result.vector.reduce((sum, value) => sum + value, 0)),
      [result.google, vectorMatrix(result.vector)]));
    return finish(result, steps, result);
  }

  function leastSquaresSteps(input) {
    const points = input.points;
    const degree = Number(input.degree);
    const fit = LALMath.leastSquares(points, degree);
    const design = fit.design;
    const transposed = LALMath.transpose(design);
    const normal = LALMath.multiplyMatrices(transposed, design);
    const normalVector = LALMath.multiplyMatrixVector(transposed, points.map(point => point[1]));
    const augmented = normal.map((row, index) => row.concat(normalVector[index]));
    const reduced = LALMath.rref(augmented, LALMath.DEFAULT_TOLERANCE, true);
    const coefficients = reduced.matrix.slice(0, degree + 1).map(row => row[degree + 1]);
    const predictions = points.map(([x]) => coefficients.reduce((sum, value, power) => sum + value * Math.pow(x, power), 0));
    const residualSquares = points.map(([point, y], index) => (y - predictions[index]) ** 2);
    const mean = points.reduce((sum, point) => sum + point[1], 0) / points.length;
    const totalSquares = points.map(point => (point[1] - mean) ** 2);
    const sse = residualSquares.reduce((sum, value) => sum + value, 0);
    const sst = totalSquares.reduce((sum, value) => sum + value, 0);
    const rSquared = sst === 0 ? (sse === 0 ? 1 : 0) : 1 - sse / sst;
    const result = Object.assign({}, fit, { coefficients, sse, rSquared });
    const steps = [
      makeStep("Read the data", "Each point contributes one row to the model-fitting problem.",
        points.map(([x, y]) => "(" + LALMath.formatNumber(x) + ", " + LALMath.formatNumber(y) + ")").join(", "),
        [points.map(point => point.slice())]),
      makeStep("Build the Vandermonde design matrix",
        "For a degree-" + degree + " polynomial, each row is [1, x, x², …].",
        "y ≈ c₀ + c₁x + … + c" + degree + "x^" + degree, [design])
    ];
    for (let row = 0; row < design.length; row++) {
      steps.push(makeStep("Build design row " + (row + 1),
        "Substitute x = " + LALMath.formatNumber(points[row][0]) + " into each power.",
        "[" + Array.from({ length: degree + 1 }, (_, power) =>
          LALMath.formatNumber(points[row][0]) + "^" + power + " = " + LALMath.formatNumber(design[row][power])).join(", ") + "]",
        [design], "", { highlights: [{ matrix: 0, rows: [row] }] }));
    }
    const entrySum = (row, col) => design.reduce((sum, values) => sum + values[row] * values[col], 0);
    for (let row = 0; row < normal.length; row++) {
      for (let col = row; col < normal.length; col++) {
        steps.push(makeStep("Compute (AᵀA)" + (row + 1) + (col + 1),
          "Take the dot product of design-matrix columns " + (row + 1) + " and " + (col + 1) + ".",
          design.map(values => "(" + LALMath.formatNumber(values[row]) + ")(" +
            LALMath.formatNumber(values[col]) + ")").join(" + ") + " = " + LALMath.formatNumber(entrySum(row, col)),
          [normal], "", { highlights: [{ matrix: 0, cells: [[row, col], [col, row]] }] }));
      }
    }
    for (let row = 0; row < normalVector.length; row++) {
      const terms = design.map((values, index) =>
        "(" + LALMath.formatNumber(values[row]) + ")(" + LALMath.formatNumber(points[index][1]) + ")");
      steps.push(makeStep("Compute (Aᵀy)" + (row + 1),
        "Take the dot product of design column " + (row + 1) + " with the observed y values.",
        terms.join(" + ") + " = " + LALMath.formatNumber(normalVector[row]),
        [vectorMatrix(normalVector)], "", { highlights: [{ matrix: 0, cells: [[row, 0]] }] }));
    }
    steps.push(makeStep("Write the normal equations",
      "Least squares minimizes the sum of squared residuals; its coefficients satisfy these equations.",
      "AᵀAc = Aᵀy", [normal, vectorMatrix(normalVector)]));
    steps.push(makeStep("Augment and row-reduce",
      "Solve the normal equations using Gauss–Jordan elimination.",
      "[AᵀA | Aᵀy]", [augmented]));
    reduced.steps.forEach((operation, index) => steps.push(makeStep("Normal-equation row operation " + (index + 1),
      "Apply the elementary row operation to solve for each polynomial coefficient.",
      operation.operation, [operation.matrix], "", {
        highlights: [{ matrix: 0, rows: operation.rows || [], cells: operation.pivot ? [operation.pivot] : [] }],
        formulaDecimal: operation.operation,
        formulaFraction: rowOperationFraction(operation)
      })));
    const equation = coefficients.map((value, power) => ({ value, power }))
      .map((term, index) => {
        const sign = index === 0
          ? (term.value < 0 ? "−" : "")
          : (term.value < 0 ? " − " : " + ");
        return sign + LALMath.formatNumber(Math.abs(term.value)) +
          (term.power ? "x" + (term.power > 1 ? "^" + term.power : "") : "");
      }).join("");
    steps.push(makeStep("Write the fitted equation", "Read the solved coefficients from the reduced augmented matrix.",
      "ŷ = " + equation, [vectorMatrix(coefficients)]));
    steps.push(makeStep("Calculate SSE and R²",
      "SSE adds squared residuals. R² compares the residual error with the total variation about the mean.",
      "SSE = " + residualSquares.map(value => LALMath.formatNumber(value)).join(" + ") +
        " = " + LALMath.formatNumber(sse) + "; R² = 1 − SSE/SST = " + LALMath.formatNumber(rSquared),
      [vectorMatrix(predictions), vectorMatrix(residualSquares), vectorMatrix(totalSquares)]));
    const directCoefficients = fit.coefficients;
    if (!compareNumbers(coefficients, directCoefficients)) {
      console.error("Least-squares step coefficients disagree with the direct solver.", { coefficients, directCoefficients });
    }
    return finish(result, steps, Object.assign({}, fit, { coefficients, sse, rSquared }));
  }

  function solve(kind, input) {
    switch (kind) {
      case "addition":
      case "subtraction":
      case "multiplication":
      case "transpose": return arithmeticSteps(kind, input);
      case "determinant": return determinantSteps(input);
      case "inverse": return inverseSteps(input);
      case "rank": return rankSteps(input);
      case "system": return systemSteps(input);
      case "eigen": return eigenSteps(input);
      case "transform":
      case "image": return transformSteps(input);
      case "pagerank": return pageRankSteps(input);
      case "leastSquares": return leastSquaresSteps(input);
      default: throw new Error("Unknown step-by-step problem type.");
    }
  }

  function escape(value) {
    return String(value).replace(/[&<>"']/g, character =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
  }

  function solutionText(solution) {
    return solution.steps.map((item, index) => [
      (index + 1) + ". " + item.title,
      item.explanation,
      item.formula,
      item.matrices.map(matrix => matrix.map(row => row.map(LALMath.formatNumber).join("\t")).join("\n")).join("\n"),
      item.note
    ].filter(Boolean).join("\n")).join("\n\n");
  }

  // Render an accessible, collapsible viewer with step navigation and playback controls.
  function renderPanel(container, solution) {
    if (!solution || !solution.steps || !solution.steps.length) return;
    panelCounter += 1;
    const panelId = "solution-steps-" + panelCounter;
    const panel = document.createElement("section");
    panel.className = "step-solution";
    panel.innerHTML = '<button class="step-disclosure secondary" type="button" aria-expanded="false" aria-controls="' +
      panelId + '">Show step-by-step solution</button><div class="step-content" id="' + panelId + '" hidden>' +
      '<div class="step-toolbar"><label>Detail level <select class="step-detail"><option value="detailed">Detailed</option><option value="brief">Brief</option></select></label>' +
      '<label class="step-check"><input class="step-fractions" type="checkbox"> Show fractions</label>' +
      '<div class="step-actions"><button class="secondary step-previous" type="button">Previous</button>' +
      '<button class="secondary step-next" type="button">Next</button>' +
      '<button class="secondary step-all" type="button" aria-pressed="false">Show all steps</button>' +
      '<button class="secondary step-play" type="button">Auto-play</button>' +
      '<label class="step-speed">Speed <input class="step-speed-input" type="range" min="250" max="2000" step="250" value="1000"></label>' +
      '<button class="secondary step-copy" type="button">Copy solution</button>' +
      '<button class="secondary step-print" type="button">Print</button></div></div>' +
      '<div class="step-live" aria-live="polite"></div></div>';
    container.appendChild(panel);
    const disclosure = panel.querySelector(".step-disclosure");
    const content = panel.querySelector(".step-content");
    const live = panel.querySelector(".step-live");
    const allButton = panel.querySelector(".step-all");
    const previous = panel.querySelector(".step-previous");
    const next = panel.querySelector(".step-next");
    const play = panel.querySelector(".step-play");
    const speed = panel.querySelector(".step-speed-input");
    let current = 0;
    let showAll = false;
    let timer = null;
    const isFractions = () => panel.querySelector(".step-fractions").checked;

    function renderMatrix(matrix, highlight) {
      if (window.LALApp && window.LALApp.matrixHTML) return window.LALApp.matrixHTML(matrix, highlight, isFractions());
      return "";
    }

    function renderStep(item, index) {
      const formulas = isFractions() && item.formulaFraction ? item.formulaFraction : item.formula;
      const formulaHtml = Array.isArray(formulas) ? formulas.map(escape).join("<br>") : escape(formulas || "");
      const details = panel.querySelector(".step-detail").value === "detailed";
      const matrixHtml = (item.matrices || []).map((matrix, matrixIndex) =>
        renderMatrix(matrix, (item.highlights || []).find(highlight => highlight.matrix === matrixIndex))).join("");
      return '<article class="solution-step-card"><h4>' + escape((index + 1) + ". " + item.title) + "</h4>" +
        (details && item.explanation ? "<p>" + escape(item.explanation).replace(/\n/g, "<br>") + "</p>" : "") +
        (formulaHtml ? '<div class="step-formula mono">' + formulaHtml.replace(/\n/g, "<br>") + "</div>" : "") +
        (matrixHtml ? '<div class="step-matrices">' + matrixHtml + "</div>" : "") +
        (details && item.note ? '<p class="step-note">' + escape(item.note) + "</p>" : "") + "</article>";
    }

    function update() {
      live.innerHTML = showAll ? solution.steps.map(renderStep).join("") : renderStep(solution.steps[current], current);
      previous.disabled = showAll || current === 0;
      next.disabled = showAll || current >= solution.steps.length - 1;
      allButton.setAttribute("aria-pressed", String(showAll));
      allButton.textContent = showAll ? "Show one step" : "Show all steps";
    }

    function stopPlayback() {
      if (timer !== null) window.clearInterval(timer);
      timer = null;
      play.textContent = "Auto-play";
      play.setAttribute("aria-pressed", "false");
    }

    disclosure.addEventListener("click", () => {
      const expanded = disclosure.getAttribute("aria-expanded") !== "true";
      disclosure.setAttribute("aria-expanded", String(expanded));
      content.hidden = !expanded;
    });
    previous.addEventListener("click", () => { current = Math.max(0, current - 1); update(); });
    next.addEventListener("click", () => { current = Math.min(solution.steps.length - 1, current + 1); update(); });
    allButton.addEventListener("click", () => { showAll = !showAll; stopPlayback(); update(); });
    panel.querySelector(".step-detail").addEventListener("change", update);
    panel.querySelector(".step-fractions").addEventListener("change", update);
    speed.addEventListener("input", () => {
      if (timer !== null) {
        stopPlayback();
        play.click();
      }
    });
    play.addEventListener("click", () => {
      if (timer !== null) { stopPlayback(); return; }
      showAll = false;
      if (current >= solution.steps.length - 1) current = 0;
      play.textContent = "Stop";
      play.setAttribute("aria-pressed", "true");
      update();
      timer = window.setInterval(() => {
        if (current >= solution.steps.length - 1) { stopPlayback(); return; }
        current += 1;
        update();
      }, Number(speed.value));
    });
    panel.querySelector(".step-copy").addEventListener("click", async event => {
      const button = event.currentTarget;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(solutionText(solution));
        else {
          const textarea = document.createElement("textarea");
          textarea.value = solutionText(solution);
          document.body.appendChild(textarea);
          textarea.select();
          const copied = document.execCommand("copy");
          textarea.remove();
          if (!copied) throw new Error("Clipboard access is unavailable.");
        }
        button.textContent = "Copied";
        window.setTimeout(() => { button.textContent = "Copy solution"; }, 1200);
      } catch (error) {
        button.textContent = "Copy failed";
        console.warn("The solution could not be copied.", error);
      }
    });
    panel.querySelector(".step-print").addEventListener("click", () => window.print());
    update();
    return panel;
  }

  window.LALSteps = { makeStep, solve, fraction, renderPanel, solutionText };
})();
