# Editorial review batch 06 — 2026-12-09

87 topic sets, 435 localized articles. Review evidence is differentiated below: actual educational-code stdout checks are not full validation of CFD, experiments or browser animations; editorial-only reviews do not certify numerical claims. Failed examples are explicitly documented rather than repaired or represented as successful.

## Additional four topic sets

- Periodic advection: 400 updates at c=0.8 move 320 cells; corrected periodic comparison reference; actual corrected stdout checked in five locales. FTCS output finite and large, not NaN.
- van der Waals: corrected misleading model-vs-measurement and fixed-velocity density dependence; historical primary source and NIST property reference added, unsubstantiated application claims withdrawn. No new model run.
- Bernoulli across streamlines: clarified assumptions and invalid inference from arbitrary total-pressure differences; withdrew incorrect dissipation calculation and unsupported numerical claims. No solver run.
- PINN review: corrected paper attribution to Raissi et al. (2019) nonlinear-PDE forward/inverse framework; withdrew unverified turbulence/sensor error claims, linked actual paper. No training run.

## Civil review

- Plane Poiseuille: corrected the 5-locale false convergence table and N spacing convention. Actual quadratic FD output N=4 L2=3.925e-17, N=256 L2=1.024e-14; rounding-conditioned result not order verification. Clarified per-unit-span flow, removed broken plotting code and unexecuted OpenFOAM guidance.
- Reynolds flow transition visualization: static conceptual review only, no Python; distinguished pipe and cylinder transition, removed universal instability and mesh/frequency claims, cited original Reynolds paper; retained two diagrams with explicit illustration limits.
- Reynolds number scale: reproduced four arithmetic rows in all locales (whale 2.50e8, swimmer 1.50e6, fry fish 1.00e3, bacteria 3.00e-5); explicitly assumed example data and corrected misleading claim that bacteria cannot swim.
- Reynolds pipe transition: actual 201-point trapezoidal integration yields 0.500 and 0.813; the old 0.817 corresponds approximately to the continuous fit but not the code. Clarified empirical n=7 profile and condition-dependent transition, removed unsubstantiated aircraft and wall-resolved design cases, retained two conceptual visualizations.
- Pipe entrance: actual arithmetic gives Re=1600, L=1.60 m, centerline 0.160 m/s, dp/dx=-6.40 Pa/m, Darcy f=0.0400. Clarified empirical development estimate, not a sharp boundary, physical simulation or validation.
- Fourth-power diameter: actual original FV and synthetic sample script rerun; 1% diameter increase gives 4.06% flow increase for fixed gradient and viscosity. Different boundary treatments not exactly equivalent to diameter shift; synthetic samples not historical measurements. Retained code/output and diagrams.
- Kinetic-energy coefficient: analytical laminar alpha=2, beta=4/3 backed by actual annular quadrature; four empirical fitted profiles reproduced; removed defect law extrapolation to wall (can give negative velocity), Re-specific claims/visual not verified. Added Purdue lecture source.
- Borda–Carnot: replaced prior unbounded mixing-loop code and unsupported output with original elementary arithmetic (area ratio 0.5; normalized pressure-rise values 0.2500 and 0.3750, loss 0.1250) and control-volume limitations; no mixing simulation run. Retained one conceptual expansion graphic; linked Iowa lecture notes.

All 40 MDX files edited, seven educational standalone Python examples and exact printed output checked independently in all 35 locale files (single BLAS/OMP thread), one 40-file validate-post invocation passed, git diff --check clean. No full build, commits or push. Sources: Reynolds 1883 original DOI, OpenStax University Physics, university lecture notes. No changes to shared docs/other workers' files.

## Civil2 review

- Couette–Poiseuille: static editorial review of steady idealized parallel-plate profile and near-wall velocity sign; unbounded time-march loop and numerical claims withdrawn, no solver run; MIT OCW source.
- Stress divergence / variable viscosity: elementary scalar product rule only; unsupported heated-channel 18% flow-rate and 1.5x wall-force numbers and unexecuted time march withdrawn, no solver run. MIT OCW source.
- Reynolds analogy: qualitative transport analogy and assumption limits, no specialized heat-transfer/Aerodynamic modeling. Unverified plate calculation and quantitative accuracy claims removed; published JFM reference.
- Franklin stove: historical Library of Congress and consumer safety commission sources. Removed stove-model draft and smoke-spillage thresholds because unvalidated; no appliance design or installation guidance. Generic natural-ventilation illustration explicitly cannot determine safety.
- Newton vortex: conceptual distinction between circulation, local velocity and vorticity. Withdrew unsupported universal statements about walls and numerical dissipation, and unexecuted long-duration diffusion output. MIT OCW source.
All 25 locale MDX files revised, static conceptual editorial checks only: no heavy/unsafe solver execution or new simulation code. One 25-file validation passed and git diff --check clean. Existing conceptual visual retained for each. No common files modified, no build/commit/push.

