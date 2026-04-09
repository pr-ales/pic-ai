import { PARAMS } from "./simulation/config.js";
import { PlasmaSimulator } from "./simulation/simulator.js";
import { createControls } from "./ui/controls.js";
import { PlasmaRenderer } from "./ui/renderer.js";

const controlsRoot = document.getElementById("controls-root");
const playPauseBtn = document.getElementById("play-pause-btn");
const resetBtn = document.getElementById("reset-btn");
const objectEnabledInput = document.getElementById("object-enabled");
const objectModeSelect = document.getElementById("object-mode");
const boundaryEnabledInput = document.getElementById("boundary-enabled");
const viewModeSelect = document.getElementById("view-mode");
const diagnosticsRoot = document.getElementById("diagnostics");
const canvas = document.getElementById("plasma-canvas");

const initialParams = Object.fromEntries(
  Object.entries(PARAMS).map(([key, value]) => [key, value.default]),
);

let viewMode = "density";
let running = true;
let fps = 0;
let frameCounter = 0;
let fpsWindowStart = performance.now();
let pendingParams = {
  ...initialParams,
  objectEnabled: true,
  objectMode: "grounded",
  boundaryEnabled: false,
  boundaryRightPotential: initialParams.boundaryLeftPotential,
  boundaryTopPotential: initialParams.boundaryBottomPotential,
  trackedParticleIndex: 0,
};

let simulator = new PlasmaSimulator(pendingParams);
const renderer = new PlasmaRenderer(canvas);

createControls(controlsRoot, initialParams, (state, changedKey) => {
  pendingParams = { ...pendingParams, ...state };
  if (changedKey === "timeStep" || changedKey === "stepsPerFrame") {
    simulator.params.timeStep = state.timeStep;
    simulator.params.stepsPerFrame = Math.round(state.stepsPerFrame);
  }
  if (changedKey === "electronTemp" || changedKey === "magneticDirectionDeg" || changedKey === "magneticRhoLOverDebye") {
    simulator.params.electronTemp = pendingParams.electronTemp;
    simulator.updateMagneticField({
      directionDeg: pendingParams.magneticDirectionDeg,
      rhoLOverDebye: pendingParams.magneticRhoLOverDebye,
    });
  }
  if (
    changedKey === "boundaryLeftPotential" ||
    changedKey === "boundaryBottomPotential"
  ) {
    if (changedKey === "boundaryLeftPotential") {
      pendingParams.boundaryRightPotential = pendingParams.boundaryLeftPotential;
    }
    if (changedKey === "boundaryBottomPotential") {
      pendingParams.boundaryTopPotential = pendingParams.boundaryBottomPotential;
    }
    simulator.updateBoundary({
      enabled: pendingParams.boundaryEnabled,
      left: pendingParams.boundaryLeftPotential,
      right: pendingParams.boundaryRightPotential,
      bottom: pendingParams.boundaryBottomPotential,
      top: pendingParams.boundaryTopPotential,
    });
  }
  if (changedKey === "objectPotential" || changedKey === "objectRadiusCells") {
    simulator.updateConductor({
      enabled: pendingParams.objectEnabled,
      mode: pendingParams.objectMode,
      radiusCells: pendingParams.objectRadiusCells,
      potential: pendingParams.objectPotential,
      externalBias: pendingParams.objectExternalBias,
    });
  }
  if (changedKey === "objectExternalBias") {
    simulator.updateConductor({
      enabled: pendingParams.objectEnabled,
      mode: pendingParams.objectMode,
      radiusCells: pendingParams.objectRadiusCells,
      potential: pendingParams.objectPotential,
      externalBias: pendingParams.objectExternalBias,
    });
  }
  if (changedKey === "trackedParticleIndex") {
    simulator.updateTrackedParticleIndex(Math.round(state.trackedParticleIndex));
  }
});

objectEnabledInput.checked = true;
objectEnabledInput.addEventListener("change", () => {
  pendingParams.objectEnabled = objectEnabledInput.checked;
  simulator.updateConductor({
    enabled: pendingParams.objectEnabled,
    mode: pendingParams.objectMode,
    radiusCells: pendingParams.objectRadiusCells,
    potential: pendingParams.objectPotential,
    externalBias: pendingParams.objectExternalBias,
  });
});

