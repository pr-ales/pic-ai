export class PlasmaRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const { clientWidth, clientHeight } = this.canvas;
    this.canvas.width = Math.floor(clientWidth * dpr);
    this.canvas.height = Math.floor(clientHeight * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.width = clientWidth;
    this.height = clientHeight;
  }

  draw({ mode, density, potential, conductorMask, nx, ny, time, particleHistory, particles, trackedParticleIndex, domainLength, domainHeight }) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const padding = { top: 24, right: 20, bottom: 36, left: 50 };
    const plotW = w - padding.left - padding.right;
    const plotH = h - padding.top - padding.bottom;

    ctx.clearRect(0, 0, w, h);
    this.drawGrid(ctx, padding, plotW, plotH);

    const data = mode === "density" ? density : potential;
    const title = mode === "density" ? "Ion density n_i(x, y)" : "Potential phi(x, y)";
    const stats = minMax(data);
    let min = stats.min;
    let max = stats.max;
    if (Math.abs(max - min) < 1e-9) {
      min -= 1;
      max += 1;
    }

    const cellW = plotW / nx;
    const cellH = plotH / ny;
    for (let j = 0; j < ny; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        const v = data[index(i, j, nx)];
        const t = (v - min) / (max - min);
        ctx.fillStyle = colorMap(t);
        ctx.fillRect(padding.left + i * cellW, padding.top + j * cellH, cellW + 0.2, cellH + 0.2);
      }
    }

    if (conductorMask) {
      ctx.fillStyle = "rgba(12, 24, 32, 0.65)";
      for (let j = 0; j < ny; j += 1) {
        for (let i = 0; i < nx; i += 1) {
          if (conductorMask[index(i, j, nx)] === 1) {
            ctx.fillRect(padding.left + i * cellW, padding.top + j * cellH, cellW + 0.2, cellH + 0.2);
          }
        }
      }
    }

    // Draw particle history trail
    if (particleHistory && particleHistory.length > 0 && domainLength && domainHeight) {
      this.drawParticleTrail(ctx, particleHistory, padding, plotW, plotH, domainLength, domainHeight);
    }

    // Draw current tracked particle position
    if (particles && trackedParticleIndex >= 0 && trackedParticleIndex < particles.x.length && domainLength && domainHeight) {
      const px = particles.x[trackedParticleIndex];
      const py = particles.y[trackedParticleIndex];
      const screenX = padding.left + (px / domainLength) * plotW;
      const screenY = padding.top + (py / domainHeight) * plotH;
      ctx.fillStyle = "#ff6b6b";
      ctx.beginPath();
      ctx.arc(screenX, screenY, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = "#1e2c2a";
    ctx.font = "600 14px Space Grotesk";
    ctx.fillText(title, padding.left, 16);

    ctx.font = "12px IBM Plex Mono";
    ctx.fillStyle = "#4f6360";
    ctx.fillText(`t = ${time.toFixed(3)}`, w - 120, 16);
    ctx.fillText(`${nx}x${ny}`, w - 190, h - 10);
    ctx.fillText(`min=${min.toFixed(3)}  max=${max.toFixed(3)}`, padding.left, h - 10);
  }

  drawGrid(ctx, padding, chartW, chartH) {
    ctx.strokeStyle = "rgba(0,0,0,0.08)";
    ctx.lineWidth = 1;

    for (let i = 0; i <= 8; i += 1) {
      const x = padding.left + (i / 8) * chartW;
      ctx.beginPath();
      ctx.moveTo(x, padding.top);
      ctx.lineTo(x, padding.top + chartH);
      ctx.stroke();
    }

    for (let j = 0; j <= 6; j += 1) {
      const y = padding.top + (j / 6) * chartH;
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(padding.left + chartW, y);
      ctx.stroke();
    }
  }

  drawParticleTrail(ctx, history, padding, width, height, domainLength, domainHeight) {
    if (history.length < 2) return;
    
    ctx.strokeStyle = "rgba(255, 107, 107, 0.5)";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    
    for (let i = 0; i < history.length; i += 1) {
      const px = padding.left + (history[i].x / domainLength) * width;
      const py = padding.top + (history[i].y / domainHeight) * height;
      
      if (i === 0) {
        ctx.moveTo(px, py);
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.stroke();
  }
}

function colorMap(t) {
  const clamped = Math.min(1, Math.max(0, t));
  const r = Math.round(25 + 220 * clamped);
  const g = Math.round(52 + 120 * (1 - Math.abs(clamped - 0.5) * 1.7));
  const b = Math.round(240 - 180 * clamped);
  return `rgb(${r}, ${g}, ${b})`;
}

function index(i, j, nx) {
  return j * nx + i;
}

function minMax(array) {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < array.length; i += 1) {
    const v = array[i];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max };
}
