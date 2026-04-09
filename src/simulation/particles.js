import { gaussian } from "./random.js";

export function initializeParticles({ particleCount, domainLength, domainHeight, thermalSpeed, perturbation, rng }) {
  const x = new Float64Array(particleCount);
  const y = new Float64Array(particleCount);
  const vx = new Float64Array(particleCount);
  const vy = new Float64Array(particleCount);
  const vz = new Float64Array(particleCount);

  for (let i = 0; i < particleCount; i += 1) {
    const u = (i + rng()) / particleCount;
    const v = rng();
    const displacement = perturbation * 0.5 * Math.sin(2 * Math.PI * u) * Math.sin(2 * Math.PI * v);
    x[i] = wrap(u * domainLength + displacement, domainLength);
    y[i] = wrap(v * domainHeight - displacement, domainHeight);
    vx[i] = thermalSpeed * gaussian(rng);
    vy[i] = thermalSpeed * gaussian(rng);
    vz[i] = 0;
  }

  return { x, y, vx, vy, vz };
}

export function pushIons(state, exAtParticle, eyAtParticle, dt, chargeToMass, bx, by, domainLength, domainHeight) {
  const { x, y, vx, vy, vz } = state;
  const halfQdt = 0.5 * chargeToMass * dt;
  const tx = halfQdt * bx;
  const ty = halfQdt * by;
  const t2 = tx * tx + ty * ty;
  const sx = (2 * tx) / (1 + t2);
  const sy = (2 * ty) / (1 + t2);

  for (let p = 0; p < x.length; p += 1) {
    const vmx = vx[p] + halfQdt * exAtParticle[p];
    const vmy = vy[p] + halfQdt * eyAtParticle[p];
    const vmz = vz[p];

    const vpx = vmx - vmz * ty;
    const vpy = vmy + vmz * tx;
    const vpz = vmz + vmx * ty - vmy * tx;

    const vplusX = vmx - vpz * sy;
    const vplusY = vmy + vpz * sx;
    const vplusZ = vmz + vpx * sy - vpy * sx;

    vx[p] = vplusX + halfQdt * exAtParticle[p];
    vy[p] = vplusY + halfQdt * eyAtParticle[p];
    vz[p] = vplusZ;

    x[p] = wrap(x[p] + vx[p] * dt, domainLength);
    y[p] = wrap(y[p] + vy[p] * dt, domainHeight);
  }
}

function wrap(value, domainLength) {
  let x = value;
  while (x >= domainLength) {
    x -= domainLength;
  }
  while (x < 0) {
    x += domainLength;
  }
  return x;
}
