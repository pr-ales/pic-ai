# PIC Plasma Lab

Interactive 2D electrostatic PIC demonstration in plain JavaScript.

## Model

- Kinetic ions (particles)
- Boltzmann electrons (linearized closure in field solve)
- Periodic domain
- CIC deposition and interpolation
- Potential and electric field solved on a 2D grid
- Optional conducting circular object with fixed potential
- Uniform magnetic field in-plane with user-controlled direction and strength

## Run

Use any static server from the project root. Example:

```bash
python3 -m http.server 8000
```

Open http://localhost:8000 in your browser.

## Controls

- Ion particles
- Grid cells per axis
- Electron temperature
- Time step
- Steps per frame
- Initial density perturbation
- B direction (deg, in x-y plane)
- rhoL / lambdaD (controls B magnitude)
- Fixed boundary potentials toggle
- Boundary left/right/bottom/top potentials
- Conducting object toggle
- Conducting mode: grounded + external bias, or floating
- Object radius (cells)
- Object potential
- External bias field Ex (grounded mode)
- Play/Pause and Reset
- View mode: density or potential

## Notes

### Normalization

The simulation uses a self-consistent PIC normalization scheme:

**Space**: Each grid cell has size dx = λ_D (one Debye length)
- Domain length = cellCount × √(Te)
- This ensures proper Debye-length resolution regardless of electron temperature

**Time**: Advances in dimensionless time units
- Typical characteristics: τ ~ λ_D / v_th (distance/velocity scale)
- dt ∈ [0.0005, 0.05] controls CFL stability

**Temperature & Velocity**:
- Electron temperature Te ∈ [0.2, 4.0] sets the Boltzmann electron response
- Ion thermal speed v_th,i = √(T_i) where T_i = 1.0 (fixed, normalized units)
- Ion velocity distribution is initialized as Maxwellian with this speed

**Potential & Field**:
- Potentials φ are in units of Te (electron thermal energy per unit charge)
- Fields E = -∇φ are generated from Boltzmann-electron equilibrium: n_e = exp(φ/Te)
- Background ion density normalized to n_i = 1.0

**Magnetic Field**:
- Specified by cyclotron frequency ratio ω_c / ω_p, internally represented as rhoL / lambdaD
- B = v_th,i / (rhoL/lambdaD × λ_D), giving proper Larmor radius scaling

**Debye Resolution**: Diagnostic shows λ_D / dx ≈ 1.0 (by design)

### Behavior Notes

- Larger particle counts improve smoothness of density but cost performance.
- Changing dt and steps per frame applies immediately.
- Grid uses NxN cells, where N is "grid cells per axis".
- The conducting object starts enabled with 6 cells diameter (radius 3 cells).
- Grounded mode pins object potential to 0 and applies the user Ex bias as uniform background field.
- Floating mode estimates object potential from nearby plasma potential each step.
- Magnetic strength is set by rhoL/lambdaD using rhoL = vth/omega_c and lambdaD = sqrt(Te).
- When boundary fixing is enabled, each side potential is enforced independently.
- Particles that enter the conducting object are collected and respawned at random non-object locations.
- Other sliders apply after Reset.
