import { SIM_DEFAULTS, clampParam } from "./config.js";
import { seededRandom, gaussian } from "./random.js";
import { initializeParticles, pushIons } from "./particles.js";
import { depositIonsCIC2D, interpolateFieldToParticles2D } from "./deposition.js";
import { solvePotentialLinearBoltzmann2D, electricFieldFromPotential2D } from "./fields.js";

export class PlasmaSimulator {
  constructor(params) {
    this.reset(params);
  }

  reset(params) {
    this.params = {
      particleCount: Math.round(clampParam("particleCount", params.particleCount)),
      cellCount: Math.round(clampParam("cellCount", params.cellCount)),
      electronTemp: clampParam("electronTemp", params.electronTemp),
      timeStep: clampParam("timeStep", params.timeStep),
      stepsPerFrame: Math.round(clampParam("stepsPerFrame", params.stepsPerFrame)),
      perturbation: clampParam("perturbation", params.perturbation),
      magneticDirectionDeg: clampParam("magneticDirectionDeg", params.magneticDirectionDeg),
      magneticRhoLOverDebye: clampParam("magneticRhoLOverDebye", params.magneticRhoLOverDebye),
      boundaryLeftPotential: clampParam("boundaryLeftPotential", params.boundaryLeftPotential),
      boundaryRightPotential: clampParam("boundaryRightPotential", params.boundaryRightPotential),
      boundaryBottomPotential: clampParam("boundaryBottomPotential", params.boundaryBottomPotential),
      boundaryTopPotential: clampParam("boundaryTopPotential", params.boundaryTopPotential),
      boundaryEnabled: params.boundaryEnabled === true,
      objectRadiusCells: Math.round(clampParam("objectRadiusCells", params.objectRadiusCells)),
      objectPotential: clampParam("objectPotential", params.objectPotential),
      objectExternalBias: clampParam("objectExternalBias", params.objectExternalBias),
      objectMode: params.objectMode === "floating" ? "floating" : "grounded",
      objectEnabled: params.objectEnabled !== false,
    };

    // Compute Debye length from electron temperature
    const debyeLength = Math.sqrt(this.params.electronTemp);
    
    // Scale domain so that each cell is exactly 1 Debye length
    // This ensures proper normalization: dx = domainLength / cellCount = debyeLength
    const baseGridSize = this.params.cellCount;
    this.domainLength = baseGridSize * debyeLength;
    this.domainHeight = baseGridSize * debyeLength;
    
    // Compute ion thermal speed from ion temperature for self-consistent PIC
    // Ion thermal speed should scale as sqrt(T_i)
    const ionThermalSpeed = Math.sqrt(SIM_DEFAULTS.ionTemperature);
    
    this.rng = seededRandom(0xdecafbad);
    this.time = 0;
    this.chargeToMass = 1;

    this.particles = initializeParticles({
      particleCount: this.params.particleCount,
      domainLength: this.domainLength,
      domainHeight: this.domainHeight,
      thermalSpeed: ionThermalSpeed,
      perturbation: this.params.perturbation,
      rng: this.rng,
    });

    this.nx = this.params.cellCount;
    this.ny = this.params.cellCount;
    const nCells = this.nx * this.ny;
    this.ionDensity = new Float64Array(nCells);
    this.potential = new Float64Array(nCells);
    this.exField = new Float64Array(nCells);
    this.eyField = new Float64Array(nCells);
    this.exOnParticles = new Float64Array(this.params.particleCount);
    this.eyOnParticles = new Float64Array(this.params.particleCount);
    this.conductorMask = new Uint8Array(nCells);
    this.conductorCellCount = 0;
    this.activeConductorPotential = this.params.objectPotential;
    this.bx = 0;
    this.by = 0;
    this.bMagnitude = 0;
    this.updateMagneticField({
      directionDeg: this.params.magneticDirectionDeg,
      rhoLOverDebye: this.params.magneticRhoLOverDebye,
    });
    this.updateBoundary({
      enabled: this.params.boundaryEnabled,
      left: this.params.boundaryLeftPotential,
      right: this.params.boundaryRightPotential,
      bottom: this.params.boundaryBottomPotential,
      top: this.params.boundaryTopPotential,
    });
    this.updateConductor({
      enabled: this.params.objectEnabled,
      mode: this.params.objectMode,
      radiusCells: this.params.objectRadiusCells,
      potential: this.params.objectPotential,
      externalBias: this.params.objectExternalBias,
    });
    this.collectedCount = 0;
    this.collectedThisFrame = 0;
    this.lastResidual = 0;
    this.trackedParticleIndex = Math.min(0, params.trackedParticleIndex || 0);
    this.particleHistory = [];
    this.maxHistoryLength = 1000;
  }