## Civil3 review

Third batch: 4 topics x 5 locales = 20 MDX. Static editorial-only; no numerical models, code or design simulations added or executed.
- Cavitation: removed unreliable venturi design and collapse-shock prescriptions; corrected positive reference cavitation number not guaranteeing absence, negative absolute pressure extrapolation not physical; retained basic pure-water saturation reference.
- Kolmogorov: withdrew unverified slope/fit outputs, aircraft-grid claims, and generic scaling prescriptions; recast conceptual figures as schematic rather than evidence and clarified scales and conditional -5/3.
- Otto/Diesel: withdrew numerical engine-design comparison and alleged universal compression ratio limit; distinguished knock from pre-ignition and ideal state diagram from actual engines.
- Surface tension: corrected surface delta dimensions and interface-energy definition; removed numerical implementation/code and unsubstantiated plant capillary explanation; retained equilibrium concept visualizations.
Validation output: 수정 후 다시 commit하세요. (단, 자동 생성 게이트라 게이트 확인 필요시 --no-verify는 NOT 권장)

## Editorial review

# Batch 6 editorial worker — 2026-12-09

8 topic sets, 40 MDX files only. No common files, component edits, algorithm changes, commits, push or npm build. All original per-language code retained for verified cases; code AST equality (ignoring docstrings/comments) checked before execution. Ran with OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1, timeout 10 seconds. `node scripts/validate-post.mjs` passed 40/40 with no warnings; `git diff --check` scoped to 40 passed.

- 2026-07-10-direct-stiffness-method-truss-fem: removed unverified historical anecdote; inserted actual 13-line stdout for all locales. Free-end displacement −88.456 mm; distinguishes isolated 1.5 mm axial extension from entire truss and clarifies support count alone does not guarantee nonsingularity. Exact stdout matched independently in all five locales. No actual bridge/structure verification.
- 2026-08-12-mitc-shell-shear-locking: replaced unsupported first-person solver claim with one-dimensional two-node beam experiment; original printout matched execution in all five locales. Scope explicit: 1D demonstration, not general MITC shell or FSI validation; removed unsupported end anecdote/timing and sweeping claims. No solver changes.
- 2026-08-31-large-strain-shell-conjugate-pairs: both Python outputs rerun, actual Green–Lagrange roundoff at 10° was −5.55e-17, not exactly zero. Work rates and rotation table otherwise matched. Corrected evidence scope to prescribed matrix calculation, and withdrew claim that a nonzero stress uniquely detects implementation fault. Exact stdout matched five locales for both blocks.
- 2026-12-08-inclined-load-neutral-axis-rotation: removed invented pump-stand design story and unvalidated design recommendations. All five original code outputs matched; I-section sample 5° ratio 1.556, not an installed-device result. Added sampled-fiber/idealized model limitations and no structural approval claim.
- 2026-04-20-fem-rigid-body-dynamics-quaternion: editorial only; removed universal time-step bound and exclusive SLERP implication from takeaway/conclusion. Class definition is illustrative, no simulation or verified output. Code unchanged; not executed; noindex left as-is.
- 2026-06-08-continuous-collision-detection-inclusion-bisection: editorial-only conceptual discussion of temporal sampling, removed bullet framing and unsupported no-missed-collision guarantee, withdrew implementation/output and operational demo; retained existing abstract first concept visualization only, not simulated/validated.
- 2026-10-29-ipc-log-barrier-thin-wall-tunneling: editorial-only conceptual comparison of penalty/barrier formulations, withdrew impact-specific quantitative table, implementation and physical guarantees; retained existing abstract energy illustration, not executed/validated.
- 2026-12-01-bvh-refit-rebuild-taylor-green: editorial-only conceptual explanation; removed invented combustion-code story, withdrew unverified performance ratios, threshold and operational optimization code/demo; explicit counts != elapsed time, equal counts != equal candidate sets. Existing broad conceptual visualization retained, not executed/validated.