objectModeSelect.value = "grounded";
objectModeSelect.addEventListener("change", () => {
  pendingParams.objectMode = objectModeSelect.value;
  simulator.updateConductor({
    enabled: pendingParams.objectEnabled,
    mode: pendingParams.objectMode,
    radiusCells: pendingParams.objectRadiusCells,
    potential: pendingParams.objectPotential,
    externalBias: pendingParams.objectExternalBias,
  });
});

boundaryEnabledInput.checked = false;
boundaryEnabledInput.addEventListener("change", () => {
  pendingParams.boundaryEnabled = boundaryEnabledInput.checked;
  pendingParams.boundaryRightPotential = pendingParams.boundaryLeftPotential;
  pendingParams.boundaryTopPotential = pendingParams.boundaryBottomPotential;
  simulator.updateBoundary({
    enabled: pendingParams.boundaryEnabled,
    left: pendingParams.boundaryLeftPotential,
    right: pendingParams.boundaryRightPotential,
    bottom: pendingParams.boundaryBottomPotential,
    top: pendingParams.boundaryTopPotential,
  });
});

playPauseBtn.addEventListener("click", () => {
  running = !running;
  playPauseBtn.textContent = running ? "Pause" : "Play";
});

resetBtn.addEventListener("click", () => {
  simulator = new PlasmaSimulator(pendingParams);
});

viewModeSelect.addEventListener("change", () => {
  viewMode = viewModeSelect.value;
});

function loop(now) {
  if (running) {
    simulator.advanceOneFrame();
  }

  renderer.draw({
    mode: viewMode,
    density: simulator.ionDensity,
    potential: simulator.potential,
    conductorMask: simulator.params.objectEnabled ? simulator.conductorMask : null,
    nx: simulator.nx,
    ny: simulator.ny,
    time: simulator.time,
    particleHistory: simulator.particleHistory,
    particles: simulator.particles,
    trackedParticleIndex: simulator.trackedParticleIndex,
    domainLength: simulator.domainLength,
    domainHeight: simulator.domainHeight,
  });

  updateDiagnostics(simulator.getDiagnostics(fps));
  updateFps(now);
  requestAnimationFrame(loop);
}

function updateFps(now) {
  frameCounter += 1;
  const elapsed = now - fpsWindowStart;
  if (elapsed >= 500) {
    fps = (1000 * frameCounter) / elapsed;
    frameCounter = 0;
    fpsWindowStart = now;
  }
}

function updateDiagnostics(values) {
  const rows = [
    ["time", values.time.toFixed(3)],
    ["grid", values.gridShape],
    ["kinetic", values.kinetic.toFixed(4)],
    ["field", values.fieldEnergy.toFixed(4)],
    ["total energy", values.totalEnergy.toFixed(4)],
    ["solver residual", values.residual.toExponential(2)],
    ["Debye/dx", values.debyeResolution.toFixed(2)],
    ["B direction", `${Math.round(values.magneticDirectionDeg)} deg`],
    ["rhoL/lambdaD", values.magneticRhoLOverDebye.toFixed(2)],
    ["|B|", values.magneticMagnitude.toExponential(2)],
    [
      "boundaries",
      values.boundaryEnabled
        ? `on (L=${values.boundaryLeftPotential.toFixed(2)}, R=${values.boundaryRightPotential.toFixed(2)}, B=${values.boundaryBottomPotential.toFixed(2)}, T=${values.boundaryTopPotential.toFixed(2)})`
        : "off",
    ],
    [
      "object",
      values.objectEnabled
        ? `${values.objectMode} (r=${values.objectRadiusCells}, V=${values.objectPotential.toFixed(2)})`
        : "off",
    ],
    ["external bias Ex", values.objectExternalBias.toFixed(2)],
    ["object cells", String(values.objectCellCount)],
    ["collected/frame", String(values.collectedThisFrame)],
    ["collected total", String(values.collectedTotal)],
    ["tracked particle", `${values.trackedParticleIndex} (${values.trackedParticleHistoryLength} points)`],
    ["fps", values.fps.toFixed(1)],
  ];

  diagnosticsRoot.textContent = "";
  for (const [name, value] of rows) {
    const wrap = document.createElement("div");
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    dt.textContent = name;
    dd.textContent = value;
    wrap.append(dt, dd);
    diagnosticsRoot.append(wrap);
  }
}

requestAnimationFrame(loop);