  updateBoundary({ enabled, left, right, bottom, top }) {
    this.params.boundaryEnabled = Boolean(enabled);
    this.params.boundaryLeftPotential = clampParam("boundaryLeftPotential", left);
    this.params.boundaryRightPotential = clampParam("boundaryRightPotential", right);
    this.params.boundaryBottomPotential = clampParam("boundaryBottomPotential", bottom);
    this.params.boundaryTopPotential = clampParam("boundaryTopPotential", top);
  }

  updateMagneticField({ directionDeg, rhoLOverDebye }) {
    this.params.magneticDirectionDeg = clampParam("magneticDirectionDeg", directionDeg);
    this.params.magneticRhoLOverDebye = clampParam("magneticRhoLOverDebye", rhoLOverDebye);

    const debyeLength = Math.sqrt(this.params.electronTemp);
    const vThermal = Math.sqrt(SIM_DEFAULTS.ionTemperature);
    const ratio = Math.max(this.params.magneticRhoLOverDebye, 1e-6);
    this.bMagnitude = vThermal / (ratio * debyeLength);

    const theta = (this.params.magneticDirectionDeg * Math.PI) / 180;
    this.bx = this.bMagnitude * Math.cos(theta);
    this.by = this.bMagnitude * Math.sin(theta);
  }

  updateConductor({ enabled, mode, radiusCells, potential, externalBias }) {
    this.params.objectEnabled = Boolean(enabled);
    this.params.objectMode = mode === "floating" ? "floating" : "grounded";
    this.params.objectRadiusCells = Math.round(clampParam("objectRadiusCells", radiusCells));
    this.params.objectPotential = clampParam("objectPotential", potential);
    this.params.objectExternalBias = clampParam("objectExternalBias", externalBias);
    this.conductorMask.fill(0);
    this.conductorCellCount = 0;
    this.activeConductorPotential = this.params.objectPotential;

    if (!this.params.objectEnabled) {
      return;
    }

    const cx = Math.floor(this.nx / 2);
    const cy = Math.floor(this.ny / 2);
    const r = this.params.objectRadiusCells;
    const r2 = r * r;

    for (let j = 0; j < this.ny; j += 1) {
      const dy = j - cy;
      for (let i = 0; i < this.nx; i += 1) {
        const dx = i - cx;
        if (dx * dx + dy * dy <= r2) {
          const idx = j * this.nx + i;
          this.conductorMask[idx] = 1;
          this.potential[idx] = this.activeConductorPotential;
          this.conductorCellCount += 1;
        }
      }
    }
  }