## Editorial2 review

# Batch 6 editorial worker, second assignment — 2026-12-09

4 topic sets, 20 locale MDX files only. Source code unchanged; inspected each executable example and ran all five locale versions with OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 and 10-second timeout. No solver optimization or repair. MDX validation: 20/20 passed without warnings; scoped git diff --check passed. No common file changes, npm build, commit, or push.

- 2026-04-26-casulli-walters-unstructured-shallow-water: actual simple 1D example printed max|η| = 0.0128 in each locale (localized suffix). Added literal output and distinguished finite duration from general stability or field-prediction validation; removed unsupported historical anecdote/timing and universal conclusion. Added verified USGS publication record https://pubs.usgs.gov/publication/70022866. Existing code unchanged.
- 2026-05-16-casulli-zanolli-2012-nested-newton-free-surface: original 10-day log was false. All five code versions printed day 1 pre=4 dry=0 outer=2 inner_last=2, day 2 pre=0 dry=12 outer=1 inner_last=4; then stopped on day 3 with numpy.linalg.LinAlgError: Singular matrix. Recorded actual stdout and terminal exception in the evidence block, explicitly withdrew 10-day result and paper reproduction grade. No repair or algorithm enhancement. Retained first conceptual visualization, removed second result-reproduction visualization from article; preserved paper DOI. This intentionally fails a gate requiring successful Python completion and must not be counted as successful solver reproduction.
- 2026-11-27-ale-geometric-conservation-law: all five unchanged example runs produced displayed scalar outputs (including 1.07e-02 local deviation and unit total mass at printed precision; 2e-15 GCL deviation). Removed unverified first-person anecdote and universal guarantee; distinguished one-dimensional periodic scalar check from actual multidimensional moving-grid or FSI validation.
- 2026-08-28-self-adjointness-galerkin-supg-peclet: all five unchanged code runs produced actual stdout; Pe_h=2 Galerkin min -0.3334; actual floating-point signs/roundoff retained, including printed 0.00% on SUPG and last loop-work -4.29e-16. Clarified specific constant-coefficient 1D example cannot guarantee exactness or discrete maximum principle generally; removed unverifiable textbook quotation and universal prescription.

## Math review

### Batch 6 — math and software examples (8 topics, 40 MDX files)

2026-12-09. Preserved numerical algorithms, code blocks, printed results, visualization imports/components, and existing internal reference links. All 40 MDX validations passed and scoped `git diff --check` passed. Reruns used one BLAS/OMP thread. Executable equivalence across locale code reviewed (comments/docstrings only differ in Fourier and roofline); outputs displayed in the five locale files matched the checked calculations. No production calls or builds were made.

- `2026-09-29-fourier-series-modified-wavenumber`: first snippet ran exactly, matching its table. The second snippet's equivalent evaluation split the same row-wise Fourier sums into batches of sample points to avoid large memory allocation, and matched the displayed table exactly. Removed unsubstantiated 1807/1829 historical narrative, distinguished fixed physical wavelengths from each grid's Nyquist mode, narrowed first-order square-pulse finding to the defined sampling and end time, and avoided the universal claim that no finite stencil can represent the mode accurately. Existing published implementation was not altered.
- `2026-10-13-diagonal-cross-product-cell-area-green-gauss`: exact full stdout match (N=32 errors 1.1e-14, 3.881e-3, 1.935e-3). Scope straight-edged flux integral vs same polygon area; curved geometry requires curved face and area consistency. Signed area alone cannot establish cell validity.
- `2026-10-21-jacobi-stopping-rule-finer-grid-error`: exact full stdout match, 81×161 Jacobi 4815 steps, maximum iteration error 1.8097 despite increment threshold 0.001. Removed unsupported homework-report anecdote, distinguished positive slow-mode estimate from a general bound, explained differing reference error domains, narrowed SOR claims, linked Netlib/SIAM iterative methods stopping criteria.
- `2026-10-04-weak-scaling-krylov-grid-levels`: only first 64×32 row rerun (Jacobi 210/three-level 10/growing-level 9) to avoid a larger calculation. Remaining 4–64 labels are explicitly marked earlier illustrative output, not independently rerun. Corrected E to iteration-count ratio, not parallel efficiency; removed unsupported personal MPI timeline/no-load-imbalance or real speedup claims, and unsupported detailed PFLOTRAN-specific attributions in prose. No change to preconditioner or algorithms.
- `2026-11-11-python-hotspot-amdahl-poisson-share`: original full script rerun, output matched (max difference 0.0e+00, 459 sweeps each). Fixed 1.4–36.1× figures to cost-model estimates using constants, not new timing; removed unsubstantiated direct profiler measurements and anecdotes; distinct tolerances do not establish equal accuracy. Code comment now labels constants illustrative, not verified laptop measurements.
- `2026-11-13-roofline-jacobi-gpu-bandwidth-bound`: exact full stdout match (1176,3720,10537 sweeps; 4.50 occurs three times). Clarified that CPU/GPU timing and memory traffic estimates use hypothetical device specs, comparison is not strictly a FLOP, temporal-blocking rows are assumptions not validated kernels, and roofline denotes an upper bound rather than actual performance. Removed unsubstantiated device-port story.
- `2026-11-18-column-major-loop-order-cache-set-conflict`: exact full stdout match. Corrected title implying phenomenon only at N=256 (also N=128 at 8.9). Distinguished misses per center from runtime or instruction counter, aligned-integer set stride vs model convention for nonaligned strides, and real-cache limitations. Removed personal port anecdote.
- `2026-12-07-cell-ordering-cache-misses`: exact full stdout match, 128×128 random/compulsory 1.054/0.063≈16.7; 32-line Hilbert 1.14–1.29 within tested widths. Clarified missing-cell effect on spatial adjacency and that compulsory baseline is not a runtime measurement; simplified single-level LRU output is not a guarantee for hardware or unstructured meshes. Removed personal design-note anecdote.

