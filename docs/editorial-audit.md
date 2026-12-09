# Editorial quality audit — 2026-12-09

Goal: improve the actual value of the entire blog, not disguise pages or guarantee AdSense approval. Preserve URLs, readership access and translations. No new Worker routes or production crawling.

Google's [site readiness guidance](https://support.google.com/adsense/answer/7299563) emphasizes original, useful content and clear navigation. The current rejection reason is not independently confirmed.

## Baseline inventory (main 30b54e58)

237 distinct topics, 1,185 locale files; all five locales present. Static signals: 68 topics with Python but no fenced text output; 19 topic sets with differing output fences; 19 with differing block math; 3 with shell-dependent fixtures. 233 lacked a literal external URL outside fenced code, a heuristic only (bibliographic text and internal citations may still be present). See `editorial-audit-baseline.json` for the per-topic backlog. A flag is a prompt for review, not a declaration of error or low value. An unflagged article is not certified.

## First corrections (2026-12-09)

- BFS: remove incomplete inconsistent OpenFOAM case and unsupported result, replace with mesh/connectivity and Reynolds arithmetic, explicit conceptual demo limitation, official reference. No OpenFOAM flow simulation performed.
- Delaunay: actual old code produced 104 triangles, independent SciPy reference 105 (hull 13); increase super-triangle size and compare the Euler count with SciPy. This is a single-seed count check, not robust-predicate or topology validation.
- Streamline/pathline/streakline: fix floating-point final time overshoot; identical output in five locales, distinguish a bound from sampled range.
- FDM/FEM/FVM: add a reproducible periodic advection example demonstrating that conservative difference and finite volume can coincide on a uniform mesh.
- Correct the About statement that all article code was actually executed. Four corrected topic sets have exact output compared locally; this does not certify all 237 articles or browser visualizations.

- BVD featured example: the original claimed 4/76 selections, but actual standalone Python output is 0/76. Removed the incorrect expected-output comment, recorded literal stdout in all five locale files and clarified the same-profile experiment does not reproduce time integration or paper-level validation. Algorithm unchanged.

- Dean flow: withdrew incorrect numerical validation claim and unsupported figures after static comparison of the stated fourth-order equation and second-order implementation. Replaced misleading animation with a conceptual schematic, corrected all five locale articles, and linked Dean's 1927 and 1928 original papers. No solver run performed.

- Jacobi/CG: rerunning all five locale snippets showed that Jacobi attained 6.39e-02 after 2000 updates, not the printed 2.11e-02; CG had 30 actual updates (31 history entries including initial residual), not 60. Corrected literals, reporting, unsupported generalization and anecdote. Both recursive and recomputed residuals are 0.00e+00 for this input.
- GMRES/Arnoldi: actual code reached its 120-iteration limit with 6.89e-09 estimated and recomputed relative residual, so it failed the stated 1e-10 tolerance; prior 78-step convergence claim was false. Updated all five locales without altering the algorithm, distinguished browser demo and numerical evidence, and cited SciPy documentation.

- 1D diffusion/Thomas: actual output at r=0.60 remained small for 60 steps; old blow-up figures were false, endpoint treatments differ, no accuracy/stability validation claimed.
- Multigrid V-cycle: actual residuals stayed above 6 after 20 outer steps; prior below-1e-10 claim withdrawn, unequal work and unweighted relaxation noted.
- Green–Gauss/LS: synthetic face geometry, actual errors at skew=0.9 were 60.16% and 33.49%, not reported 31.2% and 9.1%; clarified this is not a closed-cell mesh convergence test.
- MLS derivative: actual fixed-sample RMSE 1.971e-01; compared against analytical derivative and stated single-sample scope.
- Weighted LS gradient: output matched the previous linear reference and curved errors 0.0293, 0.0222; corrected universal claims and lack of a direct Green–Gauss comparison. All five topic sets now contain actual exact stdout verified in all five locales, from unchanged numerical algorithms.

- Batch 06: 87 additional topic sets reviewed and corrected in five locales. Per-topic evidence and distinction between actually run examples, editorial-only corrections and observed failure: `editorial-review-batch-06.md`; machine-readable reviewed slugs: `editorial-review-batch-06.json`. Homepage curation now links four examples with actual output evidence, not unverified or withdrawn examples.

- Batch 07: all remaining 137 topic sets reviewed and edited in five locales; 102 conceptual notes without numerical reproduction, 35 general explanatory notes with limitations, no new numerical runs. Per-topic dispositions: `editorial-review-batch-07.json` and `.md`. All 237 baseline topics now have an editorial disposition; no baseline URLs removed. Gallery limited to published referenced visualizations.

## Technical prose pass

Apply `technical-writing-style.md` to each of the 237 topic sets during the evidence audit. Maintain a readable, accurate editorial disclosure in About. No detector scores, fake personal anecdotes, or automatic synonym rewriting.

## Next review, in priority order

1. Dean flow: corrected; don't treat the revised conceptual note as a verified simulation.
2. Inspect the four homepage featured examples and their evidence before promoting them as reproducible; compare displayed output with real runtime and reference solution.
3. Baseline editorial review complete across all 237 topics. Independent numerical verification is limited to the safe examples documented in the prior batches. New original examples should be added only with genuine evidence and human editorial oversight.
4. Check rendered site, ownership meta, ads.txt, accessibility, navigation, static route behavior and review dashboard reason. Only request another review when actual quality work is complete.
