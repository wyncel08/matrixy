(function () {
  "use strict";
  window.LALTools = window.LALTools || {};

  function mount(container, options) {
    const saved = options && options.input ? options.input : {};
    container.innerHTML = `
      <header class="tool-head">
        <div><p class="eyebrow">Core tool · geometry</p><h1>2D Transformations</h1>
          <p class="subtitle">See how a linear map changes a familiar shape and its area.</p></div>
        <span class="tool-icon" aria-hidden="true">↗</span>
      </header>
      <section class="panel">
        <div class="transform-layout">
          <canvas id="transform-canvas" width="440" height="440" aria-label="Graph of the original and transformed house shape"></canvas>
          <div>
            <h3>Transformation matrix T</h3>
            <div class="matrix-inputs">
              <label>a<input id="transform-a" type="number" step="any" value="1"></label>
              <label>b<input id="transform-b" type="number" step="any" value="0"></label>
              <label>c<input id="transform-c" type="number" step="any" value="0"></label>
              <label>d<input id="transform-d" type="number" step="any" value="1"></label>
            </div>
            <div class="field space-top-sm">
              <label for="rotation">Rotation: <span id="rotation-label">45°</span></label>
              <input id="rotation" type="range" min="-180" max="180" value="45">
            </div>
            <div class="button-row compact">
              <button data-preset="rotate">Rotate</button>
              <button class="secondary" data-preset="reflect-x">Reflect over x-axis</button>
              <button class="secondary" data-preset="reflect-y">Reflect over y-axis</button>
              <button class="secondary" data-preset="scale">Scale 1.5×</button>
              <button class="secondary" data-preset="shear">Shear</button>
              <button class="secondary" data-preset="reset">Reset</button>
            </div>
            <div id="transform-summary" aria-live="polite"></div>
            <p class="hint">The shape's area is multiplied by |det(T)|. Orientation flips when det(T) is negative, and the shape collapses when det(T) is 0.</p>
          </div>
        </div>
      </section>`;

    const fields = ["a", "b", "c", "d"].map(letter => container.querySelector("#transform-" + letter));
    const canvas = container.querySelector("#transform-canvas");
    const context = canvas.getContext("2d");
    const house = [[0, 0], [2, 0], [2, 2], [1, 3], [0, 2]];
    const origin = { x: 220, y: 310 };
    const scale = 65;
    let historyTimer;

    function currentTransform() {
      const values = fields.map(field => Number(field.value));
      if (values.some(value => !Number.isFinite(value))) throw new Error("Enter finite values for all entries of T.");
      return [[values[0], values[1]], [values[2], values[3]]];
    }

    function drawGrid() {
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--grid").trim();
      context.lineWidth = 1;
      for (let x = 25; x < canvas.width; x += scale / 2) {
        context.beginPath(); context.moveTo(x, 0); context.lineTo(x, canvas.height); context.stroke();
      }
      for (let y = 25; y < canvas.height; y += scale / 2) {
        context.beginPath(); context.moveTo(0, y); context.lineTo(canvas.width, y); context.stroke();
      }
      context.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--mute").trim();
      context.lineWidth = 1.5;
      context.beginPath(); context.moveTo(0, origin.y); context.lineTo(canvas.width, origin.y); context.stroke();
      context.beginPath(); context.moveTo(origin.x, 0); context.lineTo(origin.x, canvas.height); context.stroke();
    }

    function drawPolygon(points, dashed, filled) {
      context.beginPath();
      points.forEach((point, index) => {
        const x = origin.x + point[0] * scale;
        const y = origin.y - point[1] * scale;
        if (index === 0) context.moveTo(x, y); else context.lineTo(x, y);
      });
      context.closePath();
      if (filled) {
        context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--acc").trim() + "33";
        context.fill();
      }
      context.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--acc").trim();
      context.lineWidth = dashed ? 2 : 3;
      context.setLineDash(dashed ? [7, 5] : []);
      context.stroke();
      context.setLineDash([]);
    }

    function update(recordCalculation) {
      drawGrid();
      try {
        const matrix = currentTransform();
        const detailed = LALSteps.solve("transform", { matrix, points: house.slice(0, 3) });
        const det = detailed.result.determinant;
        const transformed = house.map(point => LALMath.multiplyMatrixVector(matrix, point));
        drawPolygon(house, true, false);
        drawPolygon(transformed, false, true);
        container.querySelector("#transform-summary").innerHTML =
          '<div class="math-block">T = ' + LALApp.matrixHTML(matrix) + '</div><p>det(T) = <span class="mono">' +
          LALMath.formatNumber(det) + '</span> · Area factor = <span class="mono">' +
          LALMath.formatNumber(Math.abs(det)) + "</span></p>";
        LALApp.showSteps(container.querySelector("#transform-summary"), detailed);
        if (recordCalculation) {
          clearTimeout(historyTimer);
          historyTimer = setTimeout(() => {
            LALApp.recordHistory("transform", { matrix }, "det(T) = " + LALMath.formatNumber(det));
          }, 700);
        }
      } catch (error) {
        LALApp.showError(container.querySelector("#transform-summary"), error);
        drawPolygon(house, true, false);
      }
    }

    function setTransform(matrix, recordCalculation) {
      [matrix[0][0], matrix[0][1], matrix[1][0], matrix[1][1]].forEach((value, index) => {
        fields[index].value = Number(value.toFixed(6)).toString();
      });
      update(recordCalculation);
    }

    fields.forEach(field => field.addEventListener("input", () => update(true)));
    container.querySelector("#rotation").addEventListener("input", event => {
      const degrees = Number(event.target.value);
      container.querySelector("#rotation-label").textContent = degrees + "°";
      setTransform([[Math.cos(degrees * Math.PI / 180), -Math.sin(degrees * Math.PI / 180)],
        [Math.sin(degrees * Math.PI / 180), Math.cos(degrees * Math.PI / 180)]], true);
    });
    const presets = {
      rotate: angle => [[Math.cos(angle), -Math.sin(angle)], [Math.sin(angle), Math.cos(angle)]],
      "reflect-x": () => [[1, 0], [0, -1]],
      "reflect-y": () => [[-1, 0], [0, 1]],
      scale: () => [[1.5, 0], [0, 1.5]],
      shear: () => [[1, 1], [0, 1]],
      reset: () => [[1, 0], [0, 1]]
    };
    container.querySelectorAll("[data-preset]").forEach(button => {
      button.addEventListener("click", () => {
        const angle = Number(container.querySelector("#rotation").value) * Math.PI / 180;
        setTransform(presets[button.dataset.preset](angle), true);
      });
    });

    if (Array.isArray(saved.matrix) && saved.matrix.length === 2) {
      setTransform(saved.matrix, false);
    } else {
      const initialAngle = Number(container.querySelector("#rotation").value) * Math.PI / 180;
      setTransform([[Math.cos(initialAngle), -Math.sin(initialAngle)],
        [Math.sin(initialAngle), Math.cos(initialAngle)]], false);
    }
  }

  window.LALTools.transform = {
    id: "transform",
    name: "2D Transformations",
    route: "#/tools/transform",
    description: "Apply linear maps to a shape and visualize the result.",
    concept: "Linear transformations · determinant · area",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 20 20 4M5 5h5v5M14 14h5v5M3 13v7h7"/></svg>',
    mount
  };
})();
