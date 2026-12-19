# Matrixy

A no-dependency, browser-based programming project for MATH 018 Long Exam 2. Open `index.html` directly in a modern browser; no server, build step, framework, or network connection is required.

## Folder structure

```text
index.html
css/
  style.css
js/
  steps.js
  app.js
  linalg.js
  tools/
    calculator.js
    solver.js
    eigen.js
    transform.js
    imagelab.js
    pagerank.js
    regression.js
    solveany.js
```

## Tools and pages

- **Matrix Calculator** — addition, subtraction, multiplication, transpose, determinant, inverse, and rank.
- **System Solver** — Gauss-Jordan elimination with a matrix snapshot after every row operation and a solution classification.
- **Eigenvalues & Eigenvectors** — characteristic-polynomial eigenvalues for 2×2 matrices and QR iteration for 3×3/4×4 matrices.
- **2D Transformations** — interactive canvas visualization, matrix presets, determinant, and area/orientation interpretation.
- **Image Transformation Studio** — upload or generate a sample image, compose homogeneous matrices, inverse-map pixels, and download a PNG.
- **PageRank / Markov Chain** — construct a Google matrix, inspect power-iteration vectors, and visualize the network and ranks.
- **Curve Fitting by Least Squares** — fit degree 1–3 polynomials and inspect the design matrix and normal equations.
- **Dashboard, Learn, History, About** — tool launch cards, quick calculation, searchable glossary, browser history, and project notes.
- **Solve Any Problem** — a guided workspace for all calculation types, with examples and randomized practice problems.

## Libraries

None. The app uses plain HTML, CSS, and vanilla JavaScript, plus browser APIs such as Canvas, FileReader, and localStorage. It does not load frameworks, packages, CDNs, or third-party scripts.

## AI assistance

AI assistance was used to help draft and organize implementation ideas and code. Group members should review the math, verify the behavior, replace the About-page team placeholders, and disclose any AI assistance according to their course requirements.

## Step-by-step engine

`js/steps.js` generates input-specific teaching steps and renders them beneath each result. A solution has the shape `{ result, steps }`; each step contains a short `title`, student-facing `explanation`, mathematical `formula`, zero or more numeric `matrices`, and an optional `note`. Row-operation steps may also provide highlight metadata and fraction/decimal formula variants. The renderer includes accessible disclosure, one-step navigation, show-all, playback, detail level, fraction display, copy, and print controls.

To add a problem type, implement its numeric operation in `js/linalg.js`, add a generator branch to `LALSteps.solve` in `js/steps.js` that calls that shared math routine, and return a final step answer that is checked against the direct result. Connect the input and result to the renderer from the relevant tool module. Keep DOM rendering out of `js/linalg.js`.

## TESTS

The following numerical and step-output checks are supported by the project:

1. The determinant steps for `[[2,1],[5,3]]` end with `2·3 − 1·5 = 1`.
2. The inverse steps for `[[2,1],[5,3]]` end with `[[3,-1],[-5,2]]` and verify `A·A⁻¹ = I`.
3. The augmented system `1 1 1 6 / 0 2 5 -4 / 2 5 -1 27` ends with `x=5, y=3, z=-2`; substitution satisfies all three equations.
4. `[[4,1],[2,3]]` produces `λ² − 7λ + 10 = 0`, eigenvalues 5 and 2, and verified eigenvectors.
5. A 90° rotation maps `(1,0)` to `(0,1)`.
6. PageRank's stationary probability vector sums to 1 within floating-point tolerance.
7. Least-squares fitting `(1,2), (2,4), (3,6)` with a line gives slope 2 and intercept 0.
8. The inconsistent augmented system `1 2 3 / 2 4 7` reports no solution because its reduction contains `0 = 1`.
