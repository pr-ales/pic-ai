export const PARAMS = {
  particleCount: { min: 500, max: 12000, step: 100, default: 3000, label: "Ion particles" },
  cellCount: { min: 24, max: 128, step: 8, default: 64, label: "Grid cells per axis" },
  electronTemp: { min: 0.2, max: 4.0, step: 0.1, default: 1.0, label: "Te (normalized)" },
  timeStep: { min: 0.0005, max: 0.05, step: 0.0005, default: 0.01, label: "dt" },
  stepsPerFrame: { min: 1, max: 16, step: 1, default: 4, label: "Steps/frame" },
  perturbation: { min: 0.0, max: 0.25, step: 0.01, default: 0.05, label: "Density perturbation" },
  magneticDirectionDeg: { min: 0, max: 360, step: 1, default: 0, label: "B direction (deg)" },
  magneticRhoLOverDebye: { min: 0.2, max: 30.0, step: 0.1, default: 6.0, label: "rhoL / lambdaD" },
  boundaryLeftPotential: { min: -10.0, max: 10.0, step: 0.05, default: 0.0, label: "Boundary left/right V" },
  boundaryRightPotential: { min: -10.0, max: 10.0, step: 0.05, default: 0.0, label: "Boundary right V (paired)" },
  boundaryBottomPotential: { min: -10.0, max: 10.0, step: 0.05, default: 0.0, label: "Boundary bottom/top V" },
  boundaryTopPotential: { min: -10.0, max: 10.0, step: 0.05, default: 0.0, label: "Boundary top V (paired)" },
  objectRadiusCells: { min: 1, max: 20, step: 1, default: 3, label: "Object radius (cells)" },
  objectPotential: { min: -10.0, max: 10.0, step: 0.05, default: 0.5, label: "Object potential" },
  objectExternalBias: { min: -1.0, max: 1.0, step: 0.02, default: 0.0, label: "External bias Ex" },
  trackedParticleIndex: { min: 0, max: 11999, step: 10, default: 0, label: "Track particle #" },
};

export const SIM_DEFAULTS = {
  domainLength: 1,
  domainHeight: 1,
  ionTemperature: 1.0,
  maxFieldSolverIterations: 80,
  fieldSolverTolerance: 1e-5,
};

export function clampParam(name, value) {
  const def = PARAMS[name];
  if (!def) {
    return value;
  }
  return Math.min(def.max, Math.max(def.min, value));
}
