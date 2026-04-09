import { PARAMS } from "../simulation/config.js";

export function createControls(root, initialParams, onLiveChange) {
  const state = { ...initialParams };
  const entries = [
    "particleCount",
    "cellCount",
    "electronTemp",
    "timeStep",
    "stepsPerFrame",
    "perturbation",
    "magneticDirectionDeg",
    "magneticRhoLOverDebye",
    "boundaryLeftPotential",
    "boundaryBottomPotential",
    "objectRadiusCells",
    "objectPotential",
    "objectExternalBias",
    "trackedParticleIndex",
  ];

  for (const key of entries) {
    const meta = PARAMS[key];
    const wrap = document.createElement("div");
    wrap.className = "control-item";

    const label = document.createElement("label");
    const title = document.createElement("span");
    title.textContent = meta.label;
    const out = document.createElement("output");
    out.value = formatValue(key, state[key]);
    out.textContent = out.value;
    label.append(title, out);

    const input = document.createElement("input");
    input.type = "range";
    input.min = String(meta.min);
    input.max = String(meta.max);
    input.step = String(meta.step);
    input.value = String(state[key]);

    input.addEventListener("input", () => {
      const numeric = Number(input.value);
      state[key] = numeric;
      const display = formatValue(key, numeric);
      out.value = display;
      out.textContent = display;
      onLiveChange({ ...state }, key);
    });

    wrap.append(label, input);
    root.append(wrap);
  }

  return {
    getState() {
      return { ...state };
    },
  };
}

function formatValue(key, value) {
  if (
    key === "particleCount" ||
    key === "cellCount" ||
    key === "stepsPerFrame" ||
    key === "objectRadiusCells" ||
    key === "magneticDirectionDeg"
  ) {
    return String(Math.round(value));
  }
  if (key === "timeStep") {
    return value.toFixed(4);
  }
  return value.toFixed(2);
}