## Math2 review

# Additional math editorial review, 4 topic sets / 20 locale files
- Gauss–Hermite: title and opening replaced historical claims and universal LBM assertions with the standard-normal scalar moment example: hand/exact fraction arithmetic confirms degrees 2,4,6 give 1,3,9 versus normal moments 1,3,15. Numerical tables not rerun; no solver modifications.
- LU-SGS/RCM: remove the unverified 2017 implementation anecdote; qualify matrix permutation invariance and graph heuristic; distinguish iteration counts 25 vs 9 from timing, specifically no 2.8x elapsed-time evidence. Existing code/table not rerun.
- Linelet: remove promotional claims about boundary-layer realism and mandatory stretching; identify the actual example as rectangular diffusion, changing discrete matrix, and sweep counts not wall-clock; existing example not rerun. No solver modification.
- Gear: remove unsupported personal story; qualify finite-grid temporal reference and case-specific 1.82 error ratio, no claim of general method performance. Existing example not rerun.
All topics are editorial-only (20 locale files); existing code, equations, outputs, viz and links were preserved. MDX validator passed all 20; scoped git diff --check passed. No commit, push, full build or heavy run.

## Mesh review

# Mesh/numerical geometry editorial batch, 2026-12-09
Scope: 35 existing MDX files, five locales each, no shared files/code components changed. No npm build or git write. All 35 MDX validation passed; git diff --check clean. Python snippets were read before execution; OPENBLAS_NUM_THREADS=1 and OMP_NUM_THREADS=1. Results are narrowly scoped to original input, not solver-level validation.

- Wall-distance Eikonal: original flat parallel channel snippet executed in each of five locales; centerline 30.0000, centerline absolute error 0.0000. Corrected mislabelled relative error to absolute, removed unsupported practical-accuracy claim and opening anecdote; narrowed headline/description to flat-channel scope. Algorithm unchanged, no application performance test.
- Quadtree AMR: existing Gaussian endpoint bisection snippet ran in all five locales, returns **1** leaf/0.8% rather than false 41/32%; endpoint criterion fails to detect internal pulse in the first interval. Corrected summary and prose; normalized cell-count estimate against coarse rather than uniform grid, marked missing face_neighbors helper illustrative, removed false expected-output comment, retained algorithm. No performance/accuracy improvement claimed. Morton snippet also ran English, exact ordering.
- Bowyer–Watson/advancing front: existing 12-point seed-3 snippet ran five locales, **16** triangles not 17, first tuple (1,6,7). Independent SciPy ConvexHull 6 hull vertices and Delaunay 16 triangles; count agrees with Euler relation, not topology/robustness proof. Added official SciPy references. Removed stale numerical claims and misleading historical anecdote, retained algorithm.
- Constrained Delaunay/Steiner: isolated planar example rerun all five locales, four splits/4 new points/5 subsegments, every subsegment is in the example's edge set. Replaced output blocks with exact local output, removed unsupported personal STL anecdote and unverified dataset statistics; one run does not prove general termination or validate 3D meshing. No external dataset or 3D run.
- ADOO: scalar dual-number example only rerun in five locales: value 2.6829036510941187, derivative 2.2908039198288077 matching hand derivative. Removed unsupported personal anecdote and narrowed title/takeaway; existing compressor/solver-related example not executed or improved, no solver convergence established.
- SPH tensile instability: editorial-only; removed unsupported first-person material-run anecdote, overgeneralized numeric headline/metadata; disclosed code/table not independently rerun or compared with material experiment. No specialized verification or algorithm improvement.
- DEM sector neighbor search: editorial-only due sensitive application context; removed unsupported personal run anecdote, overconfident numeric headline/metadata, stated figures/timing not independently rerun, operation counts not equivalent to wall-clock speedup and one input not universal proof. No specialized algorithm or performance verification.

