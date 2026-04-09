export function depositIonsCIC2D(particleX, particleY, domainLength, domainHeight, nx, ny, outDensity) {
  outDensity.fill(0);
  const dx = domainLength / nx;
  const dy = domainHeight / ny;
  const invDx = 1 / dx;
  const invDy = 1 / dy;
  const weightPerParticle = (nx * ny) / particleX.length;

  for (let p = 0; p < particleX.length; p += 1) {
    let sx = particleX[p] * invDx;
    let sy = particleY[p] * invDy;

    sx = sx % nx;
    sy = sy % ny;
    if (sx < 0) sx += nx;
    if (sy < 0) sy += ny;

    const i0 = Math.floor(sx);
    const j0 = Math.floor(sy);
    const fx = sx - i0;
    const fy = sy - j0;

    const i1 = (i0 + 1) % nx;
    const j1 = (j0 + 1) % ny;

    outDensity[index(i0, j0, nx)] += (1 - fx) * (1 - fy) * weightPerParticle;
    outDensity[index(i1, j0, nx)] += fx * (1 - fy) * weightPerParticle;
    outDensity[index(i0, j1, nx)] += (1 - fx) * fy * weightPerParticle;
    outDensity[index(i1, j1, nx)] += fx * fy * weightPerParticle;
  }
}

export function interpolateFieldToParticles2D(
  particleX,
  particleY,
  exGrid,
  eyGrid,
  domainLength,
  domainHeight,
  nx,
  ny,
  outEx,
  outEy,
) {
  const dx = domainLength / nx;
  const dy = domainHeight / ny;
  const invDx = 1 / dx;
  const invDy = 1 / dy;

  for (let p = 0; p < particleX.length; p += 1) {
    let sx = particleX[p] * invDx;
    let sy = particleY[p] * invDy;

    sx = sx % nx;
    sy = sy % ny;
    if (sx < 0) sx += nx;
    if (sy < 0) sy += ny;

    const i0 = Math.floor(sx);
    const j0 = Math.floor(sy);
    const fx = sx - i0;
    const fy = sy - j0;

    const i1 = (i0 + 1) % nx;
    const j1 = (j0 + 1) % ny;

    const w00 = (1 - fx) * (1 - fy);
    const w10 = fx * (1 - fy);
    const w01 = (1 - fx) * fy;
    const w11 = fx * fy;

    outEx[p] =
      w00 * exGrid[index(i0, j0, nx)] +
      w10 * exGrid[index(i1, j0, nx)] +
      w01 * exGrid[index(i0, j1, nx)] +
      w11 * exGrid[index(i1, j1, nx)];

    outEy[p] =
      w00 * eyGrid[index(i0, j0, nx)] +
      w10 * eyGrid[index(i1, j0, nx)] +
      w01 * eyGrid[index(i0, j1, nx)] +
      w11 * eyGrid[index(i1, j1, nx)];
  }
}

function index(i, j, nx) {
  return j * nx + i;
}