  step() {
    const dt = this.params.timeStep;
    depositIonsCIC2D(
      this.particles.x,
      this.particles.y,
      this.domainLength,
      this.domainHeight,
      this.nx,
      this.ny,
      this.ionDensity,
    );

    if (this.params.objectEnabled) {
      if (this.params.objectMode === "grounded") {
        this.activeConductorPotential = 0;
      } else {
        this.activeConductorPotential = this.estimateFloatingPotential();
      }
    }

    this.lastResidual = solvePotentialLinearBoltzmann2D({
      ionDensity: this.ionDensity,
      electronTemp: this.params.electronTemp,
      domainLength: this.domainLength,
      domainHeight: this.domainHeight,
      nx: this.nx,
      ny: this.ny,
      phi: this.potential,
      maxIterations: SIM_DEFAULTS.maxFieldSolverIterations,
      tolerance: SIM_DEFAULTS.fieldSolverTolerance,
      conductorMask: this.params.objectEnabled ? this.conductorMask : null,
      conductorPotential: this.activeConductorPotential,
      fixedBoundary: this.params.boundaryEnabled
        ? {
            enabled: true,
            left: this.params.boundaryLeftPotential,
            right: this.params.boundaryRightPotential,
            bottom: this.params.boundaryBottomPotential,
            top: this.params.boundaryTopPotential,
          }
        : null,
    });

    electricFieldFromPotential2D(
      this.potential,
      this.domainLength,
      this.domainHeight,
      this.nx,
      this.ny,
      this.exField,
      this.eyField,
      this.params.boundaryEnabled
        ? {
            enabled: true,
            left: this.params.boundaryLeftPotential,
            right: this.params.boundaryRightPotential,
            bottom: this.params.boundaryBottomPotential,
            top: this.params.boundaryTopPotential,
          }
        : null,
    );

    if (this.params.objectEnabled && this.params.objectMode === "grounded") {
      const bias = this.params.objectExternalBias;
      for (let i = 0; i < this.exField.length; i += 1) {
        this.exField[i] += bias;
      }
    }

    interpolateFieldToParticles2D(
      this.particles.x,
      this.particles.y,
      this.exField,
      this.eyField,
      this.domainLength,
      this.domainHeight,
      this.nx,
      this.ny,
      this.exOnParticles,
      this.eyOnParticles,
    );
    pushIons(
      this.particles,
      this.exOnParticles,
      this.eyOnParticles,
      dt,
      this.chargeToMass,
      this.bx,
      this.by,
      this.domainLength,
      this.domainHeight,
    );

    this.collectAndRespawnCapturedParticles();
    this.recordTrackedParticleHistory();
    this.time += dt;
  }

  recordTrackedParticleHistory() {
    if (this.trackedParticleIndex < 0 || this.trackedParticleIndex >= this.particles.x.length) {
      return;
    }
    const x = this.particles.x[this.trackedParticleIndex];
    const y = this.particles.y[this.trackedParticleIndex];
    this.particleHistory.push({ x, y, time: this.time });
    if (this.particleHistory.length > this.maxHistoryLength) {
      this.particleHistory.shift();
    }
  }

  updateTrackedParticleIndex(index) {
    const clamped = Math.max(0, Math.min(index, this.params.particleCount - 1));
    if (this.trackedParticleIndex !== clamped) {
      this.trackedParticleIndex = clamped;
      this.particleHistory = [];
    }
  }

  collectAndRespawnCapturedParticles() {
    this.collectedThisFrame = 0;
    if (!this.params.objectEnabled || this.conductorCellCount === 0) {
      return;
    }

    const { x, y, vx, vy, vz } = this.particles;
    const dx = this.domainLength / this.nx;
    const dy = this.domainHeight / this.ny;
    const invDx = 1 / dx;
    const invDy = 1 / dy;

    for (let p = 0; p < x.length; p += 1) {
      const i = Math.min(this.nx - 1, Math.max(0, Math.floor(x[p] * invDx)));
      const j = Math.min(this.ny - 1, Math.max(0, Math.floor(y[p] * invDy)));
      const idx = j * this.nx + i;

      if (this.conductorMask[idx] === 1) {
        let tries = 0;
        while (tries < 32) {
          const rx = this.rng() * this.domainLength;
          const ry = this.rng() * this.domainHeight;
          const ri = Math.min(this.nx - 1, Math.max(0, Math.floor(rx * invDx)));
          const rj = Math.min(this.ny - 1, Math.max(0, Math.floor(ry * invDy)));
          const ridx = rj * this.nx + ri;
          if (this.conductorMask[ridx] === 0) {
            x[p] = rx;
            y[p] = ry;
            break;
          }
          tries += 1;
        }

        // If random placement repeatedly lands inside object, use center of a free cell.
        if (tries >= 32) {
          for (let jj = 0; jj < this.ny; jj += 1) {
            let placed = false;
            for (let ii = 0; ii < this.nx; ii += 1) {
              const freeIdx = jj * this.nx + ii;
              if (this.conductorMask[freeIdx] === 0) {
                x[p] = (ii + 0.5) * dx;
                y[p] = (jj + 0.5) * dy;
                placed = true;
                break;
              }
            }
            if (placed) {
              break;
            }
          }
        }

        vx[p] = SIM_DEFAULTS.ionThermalSpeed * gaussian(this.rng);
        vy[p] = SIM_DEFAULTS.ionThermalSpeed * gaussian(this.rng);
        vz[p] = 0;

        this.collectedThisFrame += 1;
        this.collectedCount += 1;
      }
    }
  }

