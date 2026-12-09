# Depth and distinct reader value audit — 2026-12-09

**Snapshot:** `aab92482becaa009a9383ddcc55a08fc2a90751b` (immutable Git HEAD, before the concurrent second-round content edits).

This is a topic-level triage of the existing inventory, not a ranking of authorship, a detector score, an AdSense prediction, or a complete scientific/translation audit. The site should provide useful original specialist explanations irrespective of who drafted the wording. No simulation or production requests were made in this audit. The prior editorial review documents the existing execution evidence, not proof of all published conclusions. The companion JSON records all 237 topics with scope, evidence, locale status, overlap and a specific disposition.

## What the inventory establishes

| Signal | Topics | Locale files |
|---|---:|---:|
| Baseline, present and published | 237 | 1,185 |
| Existing noindex in all five locales | 8 | 40 |
| Existing conceptual-only label | 102 | 510 |
| Conceptual-only, without a noindex flag | 96 | 480 |
| Short English prose proxy below 100 words, excluding code/references | 77 | Not measured in non-English locales |
| Of these, conceptual-only | 73 | Not measured in non-English locales |

All five locale frontmatter states (draft, noindex, concept-only) agree by topic. Not having a noindex flag means potentially eligible for indexing, not independently verified actual inclusion in Google Search. The 100-word proxy only flags passages for review; it deliberately excludes code, math and references, so a concise valuable page need not be lengthened. Translations are five versions of one topic, not five independent contributions.

### Evidence state before this pass

| Existing evidence disposition | Topics | Locale files |
|---|---:|---:|
| Documented educational stdout/elementary result check | 51 | 255 |
| Limited arithmetic or subset check | 5 | 25 |
| Documented exception (not a successful solver run) | 1 | 5 |
| Conceptual-only, no new execution | 102 | 510 |
| Other editorial review, no new run documented | 78 | 390 |

The counts derive from the per-topic descriptions in `editorial-audit.md` and `editorial-review-batch-06.md` plus the explicit batch-07 dispositions. In prior records, educational checks can reveal incorrect results, non-convergence or limitations; they are not experiments, CFD solver validation, or evidence that every component or code block ran. All evidence remains narrowly scoped. Concurrent deeper edits are not counted here.

## P0 — Editorial value and restraint, not cosmetic ranking work

- Temporarily prefer improving existing resources over increasing daily article counts. Do not publish if the material is merely a rewritten summary, an interchangeable short note, an unsupported result, or a minor topic variation. No fabricated author anecdotes, benchmark numbers, fake citations or first-person research claims.
- Each retained independent resource should answer a reader-facing question that another page does not already answer. A genuine comparison, annotated derivation, documented arithmetic or reproducible educational check should change a reader’s understanding; extra boilerplate is not evidence.
- A failed calculation is a legitimate teaching result only when identified as such. Keep the existing documented failure honest; do not imply numerical validation from successful builds or printed output. Mark schematics and model limitations clearly.
- The JSON flags a conservative scope-caution set for specialized applications that should remain non-operational, with accurate conceptual context and citation/scope review only. Do not add engineering recipes, implementation or optimization experiments to these pages. Where redundant, consolidate their conceptual content rather than manufacture technical novelty.
- The author can add verifiable published research interpretations, with references and clear boundaries between independent educational work and measured research. Do not attribute new experimental or solver-development conclusions to the owner without documentary evidence.

## P1 — Overlap candidates (not confirmed duplicates)

Compare the stated reader benefit, content and source before combining; topical similarity alone does not establish duplication. Retain distinct evidence and reference routes where possible. If two pages answer the same question, turn one into a useful section or companion of the authoritative resource, preserve existing reader links or provide a normal permanent redirect when approved, and update navigation in all five locales. Do not change content depending on reviewer or bot identity.

