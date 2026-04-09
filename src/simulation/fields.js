export function solvePotentialLinearBoltzmann2D({
  ionDensity,
  electronTemp,
  domainLength,
  domainHeight,
  nx,
  ny,
  phi,
  maxIterations,
  tolerance,
  conductorMask,
  conductorPotential,
  fixedBoundary,
}) {
  const dx = domainLength / nx;
  const dy = domainHeight / ny;
  const dx2 = dx * dx;
  const dy2 = dy * dy;
  const alpha = 1 / electronTemp;
  const denominator = 2 * (1 / dx2 + 1 / dy2) + alpha;

  let maxDelta = 0;
  for (let iter = 0; iter < maxIterations; iter += 1) {
    maxDelta = 0;

    for (let j = 0; j < ny; j += 1) {
      const jm = (j - 1 + ny) % ny;
      const jp = (j + 1) % ny;

      for (let i = 0; i < nx; i += 1) {
        const im = (i - 1 + nx) % nx;
        const ip = (i + 1) % nx;

        const idx = index(i, j, nx);
        if (fixedBoundary?.enabled && isBoundaryCell(i, j, nx, ny)) {
          phi[idx] = boundaryValue(i, j, nx, ny, fixedBoundary);
          continue;
        }

        if (conductorMask && conductorMask[idx] === 1) {
          phi[idx] = conductorPotential;
          continue;
        }

        const left = phi[index(im, j, nx)];
        const right = phi[index(ip, j, nx)];
        const down = phi[index(i, jm, nx)];
        const up = phi[index(i, jp, nx)];
        const source = ionDensity[idx] - 1;

        const updated = ((left + right) / dx2 + (down + up) / dy2 + source) / denominator;
        const delta = Math.abs(updated - phi[idx]);
        if (delta > maxDelta) {
          maxDelta = delta;
        }
        phi[idx] = updated;
      }
    }

    if (!fixedBoundary?.enabled) {
      const mean = average(phi);
      for (let k = 0; k < phi.length; k += 1) {
        if (!(conductorMask && conductorMask[k] === 1)) {
          phi[k] -= mean;
        }
      }
    }

    if (fixedBoundary?.enabled) {
      for (let j = 0; j < ny; j += 1) {
        for (let i = 0; i < nx; i += 1) {
          if (isBoundaryCell(i, j, nx, ny)) {
            phi[index(i, j, nx)] = boundaryValue(i, j, nx, ny, fixedBoundary);
          }
        }
      }
    }

    if (conductorMask) {
      for (let k = 0; k < phi.length; k += 1) {
        if (conductorMask[k] === 1) {
          phi[k] = conductorPotential;
        }
      }
    }

    if (maxDelta < tolerance) {
      break;
    }
  }

  return maxDelta;
}

export function electricFieldFromPotential2D(phi, domainLength, domainHeight, nx, ny, ex, ey, fixedBoundary) {
  const dx = domainLength / nx;
  const dy = domainHeight / ny;
  const inv2dx = 1 / (2 * dx);
  const inv2dy = 1 / (2 * dy);

  for (let j = 0; j < ny; j += 1) {
    const jmPeriodic = (j - 1 + ny) % ny;
    const jpPeriodic = (j + 1) % ny;
    const jmClamp = j > 0 ? j - 1 : j;
    const jpClamp = j < ny - 1 ? j + 1 : j;

    for (let i = 0; i < nx; i += 1) {
      const imPeriodic = (i - 1 + nx) % nx;
      const ipPeriodic = (i + 1) % nx;
      const imClamp = i > 0 ? i - 1 : i;
      const ipClamp = i < nx - 1 ? i + 1 : i;
      const idx = index(i, j, nx);

      if (!fixedBoundary?.enabled) {
        ex[idx] = -(phi[index(ipPeriodic, j, nx)] - phi[index(imPeriodic, j, nx)]) * inv2dx;
        ey[idx] = -(phi[index(i, jpPeriodic, nx)] - phi[index(i, jmPeriodic, nx)]) * inv2dy;
        continue;
      }

      if (i === 0) {
        ex[idx] = -(phi[index(ipClamp, j, nx)] - phi[idx]) / dx;
      } else if (i === nx - 1) {
        ex[idx] = -(phi[idx] - phi[index(imClamp, j, nx)]) / dx;
      } else {
        ex[idx] = -(phi[index(ipClamp, j, nx)] - phi[index(imClamp, j, nx)]) * inv2dx;
      }

      if (j === 0) {
        ey[idx] = -(phi[index(i, jpClamp, nx)] - phi[idx]) / dy;
      } else if (j === ny - 1) {
        ey[idx] = -(phi[idx] - phi[index(i, jmClamp, nx)]) / dy;
      } else {
        ey[idx] = -(phi[index(i, jpClamp, nx)] - phi[index(i, jmClamp, nx)]) * inv2dy;
      }
    }
  }
}

function isBoundaryCell(i, j, nx, ny) {
  return i === 0 || j === 0 || i === nx - 1 || j === ny - 1;
}

function boundaryValue(i, j, nx, ny, fixedBoundary) {
  let sum = 0;
  let count = 0;
  if (i === 0) {
    sum += fixedBoundary.left;
    count += 1;
  }
  if (i === nx - 1) {
    sum += fixedBoundary.right;
    count += 1;
  }
  if (j === 0) {
    sum += fixedBoundary.bottom;
    count += 1;
  }
  if (j === ny - 1) {
    sum += fixedBoundary.top;
    count += 1;
  }
  if (count === 0) {
    return 0;
  }
  return sum / count;
}

function average(array) {
  let sum = 0;
  for (let i = 0; i < array.length; i += 1) {
    sum += array[i];
  }
  return sum / array.length;
}

function index(i, j, nx) {
  return j * nx + i;
}