  estimateFloatingPotential() {
    let sum = 0;
    let count = 0;

    for (let j = 0; j < this.ny; j += 1) {
      const jm = (j - 1 + this.ny) % this.ny;
      const jp = (j + 1) % this.ny;
      for (let i = 0; i < this.nx; i += 1) {
        const idx = j * this.nx + i;
        if (this.conductorMask[idx] !== 1) {
          continue;
        }
        const im = (i - 1 + this.nx) % this.nx;
        const ip = (i + 1) % this.nx;
        const neighbors = [
          jm * this.nx + i,
          jp * this.nx + i,
          j * this.nx + im,
          j * this.nx + ip,
        ];

        for (let n = 0; n < neighbors.length; n += 1) {
          const nb = neighbors[n];
          if (this.conductorMask[nb] === 0) {
            sum += this.potential[nb];
            count += 1;
          }
        }
      }
    }

    if (count === 0) {
      return this.activeConductorPotential;
    }
    return sum / count;
  }

  advanceOneFrame() {
    for (let s = 0; s < this.params.stepsPerFrame; s += 1) {
      this.step();
    }
  }

  getDiagnostics(fps) {
    let kinetic = 0;
    for (let i = 0; i < this.particles.vx.length; i += 1) {
      const vx = this.particles.vx[i];
      const vy = this.particles.vy[i];
      const vz = this.particles.vz[i];
      kinetic += 0.5 * (vx * vx + vy * vy + vz * vz);
    }
    kinetic /= this.particles.vx.length;

    let fieldEnergy = 0;
    for (let i = 0; i < this.exField.length; i += 1) {
      fieldEnergy += 0.5 * (this.exField[i] * this.exField[i] + this.eyField[i] * this.eyField[i]);
    }
    fieldEnergy /= this.exField.length;

    const debyeEstimate = Math.sqrt(this.params.electronTemp);
    const dx = this.domainLength / this.nx;
    const debyeResolution = debyeEstimate / dx;

    return {
      time: this.time,
      kinetic,
      fieldEnergy,
      totalEnergy: kinetic + fieldEnergy,
      residual: this.lastResidual,
      fps,
      debyeResolution,
      stepsPerFrame: this.params.stepsPerFrame,
      gridShape: `${this.nx}x${this.ny}`,
      objectEnabled: this.params.objectEnabled,
      objectMode: this.params.objectMode,
      objectRadiusCells: this.params.objectRadiusCells,
      objectPotential: this.activeConductorPotential,
      objectExternalBias: this.params.objectExternalBias,
      objectCellCount: this.conductorCellCount,
      magneticDirectionDeg: this.params.magneticDirectionDeg,
      magneticRhoLOverDebye: this.params.magneticRhoLOverDebye,
      magneticMagnitude: this.bMagnitude,
      boundaryEnabled: this.params.boundaryEnabled,
      boundaryLeftPotential: this.params.boundaryLeftPotential,
      boundaryRightPotential: this.params.boundaryRightPotential,
      boundaryBottomPotential: this.params.boundaryBottomPotential,
      boundaryTopPotential: this.params.boundaryTopPotential,
      collectedThisFrame: this.collectedThisFrame,
      collectedTotal: this.collectedCount,
      trackedParticleIndex: this.trackedParticleIndex,
      trackedParticleHistoryLength: this.particleHistory.length,
    };
  }
}
