(function () {
  "use strict";
  window.LALTools = window.LALTools || {};

  function mount(container, options) {
    const saved = options && options.input ? options.input : {};
    container.innerHTML = `
      <header class="tool-head">
        <div><p class="eyebrow">Original lab · pixel geometry</p><h1>Image Transformation Studio</h1>
          <p class="subtitle">Build homogeneous transformation matrices and render them with inverse pixel mapping.</p></div>
        <span class="tool-icon" aria-hidden="true">▧</span>
      </header>
      <section class="panel">
        <div class="field"><label for="image-file">Upload an image</label><input id="image-file" type="file" accept="image/*"></div>
        <div class="button-row">
          <button class="secondary" id="sample-image">Use built-in checkerboard</button>
          <button class="secondary" id="reset-image">Reset</button>
          <button id="download-image" disabled>Download PNG</button>
        </div>
        <div class="image-pair">
          <div><h3>Original</h3><canvas id="source-canvas" width="360" height="280" aria-label="Original image"></canvas></div>
          <div><h3>Transformed</h3><canvas id="output-canvas" width="360" height="280" aria-label="Transformed image"></canvas></div>
        </div>
        <div class="section-heading"><h2>Transform controls</h2></div>
        <div class="range-grid">
          <div class="field"><div class="range-line"><label for="image-rotation">Rotation</label><span id="image-rotation-value">0°</span><input id="image-rotation" type="range" min="-180" max="180" value="0"></div></div>
          <div class="field"><div class="range-line"><label for="scale-x">Scale X</label><span id="scale-x-value">1.00</span><input id="scale-x" type="range" min="0.1" max="3" step="0.05" value="1"></div></div>
          <div class="field"><div class="range-line"><label for="scale-y">Scale Y</label><span id="scale-y-value">1.00</span><input id="scale-y" type="range" min="0.1" max="3" step="0.05" value="1"></div></div>
          <div class="field"><div class="range-line"><label for="shear-x">Shear X</label><span id="shear-x-value">0.00</span><input id="shear-x" type="range" min="-1.5" max="1.5" step="0.05" value="0"></div></div>
          <div class="field"><div class="range-line"><label for="shear-y">Shear Y</label><span id="shear-y-value">0.00</span><input id="shear-y" type="range" min="-1.5" max="1.5" step="0.05" value="0"></div></div>
          <button class="secondary flip-toggle" id="flip-horizontal" type="button" aria-pressed="false">Flip horizontal</button>
          <button class="secondary flip-toggle" id="flip-vertical" type="button" aria-pressed="false">Flip vertical</button>
        </div>
        <div class="field space-top-md">
          <label for="manual-matrix">Manual 3×3 homogeneous matrix (multiplied into the transform)</label>
          <textarea id="manual-matrix" spellcheck="false">1 0 0
0 1 0
0 0 1</textarea>
        </div>
        <div id="image-matrix-steps" class="result" aria-live="polite"></div>
        <div id="image-status" class="result" aria-live="polite"></div>
      </section>`;

    const sourceCanvas = container.querySelector("#source-canvas");
    const outputCanvas = container.querySelector("#output-canvas");
    const sourceContext = sourceCanvas.getContext("2d", { willReadFrequently: true });
    const outputContext = outputCanvas.getContext("2d");
    const controlIds = ["image-rotation", "scale-x", "scale-y", "shear-x", "shear-y"];
    let sourceData = null;
    let historyTimer;

    function drawSample(recordCalculation) {
      sourceCanvas.width = 360;
      sourceCanvas.height = 280;
      sourceContext.fillStyle = "#f4ead0";
      sourceContext.fillRect(0, 0, sourceCanvas.width, sourceCanvas.height);
      const tile = 35;
      for (let y = 0; y < sourceCanvas.height; y += tile) {
        for (let x = 0; x < sourceCanvas.width; x += tile) {
          if ((x / tile + y / tile) % 2 === 0) {
            sourceContext.fillStyle = "#d9c99c";
            sourceContext.fillRect(x, y, tile, tile);
          }
        }
      }
      sourceContext.fillStyle = "#7a5c1e";
      sourceContext.beginPath();
      sourceContext.arc(180, 140, 62, 0, Math.PI * 2);
      sourceContext.fill();
      sourceContext.fillStyle = "#fffcf2";
      sourceContext.fillRect(165, 100, 30, 80);
      sourceContext.fillRect(140, 125, 80, 30);
      sourceData = sourceContext.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
      render(recordCalculation);
    }

    function loadImageFile(file) {
      if (!file || !file.type.startsWith("image/")) throw new Error("Choose a valid image file.");
      const reader = new FileReader();
      reader.onerror = () => LALApp.showError(container.querySelector("#image-status"), new Error("The selected image could not be read."));
      reader.onload = () => {
        const image = new Image();
        image.onerror = () => LALApp.showError(container.querySelector("#image-status"), new Error("The selected image could not be decoded."));
        image.onload = () => {
          const ratio = Math.min(1, 560 / image.width, 560 / image.height);
          sourceCanvas.width = Math.max(1, Math.round(image.width * ratio));
          sourceCanvas.height = Math.max(1, Math.round(image.height * ratio));
          sourceContext.clearRect(0, 0, sourceCanvas.width, sourceCanvas.height);
          sourceContext.drawImage(image, 0, 0, sourceCanvas.width, sourceCanvas.height);
          sourceData = sourceContext.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
          render(true);
        };
        image.src = reader.result;
      };
      reader.readAsDataURL(file);
    }

    function readManualMatrix() {
      const matrix = LALMath.parseMatrix(container.querySelector("#manual-matrix").value);
      LALMath.requireSquare(matrix, "The manual transformation");
      if (matrix.length !== 3) throw new Error("The manual homogeneous transformation must be 3×3.");
      return matrix;
    }

    // Compose centered homogeneous maps in right-to-left application order.
    function composeTransform(manual) {
      const angle = Number(container.querySelector("#image-rotation").value) * Math.PI / 180;
      const sx = Number(container.querySelector("#scale-x").value) * (container.querySelector("#flip-horizontal").getAttribute("aria-pressed") === "true" ? -1 : 1);
      const sy = Number(container.querySelector("#scale-y").value) * (container.querySelector("#flip-vertical").getAttribute("aria-pressed") === "true" ? -1 : 1);
      const shearX = Number(container.querySelector("#shear-x").value);
      const shearY = Number(container.querySelector("#shear-y").value);
      const centerX = sourceCanvas.width / 2;
      const centerY = sourceCanvas.height / 2;
      const parts = [
        ["T(center)", LALMath.translationMatrix(centerX, centerY)],
        ["Manual", manual],
        ["Rotate", LALMath.rotationMatrix(angle)],
        ["Scale / flips", LALMath.scaleMatrix(sx, sy)],
        ["Shear", LALMath.shearMatrix(shearX, shearY)],
        ["T(−center)", LALMath.translationMatrix(-centerX, -centerY)]
      ];
      const combined = parts.reduce((product, [, matrix]) => LALMath.multiplyMatrices(product, matrix), LALMath.identity(3));
      return { combined, parts };
    }

    function syncRangeLabels() {
      container.querySelector("#image-rotation-value").textContent = container.querySelector("#image-rotation").value + "°";
      container.querySelector("#scale-x-value").textContent = Number(container.querySelector("#scale-x").value).toFixed(2);
      container.querySelector("#scale-y-value").textContent = Number(container.querySelector("#scale-y").value).toFixed(2);
      container.querySelector("#shear-x-value").textContent = Number(container.querySelector("#shear-x").value).toFixed(2);
      container.querySelector("#shear-y-value").textContent = Number(container.querySelector("#shear-y").value).toFixed(2);
    }

    function render(recordCalculation) {
      syncRangeLabels();
      if (!sourceData) return;
      const status = container.querySelector("#image-status");
      const stepDisplay = container.querySelector("#image-matrix-steps");
      try {
        const { combined, parts } = composeTransform(readManualMatrix());
        const det = LALMath.determinant(combined);
        const detailed = LALSteps.solve("image", { matrix: combined, points: [[0, 0], [1, 0], [0, 1]] });
        stepDisplay.innerHTML = "<h3>Individual factors (left-to-right product)</h3><div class=\"factor-list\">" +
          parts.map(([label, matrix]) => '<div class="matrix-factor"><strong>' + label + "</strong>" +
            LALApp.matrixHTML(matrix) + "</div>").join("") +
          '</div><p class="hint">With column vectors, the rightmost factor acts first.</p>' +
          '<h3>Combined homogeneous matrix</h3><p class="mono">T(center) × Manual × Rotate × Scale × Shear × T(−center)</p>' +
          LALApp.matrixHTML(combined);
        if (Math.abs(det) < 1e-12) {
          outputContext.clearRect(0, 0, outputCanvas.width, outputCanvas.height);
          status.innerHTML = '<p class="error">Oops! det(T) = 0, so this matrix is singular and cannot be inverted; the image collapses.</p>';
          container.querySelector("#download-image").disabled = true;
          LALApp.showSteps(stepDisplay, detailed);
          return;
        }
        const inverse = LALMath.inverse(combined);
        stepDisplay.innerHTML += "<h3>Inverse mapping matrix T⁻¹</h3>" + LALApp.matrixHTML(inverse);
        LALApp.showSteps(stepDisplay, detailed);
        outputCanvas.width = sourceCanvas.width;
        outputCanvas.height = sourceCanvas.height;
        const output = outputContext.createImageData(outputCanvas.width, outputCanvas.height);
        const source = sourceData.data;
        const width = sourceCanvas.width;
        const height = sourceCanvas.height;
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const point = LALMath.transformHomogeneous(inverse, [x, y]);
            const sourceX = Math.round(point[0]);
            const sourceY = Math.round(point[1]);
            if (sourceX < 0 || sourceX >= width || sourceY < 0 || sourceY >= height) continue;
            const sourceIndex = (sourceY * width + sourceX) * 4;
            const targetIndex = (y * width + x) * 4;
            output.data[targetIndex] = source[sourceIndex];
            output.data[targetIndex + 1] = source[sourceIndex + 1];
            output.data[targetIndex + 2] = source[sourceIndex + 2];
            output.data[targetIndex + 3] = source[sourceIndex + 3];
          }
        }
        outputContext.putImageData(output, 0, 0);
        const affine = Math.abs(combined[2][0]) < 1e-10 && Math.abs(combined[2][1]) < 1e-10;
        status.innerHTML = "<p>det(T) = <span class=\"mono\">" + LALMath.formatNumber(det) +
          "</span> · " + (affine ? "Area factor = |det(T)| = " + LALMath.formatNumber(Math.abs(det)) :
            "The manual perspective transform has position-dependent area scaling") +
          (det < 0 ? "; orientation flips." : "; orientation is preserved.") + "</p>";
        container.querySelector("#download-image").disabled = false;
        if (recordCalculation) {
          clearTimeout(historyTimer);
          historyTimer = setTimeout(() => {
            LALApp.recordHistory("imagelab", {
              rotation: container.querySelector("#image-rotation").value,
              scaleX: container.querySelector("#scale-x").value,
              scaleY: container.querySelector("#scale-y").value,
              shearX: container.querySelector("#shear-x").value,
              shearY: container.querySelector("#shear-y").value,
              flipX: container.querySelector("#flip-horizontal").getAttribute("aria-pressed") === "true",
              flipY: container.querySelector("#flip-vertical").getAttribute("aria-pressed") === "true",
              manual: container.querySelector("#manual-matrix").value
            }, "det(T) = " + LALMath.formatNumber(det));
          }, 800);
        }
      } catch (error) {
        LALApp.showError(status, error);
        container.querySelector("#download-image").disabled = true;
      }
    }

    container.querySelector("#image-file").addEventListener("change", event => {
      try { loadImageFile(event.target.files[0]); }
      catch (error) { LALApp.showError(container.querySelector("#image-status"), error); }
    });
    container.querySelector("#sample-image").addEventListener("click", () => drawSample(true));
    controlIds.forEach(id => container.querySelector("#" + id).addEventListener("input", () => render(true)));
    ["flip-horizontal", "flip-vertical"].forEach(id => {
      container.querySelector("#" + id).addEventListener("click", event => {
        const pressed = event.currentTarget.getAttribute("aria-pressed") !== "true";
        event.currentTarget.setAttribute("aria-pressed", String(pressed));
        render(true);
      });
    });
    container.querySelector("#manual-matrix").addEventListener("input", () => render(true));
    container.querySelector("#download-image").addEventListener("click", () => {
      const link = document.createElement("a");
      link.download = "matrixy-transformed.png";
      link.href = outputCanvas.toDataURL("image/png");
      link.click();
    });
    container.querySelector("#reset-image").addEventListener("click", () => {
      controlIds.forEach((id, index) => {
        container.querySelector("#" + id).value = index === 0 ? "0" : (index < 3 ? "1" : "0");
      });
      container.querySelector("#flip-horizontal").setAttribute("aria-pressed", "false");
      container.querySelector("#flip-vertical").setAttribute("aria-pressed", "false");
      container.querySelector("#manual-matrix").value = "1 0 0\n0 1 0\n0 0 1";
      container.querySelector("#image-file").value = "";
      drawSample(true);
    });

    if (saved && typeof saved === "object") {
      if (saved.rotation !== undefined) container.querySelector("#image-rotation").value = saved.rotation;
      if (saved.scaleX !== undefined) container.querySelector("#scale-x").value = saved.scaleX;
      if (saved.scaleY !== undefined) container.querySelector("#scale-y").value = saved.scaleY;
      if (saved.shearX !== undefined) container.querySelector("#shear-x").value = saved.shearX;
      if (saved.shearY !== undefined) container.querySelector("#shear-y").value = saved.shearY;
      if (saved.flipX !== undefined) container.querySelector("#flip-horizontal").setAttribute("aria-pressed", String(Boolean(saved.flipX)));
      if (saved.flipY !== undefined) container.querySelector("#flip-vertical").setAttribute("aria-pressed", String(Boolean(saved.flipY)));
      if (typeof saved.manual === "string") container.querySelector("#manual-matrix").value = saved.manual;
    }
    drawSample(false);
  }

  window.LALTools.imagelab = {
    id: "imagelab",
    name: "Image Transformation Studio",
    route: "#/tools/imagelab",
    description: "Transform image pixels with homogeneous matrices and inverse mapping.",
    concept: "Homogeneous coordinates · inverse mapping · determinants",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m4 18 5-5 3 3 3-4 5 6"/></svg>',
    mount
  };
})();