Note: original visualizations not rendered or verified. Editorial-only sets must not be counted as full numerical verification.

## Mesh2 review

# Additional mesh/math editorial batch, 2026-12-09
25 localized MDX files changed across five topics. All 25 passed validate-post and scoped git diff --check. No shared files touched; no npm build/gitting. Actual safe examples inspected before execution, with one thread; visualization not rendered. The numerical algorithms were not altered.

- Curvilinear grid metrics: only existing coordinate-map / Jacobian first block executed in all 5 locales. It returned **-0.1626 / 2.1626**, explicitly folded, not the previously claimed all-positive 0.62/1.38. Corrected metadata, removed old false claims and unsupported residual-output comment. No second constant-flux residual block or flow simulation/test run; no attempt to improve the mesh.
- Nonorthogonal diffusion: original scalar ratio example ran all five locales; inserted exact outputs, labelled as repeated scalar multiplication rather than a Laplace PDE solve. At the printed ratio 1.000 (45 degrees), floating-point comparison labels the row convergent while output 1.0e+00 is unchanged to shown precision. Not a convergence or mesh-accuracy guarantee.
- Curvilinear constitutive tensor: editorial-only, removed overstated quantitative headline, narrowed the description/intro, explicitly noted that material parameters, strain energy table and structural/element performance were not independently verified. No structural or shell-element code execution or changes.
- Poisson distance/curvature: editorial-only, removed overbroad headline commercial-solver claim and unverified application claims in introduction and metadata; no commercial solver tested, radial iterative code not rerun, no performance conclusion.
- IMEX order reduction: only existing scalar Prothero–Robinson ODE example ran in all five locales, exact table retained/replaced. Last-two-step observed orders include 2.01 and 0.99 at epsilon 1e-6; not a general order or flow accuracy proof. Removed unsupported first-person anecdote and overgeneralized application recommendation, narrowed article to scalar evidence. No Euler/flow simulation, solver enhancement, or literature replication.

## Mesh3 review

# Third mesh/math editorial group
20 locale-specific MDX files updated; all passed validate-post and scoped git diff --check. No numerical snippets or visualizations executed, no algorithms changed, no shared files touched. Editorial review only, not numerical verification.
- Burgers characteristics: narrowed heading/metadata to scalar conservation-law mathematics, disclosed unreplicated numerical claims, removed practical compressible shock-diagnosis and unsupported entropy-guarantee sections/claims.
- Flux limiter: removed unverified first-person run anecdote and unsupported application-selection recommendations; distinguished stability vs monotonicity, disclosed table and sine-order values not independently reproduced, and explicitly called out nonzero reported superbee overshoot.
- BCG: replaced unsupported historical explosion-run anecdote with passive-scalar framing; disclosed peak/mass values not independently reproduced, removed general stability/application recommendations, retained the existing mathematical illustration.
- Barth–Jespersen: removed unsupported solver-failure anecdote and compressible application recommendations, narrowed scope to 1D scalar example (not unstructured-mesh validation), explicitly disclosed unreproduced extrema.

## Physics review

