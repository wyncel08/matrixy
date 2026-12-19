(function () {
  "use strict";

  const DEFAULT_TOLERANCE = 1e-9;

  // Parse rows of finite numbers separated by spaces or commas into a rectangular matrix.
  function parseMatrix(text) {
    const lines = String(text).trim().split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    if (!lines.length) throw new Error("Enter at least one matrix row.");
    const matrix = lines.map((line, index) => {
      const entries = line.split(/[,\s]+/).filter(Boolean).map(Number);
      if (!entries.length || entries.some(value => !Number.isFinite(value))) {
        throw new Error("Row " + (index + 1) + " contains a non-numeric entry.");
      }
      return entries;
    });
    if (matrix.some(row => row.length !== matrix[0].length)) {
      throw new Error("Every row must have the same number of entries.");
    }
    return matrix;
  }

  // Copy matrix rows so elimination and other algorithms do not mutate user input.
  function copyMatrix(matrix) {
    return matrix.map(row => row.slice());
  }

  // Construct I_n, the identity matrix used as the multiplicative identity.
  function identity(size) {
    return Array.from({ length: size }, (_, row) =>
      Array.from({ length: size }, (_, col) => row === col ? 1 : 0));
  }

  // Swap rows and columns to form A^T, exchanging the row and column roles.
  function transpose(matrix) {
    return matrix[0].map((_, col) => matrix.map(row => row[col]));
  }

  // Add corresponding entries of equal-sized matrices.
  function addMatrices(left, right) {
    assertSameSize(left, right, "Addition");
    return left.map((row, i) => row.map((value, j) => value + right[i][j]));
  }

  // Subtract corresponding entries of equal-sized matrices.
  function subtractMatrices(left, right) {
    assertSameSize(left, right, "Subtraction");
    return left.map((row, i) => row.map((value, j) => value - right[i][j]));
  }

  // Compute AB by taking dot products of rows of A with columns of B.
  function multiplyMatrices(left, right) {
    if (!left.length || !right.length || left[0].length !== right.length) {
      throw new Error("Matrix multiplication requires the columns of A to equal the rows of B.");
    }
    return left.map(row => right[0].map((_, col) =>
      row.reduce((sum, value, index) => sum + value * right[index][col], 0)));
  }

  // Multiply a matrix by a vector, interpreting the vector as a column.
  function multiplyMatrixVector(matrix, vector) {
    if (matrix[0].length !== vector.length) throw new Error("Matrix and vector dimensions do not match.");
    return matrix.map(row => row.reduce((sum, value, col) => sum + value * vector[col], 0));
  }

  // Verify matrix dimensions before entrywise operations.
  function assertSameSize(left, right, operation) {
    if (left.length !== right.length || left[0].length !== right[0].length) {
      throw new Error(operation + " requires matrices of equal size.");
    }
  }

  // Evaluate the determinant using Gaussian elimination, partial pivoting, and swap signs.
  function determinant(matrix) {
    return determinantDetailed(matrix).result;
  }

  // Return the same elimination determinant together with row-operation snapshots for teaching.
  function determinantDetailed(matrix) {
    requireSquare(matrix, "The determinant");
    const work = copyMatrix(matrix);
    const operations = [];
    let det = 1;
    let swapSign = 1;
    for (let col = 0; col < work.length; col++) {
      let pivotRow = col;
      for (let row = col + 1; row < work.length; row++) {
        if (Math.abs(work[row][col]) > Math.abs(work[pivotRow][col])) pivotRow = row;
      }
      if (Math.abs(work[pivotRow][col]) < 1e-12) {
        operations.push({ operation: "A zero pivot makes the determinant 0", matrix: copyMatrix(work), swapSign });
        return { result: 0, operations, swapSign };
      }
      if (pivotRow !== col) {
        [work[pivotRow], work[col]] = [work[col], work[pivotRow]];
        swapSign *= -1;
        det *= -1;
        operations.push({
          operation: "R" + (col + 1) + " ↔ R" + (pivotRow + 1) + " (sign changes)",
          matrix: copyMatrix(work),
          swapSign
        });
      }
      const pivot = work[col][col];
      det *= pivot;
      operations.push({ operation: "Use pivot " + formatNumber(pivot) + " in column " + (col + 1), matrix: copyMatrix(work), pivot: [col, col], swapSign });
      for (let row = col + 1; row < work.length; row++) {
        const factor = work[row][col] / pivot;
        for (let j = col + 1; j < work.length; j++) work[row][j] -= factor * work[col][j];
        work[row][col] = 0;
        operations.push({
          operation: "R" + (row + 1) + " ← R" + (row + 1) + " − " + formatNumber(factor) + "·R" + (col + 1),
          matrix: copyMatrix(work),
          row,
          pivot: [col, col],
          factor,
          swapSign
        });
      }
    }
    const result = Math.abs(det) < 1e-12 ? 0 : det;
    return { result, operations, swapSign };
  }

  // Convert a matrix to reduced row-echelon form with partial pivoting and optional operation snapshots.
  function rref(source, tolerance, recordSteps) {
    const threshold = tolerance === undefined ? DEFAULT_TOLERANCE : tolerance;
    const matrix = copyMatrix(source);
    const steps = [];
    const record = (operation, details) => {
      if (recordSteps) steps.push(Object.assign({ operation, matrix: copyMatrix(matrix) }, details || {}));
    };
    const pivotColumns = [];
    let pivotRow = 0;
    for (let col = 0; col < matrix[0].length && pivotRow < matrix.length; col++) {
      let bestRow = pivotRow;
      for (let row = pivotRow + 1; row < matrix.length; row++) {
        if (Math.abs(matrix[row][col]) > Math.abs(matrix[bestRow][col])) bestRow = row;
      }
      if (Math.abs(matrix[bestRow][col]) <= threshold) continue;
      if (bestRow !== pivotRow) {
        [matrix[bestRow], matrix[pivotRow]] = [matrix[pivotRow], matrix[bestRow]];
        record("R" + (pivotRow + 1) + " ↔ R" + (bestRow + 1), { rows: [pivotRow, bestRow], pivot: [pivotRow, col] });
      }
      const pivot = matrix[pivotRow][col];
      if (Math.abs(pivot - 1) > threshold) {
        matrix[pivotRow] = matrix[pivotRow].map(value => value / pivot);
        record("R" + (pivotRow + 1) + " ← R" + (pivotRow + 1) + " / " + formatNumber(pivot),
          { rows: [pivotRow], pivot: [pivotRow, col], divisor: pivot });
      }
      for (let row = 0; row < matrix.length; row++) {
        if (row === pivotRow) continue;
        const factor = matrix[row][col];
        if (Math.abs(factor) <= threshold) {
          matrix[row][col] = 0;
          continue;
        }
        matrix[row] = matrix[row].map((value, j) => value - factor * matrix[pivotRow][j]);
        matrix[row] = matrix[row].map(value => Math.abs(value) <= threshold ? 0 : value);
        const symbol = factor < 0 ? "+" : "−";
        record("R" + (row + 1) + " ← R" + (row + 1) + " " + symbol + " " +
          formatNumber(Math.abs(factor)) + "·R" + (pivotRow + 1),
          { rows: [row], pivot: [pivotRow, col], factor });
      }
      pivotColumns.push(col);
      pivotRow++;
    }
    for (let row = 0; row < matrix.length; row++) {
      matrix[row] = matrix[row].map(value => Math.abs(value) <= threshold ? 0 : value);
    }
    return { matrix, pivotColumns, steps };
  }

  // Find A^-1 by reducing the augmented matrix [A | I] to [I | A^-1].
  function inverse(matrix) {
    requireSquare(matrix, "The inverse");
    const size = matrix.length;
    const identityMatrix = identity(size);
    const augmented = matrix.map((row, i) => row.concat(identityMatrix[i]));
    const reduced = rref(augmented, 1e-12, false);
    for (let i = 0; i < size; i++) {
      if (reduced.pivotColumns[i] !== i) throw new Error("A is singular, so it has no inverse.");
    }
    return reduced.matrix.map(row => row.slice(size));
  }

  // Count pivot columns in RREF; this is the dimension of the matrix's column space.
  function rank(matrix, tolerance) {
    return rref(matrix, tolerance, false).pivotColumns.length;
  }

  // Compute Euclidean vector length, sqrt(sum(v_i^2)), for normalization and convergence.
  function vectorNorm(vector) {
    return Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  }

  // Construct an orthogonal Q and upper-triangular R using classical Gram-Schmidt.
  function qrDecomposition(matrix) {
    const size = matrix.length;
    const qColumns = [];
    const r = Array.from({ length: size }, () => Array(size).fill(0));
    for (let col = 0; col < size; col++) {
      let vector = matrix.map(row => row[col]);
      for (let previous = 0; previous < qColumns.length; previous++) {
        const projection = qColumns[previous].reduce((sum, value, row) => sum + value * vector[row], 0);
        r[previous][col] = projection;
        vector = vector.map((value, row) => value - projection * qColumns[previous][row]);
      }
      let norm = vectorNorm(vector);
      if (norm < 1e-12) {
        vector = Array.from({ length: size }, (_, row) => row === col ? 1 : 0);
        for (const basis of qColumns) {
          const projection = basis.reduce((sum, value, row) => sum + value * vector[row], 0);
          vector = vector.map((value, row) => value - projection * basis[row]);
        }
        norm = vectorNorm(vector);
      }
      if (norm < 1e-12) throw new Error("QR decomposition could not construct an orthonormal basis.");
      r[col][col] = norm;
      qColumns.push(vector.map(value => value / norm));
    }
    return { q: transpose(qColumns), r };
  }

  // Approximate real eigenvalues with unshifted QR iteration A_(k+1) = R_k Q_k.
  function qrEigenvalues(matrix, iterations) {
    return qrEigenvaluesDetailed(matrix, iterations).result;
  }

  // Preserve the QR matrices from the first iterations while continuing the same eigenvalue loop.
  function qrEigenvaluesDetailed(matrix, iterations, snapshotCount) {
    let current = copyMatrix(matrix);
    const size = current.length;
    const snapshots = [];
    for (let iteration = 0; iteration < (iterations || 2000); iteration++) {
      const decomposition = qrDecomposition(current);
      current = multiplyMatrices(decomposition.r, decomposition.q);
      if (iteration < (snapshotCount === undefined ? 3 : snapshotCount)) snapshots.push(copyMatrix(current));
    }
    let lowerMagnitude = 0;
    for (let row = 1; row < size; row++) {
      for (let col = 0; col < row; col++) lowerMagnitude = Math.max(lowerMagnitude, Math.abs(current[row][col]));
    }
    const result = { values: current.map((row, index) => row[index]), converged: lowerMagnitude < 1e-7, matrix: current };
    return { result, snapshots };
  }

  // Construct the characteristic polynomial with Faddeev-LeVerrier trace identities.
  function characteristicPolynomial(matrix) {
    requireSquare(matrix, "The characteristic polynomial");
    const size = matrix.length;
    const coefficients = [1];
    for (let order = 1; order <= size; order++) {
      let sum = 0;
      for (let power = 1; power <= order; power++) {
        sum += coefficients[order - power] * traceAtPower(matrix, power);
      }
      coefficients.push(-sum / order);
    }
    return { coefficients };
  }

  // Compute tr(A^k), used in the characteristic-polynomial recurrence.
  function traceAtPower(matrix, power) {
    let current = identity(matrix.length);
    for (let index = 0; index < power; index++) current = multiplyMatrices(current, matrix);
    return current.reduce((sum, row, index) => sum + row[index], 0);
  }

  // Build the Google matrix and iterate probability vectors until the L2 change is below tolerance.
  function pageRank(adjacency, damping, tolerance) {
    const size = adjacency.length;
    if (size < 3 || size > 6 || adjacency.some(row => row.length !== size)) {
      throw new Error("PageRank requires a square link matrix from 3×3 to 6×6.");
    }
    if (adjacency.some(row => row.some(value => value < 0))) throw new Error("Link weights must be non-negative.");
    if (!(damping > 0 && damping < 1)) throw new Error("The damping factor must be between 0 and 1.");
    const transition = Array.from({ length: size }, () => Array(size).fill(0));
    for (let source = 0; source < size; source++) {
      const total = adjacency[source].reduce((sum, value) => sum + value, 0);
      for (let destination = 0; destination < size; destination++) {
        transition[destination][source] = total === 0 ? 1 / size : adjacency[source][destination] / total;
      }
    }
    const google = transition.map(row =>
      row.map(value => damping * value + (1 - damping) / size));
    let vector = Array(size).fill(1 / size);
    const iterations = [vector.slice()];
    let converged = false;
    const threshold = tolerance === undefined ? 1e-8 : tolerance;
    for (let iteration = 0; iteration < 10000; iteration++) {
      const next = multiplyMatrixVector(google, vector);
      const difference = vectorNorm(next.map((value, index) => value - vector[index]));
      vector = next;
      iterations.push(vector.slice());
      if (difference < threshold) {
        converged = true;
        break;
      }
    }
    const check = multiplyMatrixVector(google, vector);
    return {
      adjacency: copyMatrix(adjacency),
      transition,
      google,
      vector,
      iterations,
      converged,
      difference: vectorNorm(check.map((value, index) => value - vector[index]))
    };
  }

  // Solve the 2x2 characteristic polynomial λ² - tr(A)λ + det(A) = 0.
  function eigenvalues2x2(matrix) {
    requireSquare(matrix, "Eigenvalues");
    if (matrix.length !== 2) throw new Error("The direct characteristic-polynomial method requires a 2×2 matrix.");
    const trace = matrix[0][0] + matrix[1][1];
    const det = determinant(matrix);
    const discriminant = trace * trace - 4 * det;
    if (discriminant < -1e-12) {
      return { complex: true, real: trace / 2, imaginary: Math.sqrt(-discriminant) / 2, values: [] };
    }
    const root = Math.sqrt(Math.max(0, discriminant));
    return { complex: false, values: [(trace + root) / 2, (trace - root) / 2] };
  }

  // Find a null-space basis by assigning each free variable in RREF and back-substituting pivots.
  function nullSpace(matrix, tolerance) {
    const reduced = rref(matrix, tolerance === undefined ? 1e-6 : tolerance, false);
    const pivots = reduced.pivotColumns;
    const free = Array.from({ length: matrix[0].length }, (_, col) => col).filter(col => !pivots.includes(col));
    return free.map(freeColumn => {
      const vector = Array(matrix[0].length).fill(0);
      vector[freeColumn] = 1;
      pivots.forEach((pivotColumn, row) => { vector[pivotColumn] = -reduced.matrix[row][freeColumn]; });
      const norm = vectorNorm(vector);
      return norm > 0 ? vector.map(value => value / norm) : vector;
    });
  }

  // Build A - λI; its null space is the eigenspace associated with eigenvalue λ.
  function eigenvectors(matrix, lambda, tolerance) {
    const shifted = matrix.map((row, i) => row.map((value, j) => value - (i === j ? lambda : 0)));
    return nullSpace(shifted, tolerance === undefined ? 1e-6 : tolerance);
  }

  // Solve an augmented system by RREF and reject inconsistent or underdetermined systems.
  function solveUnique(matrix, vector, tolerance) {
    if (matrix.length !== vector.length) throw new Error("The coefficient matrix and right-hand side must have the same number of rows.");
    const augmented = matrix.map((row, i) => row.concat(vector[i]));
    const reduced = rref(augmented, tolerance === undefined ? DEFAULT_TOLERANCE : tolerance, false);
    const columns = matrix[0].length;
    const inconsistent = reduced.matrix.some(row =>
      row.slice(0, columns).every(value => Math.abs(value) <= (tolerance || DEFAULT_TOLERANCE)) &&
      Math.abs(row[columns]) > (tolerance || DEFAULT_TOLERANCE));
    if (inconsistent) throw new Error("The system is inconsistent.");
    if (reduced.pivotColumns.filter(column => column < columns).length !== columns) {
      throw new Error("The system does not have a unique solution.");
    }
    return reduced.matrix.slice(0, columns).map(row => row[columns]);
  }

  // Compute a least-squares polynomial using A^T A c = A^T y with a Vandermonde design matrix.
  function leastSquares(points, degree) {
    if (!Number.isInteger(degree) || degree < 1 || degree > 3) throw new Error("Choose a polynomial degree from 1 to 3.");
    if (points.length < degree + 1) throw new Error("This model needs at least " + (degree + 1) + " data points.");
    const design = points.map(([x]) => Array.from({ length: degree + 1 }, (_, power) => Math.pow(x, power)));
    const values = points.map(([, y]) => y);
    const transposed = transpose(design);
    const normalMatrix = multiplyMatrices(transposed, design);
    const normalVector = multiplyMatrixVector(transposed, values);
    const coefficients = solveUnique(normalMatrix, normalVector);
    return { design, normalMatrix, normalVector, coefficients };
  }

  // Create a homogeneous translation matrix that shifts coordinates by (x, y).
  function translationMatrix(x, y) {
    return [[1, 0, x], [0, 1, y], [0, 0, 1]];
  }

  // Create a homogeneous rotation matrix; the angle is in radians.
  function rotationMatrix(angle) {
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    return [[cosine, -sine, 0], [sine, cosine, 0], [0, 0, 1]];
  }

  // Create a homogeneous scale matrix, including optional horizontal and vertical flips.
  function scaleMatrix(x, y) {
    return [[x, 0, 0], [0, y, 0], [0, 0, 1]];
  }

  // Create a homogeneous shear matrix with x/y shear factors.
  function shearMatrix(x, y) {
    return [[1, x, 0], [y, 1, 0], [0, 0, 1]];
  }

  // Apply homogeneous coordinates and divide by w to support affine and projective transforms.
  function transformHomogeneous(matrix, point) {
    const result = multiplyMatrixVector(matrix, [point[0], point[1], 1]);
    if (Math.abs(result[2]) < 1e-12) throw new Error("The transformed point has an invalid homogeneous coordinate.");
    return [result[0] / result[2], result[1] / result[2]];
  }

  // Require equal row and column counts before an operation that needs a square matrix.
  function requireSquare(matrix, label) {
    if (!matrix.length || matrix.length !== matrix[0].length) throw new Error(label + " requires a square matrix.");
  }

  // Round displayed numeric values to four decimals and hide values that round to zero.
  function formatNumber(value) {
    if (!Number.isFinite(value)) return String(value);
    if (Math.abs(value) < 0.00005) return "0";
    return Number(value.toFixed(4)).toString();
  }

  window.LALMath = {
    DEFAULT_TOLERANCE,
    parseMatrix,
    copyMatrix,
    identity,
    transpose,
    addMatrices,
    subtractMatrices,
    multiplyMatrices,
    multiplyMatrixVector,
    determinant,
    determinantDetailed,
    rref,
    inverse,
    rank,
    vectorNorm,
    qrDecomposition,
    qrEigenvalues,
    qrEigenvaluesDetailed,
    characteristicPolynomial,
    pageRank,
    eigenvalues2x2,
    nullSpace,
    eigenvectors,
    solveUnique,
    leastSquares,
    translationMatrix,
    rotationMatrix,
    scaleMatrix,
    shearMatrix,
    transformHomogeneous,
    formatNumber,
    requireSquare
  };
})();