| Candidate A | Candidate B | Editorial disposition |
|---|---|---|
| `2026-03-28-poiseuille-flow-analytical-solution` | `2026-09-01-poiseuille-fourth-power-diameter` | Plane versus circular ideal flow and assumptions; distinct only if reader-facing differences are explicit. |
| `2026-04-22-cfd-linear-solvers-krylov` | `2026-10-21-jacobi-stopping-rule-finer-grid-error` | Stopping rule versus iteration comparison; make the latter a progressive companion, or combine. |
| `2026-04-22-wall-distance-eikonal-fast-marching` | `2026-11-02-poisson-wall-distance-curvature-error` | Separate flat reference geometry from curvature limitations, otherwise consolidate. |
| `2026-05-11-gradient-recon-green-gauss-vs-least-squares` | `2026-07-17-least-squares-gradient-reconstruction-unstructured` | Gradient-estimator comparison versus weighted-gradient example; keep distinct evidence and avoid restating introduction. |
| `2026-05-20-positivity-preserving-flux-limiter` | `2026-08-05-positivity-preserving-flux-limiter` | Same topic phrase in slug; compare remaining conceptual scope; merge if no distinct reader question. |
| `2026-05-27-delaunay-bowyer-watson-empty-circumcircle` | `2026-07-08-delaunay-bowyer-watson-advancing-front` | Same named triangulation method; retain separate pages only if one genuinely answers a distinct reader question. |
| `2026-05-29-nscbc-nonreflecting-outflow-boundary` | `2026-08-04-nscbc-nonreflecting-outlet-sigma` | Closely related conceptual boundary notes; consider one overview without operational detail. |
| `2026-06-16-surface-tension-contact-angle-csf` | `2026-06-28-implicit-surface-tension-capillary-timestep` | General interface concepts and limitations; do not add operational details; merge if redundant. |
| `2026-06-28-implicit-surface-tension-capillary-timestep` | `2026-08-30-implicit-surface-tension-timestep-window` | Same conceptual subject, consolidate if independent evidence does not distinguish them. |
| `2026-07-22-simple-pressure-velocity-coupling-rhie-chow` | `2026-10-14-rhie-chow-under-relaxation-memory` | General coupling concepts overlap; avoid adding engineering prescriptions. |
| `2026-07-27-lbm-forcing-term-guo-shan-chen-edm` | `2026-10-28-guo-forcing-missing-half-force-kolmogorov` | Overlapping forcing terminology; combine conceptual material where redundant. |
| `2026-08-13-metacentric-height-floating-stability` | `2026-11-12-floating-square-log-metacentric-height` | Second note should clearly be a distinct static illustration, not an asserted general result. |
| `2026-09-18-conservative-allen-cahn-lbm-interface` | `2026-10-09-conservative-allen-cahn-curvature-term` | Use one high-level explanation unless each has demonstrably distinct user value. |

The machine-readable file additionally groups related topics into 15 navigation clusters. The clusters are editorial organizing suggestions, not assertions that all grouped pages are duplicates. Particularly useful neutral study paths include linear systems and residuals, geometry and gradients, triangulation, idealized pipe-flow principles and reproducible numerical programming. Within a path, differentiate foundations, diagnostic questions, and documented exercises; avoid multiplying stand-alone pages merely for keywords.

## P2 — Safe conceptual notes to triage first

These short, general educational notes have no documented runtime verification. Improve only the genuinely distinct explanatory value with an appropriately scoped educational example or consolidate if that value cannot be established. Prior existing noindex status is shown in the JSON; neither indexing nor changing a label creates quality.

- `2026-04-29-sph-meshfree-particle-hydrodynamics`: 83 English prose-proxy words; no existing noindex flag.
- `2026-03-27-simpleFoam-pressure-divergence`: 88 English prose-proxy words; existing noindex.
- `2026-04-20-discontinuous-galerkin-method-cfd`: 90 English prose-proxy words; no existing noindex flag.
- `2026-05-25-lbm-equilibrium-hermite-d2q9`: 90 English prose-proxy words; no existing noindex flag.
- `2026-05-19-darcy-forchheimer-brinkman-porous-flow`: 97 English prose-proxy words; no existing noindex flag.

## P3 — Tag and archive quality

The existing implementation already marks one-post tag pages noindex and excludes them from the sitemap; it still generates these navigation routes. The current baseline has considerably more tags than the old in-code comment.

| Locale | Distinct tags | One-topic tags | Two-topic tags | Tags eligible under current threshold (≥2) |
|---|---:|---:|---:|---:|
| ko | 483 | 328 | 53 | 155 |
| en | 484 | 329 | 53 | 155 |
| ja | 484 | 329 | 53 | 155 |
| zh | 484 | 329 | 53 | 155 |
| es | 484 | 329 | 53 | 155 |

The English taxonomy has five distinct groups of multiple tags whose membership is identical across two or more baseline articles. They are listed in the JSON; the membership match is an alias/wording candidate, not evidence that tags are semantically interchangeable. Review spelling, synonyms and user-facing navigation before reducing tags. Consider curating a small number of useful subject hubs with explanatory introductions and meaningful study progression. Avoid inventing thin new category pages, and do not treat noindex alone as an AdSense remedy. If changing tag/index policy, preserve internal paths and the shared sitemap/robots rule and test route invariants.

## Completion criteria for the next content pass

1. Record which slugs were actually edited, merged, or retained and why in all five locales. Do not describe this inventory as content revision.
2. For every new numerical claim, preserve the exact run output and define assumptions, input, reference and limitation. For non-run material, say what it illustrates; a conceptual-only resource should not promise validation.
3. Separately record numerical snippet checks, independent reference comparisons, visual/browser verification, and full site CI/build. Do not conflate those categories.
4. Keep current ownership metadata, ads.txt, public reader access and Worker quota safeguards. Verify a small representative set of static production pages rather than crawling the production site.
5. Verify actual AdSense rejection details before deciding on another review. Google’s guidance emphasizes original, useful content and a clear site experience: [AdSense site readiness](https://support.google.com/adsense/answer/7299563). [Google guidance on generative AI content](https://developers.google.com/search/docs/fundamentals/using-gen-ai-content) is about actual reader value, not hiding AI authorship. No audit score or word count guarantees approval.