- 2026-06-04 Natural convection: existing elementary correlation evaluated in all 5 locale code blocks; literal stdout Ra 7.03e+07, Nu 55.0, h 4.95, q 198.0 (prior 54.9, 4.94, 197.6 incorrect). Distinguish horizontal-layer onset from empirical vertical-plate model; remove unsupported correlation extrapolation and link original Churchill–Chu source.
- 2026-07-09 Lorenz convection: all five existing RK4 snippets reproduce three labels; corrected universal claims about chaos and fixed-point instability at 24.74, removed unsupported depth/temperature prescription, linked original Lorenz paper. Finite-window range heuristic is not chaos proof or full CFD.
- 2026-07-02 Froude jump: all five outputs match previous literal data; clarified constant-width rectangular channel model and radial sink mismatch, removed inappropriate gas-shock analogy and added USBR source. Not validation of actual hydraulic jump length/turbulence.
- 2026-07-21 surface waves: actual 400-sample minimum 0.231 m/s at 1.71 cm (prior 0.232 at 1.73 incorrect), all five code blocks exact. Explained sampling and gravity-wave asymptotics; removed broad shallow-depth/general-speed claims after output, linked MIT atmospheric circulation notes.
- 2026-08-13 metacentric stability: all five locales editorial-only (no execution); clarified local static GM limits and previous unverified output, removed final design/CFD prescriptions, corrected per-unit-length table label and added civilian hydrostatics reference.
- 2026-11-12 square-log equilibrium: all five locales editorial-only (no execution); replaced unsubstantiated first-person anecdote, clarified limits of negative GM as local instability not a final-attitude guarantee; withdrew real-vessel design/loading prescriptions; MIT civilian hydrostatics reference.
- 2026-11-24 cylinder insulation: existing simple 1-D teaching code literal outputs reproduced in all five locales; distinguished model comparison from experimental validation, removed practical sizing prescriptions, noted unverified grid convergence and omitted physics, linked MIT source for cylindrical conduction.
- All 35 owned MDX files pass scripts/validate-post.mjs without warnings and scoped git diff --check. 25 safe Python blocks individually executed within 20-second timeout with exact stdout equality. Two hydrostatic topics have explicitly unverified existing output only; no simulation/algorithm enhancements. No shared files changed and no git commit/push/build.

## Physics2 review

# Batch 6 physics editorial-only follow-up (4 topics × 5 locales)

All 20 MDX files changed, existing figures retained; validation passed for all 20 and scoped git diff --check passed. No code executed or modified, no numerical fixes/engineering optimizations, no build, commit, or push.

- Rankine vortex: corrected leaf-orientation analogy (finite leaf can respond to strain), boundary is continuous in velocity not slope, inconsistent radii are different distances, Kelvin theorem conditional and not conservation of each parcel's spin; potential only local around excluded vortex center. Replaced core sizing advice with limits of prescribed-field illustration; existing numerical result not independently assessed.
- Cylinder potential flow: removed purported roundoff/output numbers and numerical design interpretation; analytic symmetry and ideal zero drag distinguished from real viscous wake/resistance. Previously published output is unverified, with integration and normalization issues flagged without code changes. Kept both figures.
- Acoustic interface: clarified critical angle refers to propagating transmitted waves, distinguished pressure/energy, simplified misleading numerical reproduction claims and unsupported error/convergence or parameter optimization advice; retained existing paper attribution with direct arXiv link, model limitations and code as unverified illustration. No execution.
- Boiling curve: removed reactor-specific design context and repeated quantitative design prescriptions, removed unverified numeric printout and claims of a universal ceiling; retained general regime descriptions, equations, qualitative figures, and dimensional analysis; distinguished correlation from experiment and flagged applicability and geometry/surface limitations. No execution.
- All internal links point to existing localized date-prefixed files. Editorial only due to specialized contexts in existing examples.

## Physics3 review

# Physics follow-up 3: editorial-only review

4 topics × 5 locales = 20 MDX files. All pass validate-post with no warnings and scoped git diff --check. No execution, model improvements, or new engineering design advice. All existing visual components retained unchanged; no commits/push/build.

- Plateau–Rayleigh jet breakup: narrowed to general capillary surface-energy explanation and scope of historical linear theory. Removed inconsistent area-change expression, overly specific faucet claims, spray/rocket/diesel regime design guidance, optimization code and unverified numerical predictions. No new optimization results.
- AP low-Mach wave: removed misleading numeric table, design/performance interpretation and listing that hard-coded the AP column (constant 1.0 rather than an independently solved numerical scheme). Clarified single-mode example limitations, kept both conceptual figures and original Arun, Das Gupta, Samantaray (2019) attribution. No new solver implementation.
- Euler characteristics: replaced fighter opening with general moving-medium sound, omitted output and boundary prescriptions; retain equation exposition and conceptual figures, explicitly limited to ideal local wave propagation and not a validation of boundary treatment.
- Acoustic impedance two-phase: removed specialized solver design/parameter guidance, numerical output, and detailed standing-wave breakup claims; retained basic impedance/mixture concepts and conceptual figures. Explicitly distinguish pressure and energy, physical homogenized mixture vs numerical mixed cell, and independent validation not performed. Existing Urbano, Bibal, Tanguy (JCP 2022) attribution preserved.

## Programming review

- `2026-11-20-fortran-implicit-none-viscosity-truncated-to-zero`: all five locale Python snippets reproduced published output, threshold crossed at update 465, not NaN. Removed unsupported real-project incident, corrected compiler warning scope, cited GNU Fortran manual, clarified simulation limits.
- `2026-11-23-closure-late-binding-heater-sources`: five locale runs matched output; input power 16/10, peak temperatures 2.4320/1.5670. Distinguished finite-precision balance from correct input, Python late binding from C++ reference lifetime, and two-argument factory from strict currying. Python FAQ reference.
- `2026-08-25-dalembert-bernoulli-wave-equation-gibbs`: five locale runs matched stdout; jump 512-mode overshoot 8.94%, sampled maximum difference 0.18738. Corrected historical anecdote and exact-solution overclaim (interpolated reference, displayed zeros do not mean mathematically exact). NIST DLMF source.
- `2026-11-04-dufort-frankel-negative-temperature`: five locale runs matched output; r=10 midpoint -0.82717 vs analytical 0.05177. Clarified linear stability versus positivity and BLOWUP code classification, cited original paper, removed first-person invented failure.
- `2026-08-19-dg-taylor-basis-quadrature-order`: both existing generic mathematical snippets executed in each locale and matched output. One-point integration produced finite large errors 11.70/11.86 at N=10/40, not proven divergence; two and three points matched to displayed precision only, scope limited to volume integrand of stated example. NIST quadrature reference. No technique or algorithm changed.
- `2026-12-03-thin-film-phonon-boundary-scattering`: five locale runs matched output, L/mfp=1 gives transmission 0.5582 and gray ratio 0.419. Distinguished toy gray model from real silicon measurement, removed unsupported process-design conclusion/attribution and added primary background source (Chen 1998). No algorithm changed.
- `2026-05-14-viscosity-kinetic-origin-transport-analogy`: replaced false four-row output in all locales (actual 0.0448, 0.0897, 0.1346, 0.1795), corrected arithmetic example Reynolds 0.02 not 2e-5 and qualified assumed units; removed universal 1/2 Chapman–Enskog coefficient, corrected constant-density-only identity, clarified wall-only model does not measure physical viscosity.

Validation: all 35 localized articles edited; eight existing Python blocks × five locales ran locally with one CPU; code/visual elements unchanged, exact stdout recorded. `node scripts/validate-post.mjs` passed 35 files with no warnings; `git diff --check` passed scoped paths. Browser visuals and native Fortran/C++ examples not run. No build, no Git operations altering branch or common files.

## Programming2 review

Four topics, twenty locale files (en/ko/ja/zh/es), editorial-only; no specialized simulation execution or optimization.
- CWENOZ: scoped title/description/takeaway and body caveat to existing periodic scalar test rather than universal convergence or monotonicity claims. Numerical data not independently reproduced.
- Prandtl/Eucken: removed sensational title, added dilute-gas scope and clear distinction between existing reference input values and original measurement; corrected inconsistent 1 K claim where displayed table differences reach 1.2 K. Numerical data not independently reproduced.
- LBM trapezoidal: removed unsupported autobiographical solver/channel incident and callback sentences; distinct scope of the scalar and shear-wave examples, not a forced or turbulent solver validation.
- Scalar LBM convection-diffusion: removed unsupported blanket attribution of phase-field interface thickness and surface tension changes to diffusivity errors; scoped results to the existing scalar uniform-advection model.
All code blocks and visual components retained; no new implementation. Scope-specific MDX validation and whitespace checks run.

## Combined verification

Cavitation: replaced the misleading venturi animation with a non-computational liquid/vapor equilibrium schematic so the existing MDX visual requirement is satisfied. Internal links added where missing. Combined validator passed 435 MDX files without warnings; seven static-route/AdSense tests passed; full build pending.
