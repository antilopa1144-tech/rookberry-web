# Concrete calculator 2B · Local design QA · 2026-12-15

## Findings

- **P2 resolved.** The first dark desktop canvas exposed a rectangular brown lighting patch above the view controls. The new light sample fades into the stage at all edges. In the second comparison the warm light stays on the left with no horizontal seam above 3D and Section.
- **P2 resolved.** The first preview placed long fractional dimensions close to the thickness leader and at the right canvas edge. The current renderer measures the actual label, reserves its width, adds a contrast stroke, and emphasizes shallow edges. The second mobile pass showed 4 1/4 in legibly even after rotation at 320 px.
- **P3.** The icon library uses a cuboid and layers for Slab and Footing. The reference includes custom line drawings. The live grass texture is smaller and lighting more restrained than in the mockup. The perspective responds to dimensions and rotation. Thin slab edges are exaggerated for visibility, without adjusting quantities.
- **P3.** At 320 × 640 the action requires vertical scrolling. No persistent controls are hidden. On 390 × 844 the main action is visible.

## Comparison evidence

Reference PNGs in the local 2026-12-14/bpe/outputs folder are Rookberry-Concrete-Modern-2B.png, Rookberry-2B-Desktop-Light.png, Rookberry-2B-Mobile-Dark.png and Rookberry-2B-Mobile-Light.png.

The implementation was the built Astro page at http://127.0.0.1:4368/calculators/concrete-calculator?region=us . Browser captures are in the Codex session, without a standalone JPEG path. Side-by-side local views were captured at http://127.0.0.1:4369/?i=0 through ?i=3, with reference left and live frame right. The comparison server is for QA only. Desktop sources and iframe were 1487 × 1058 pixels and 1487 × 1058 CSS px respectively, scaled together by 0.54 into a 1620 × 580 capture. Phone sources were 853 × 1844 and 853 × 1843 pixels, normalized to 390 × 844 CSS px beside a 390 × 844 iframe in an 800 × 850 capture. Additional native-size viewport checks included 1366 × 812 and 320 × 640. Browser emulation only.

The US example had a 16 ft × 12 ft × 4 in slab, 10% allowance, $165/yd³ and no extras. Both passes showed 3.00 yd³ and $495. The two-column split, header lockup, main dimensions, selected thickness, rate, volume, cost and Save button are aligned across the four reference pairs. Dark graphite, ivory, apricot and deep orange carry the reference contrast. Instrument Sans is the project font, with slightly tighter numerals than the reference. Focused checks used the full-size desktop and phone captures for number fields, plus/minus targets, theme button, dimension leaders, lower totals, and save action. The live version adds Steps, settings, navigation and a theme control. Columns and stairs retain their section diagrams.

## Implementation checklist

- [x] Compare both themes against both reference sizes, fix the canvas and repeat all four comparisons.
- [x] Test direct entry, invalid input blocking save, reset, stepper, rotation, section and shape selectors, allowance, editable price, metric display, bag mode, theme switch and reload.
- [x] Save an example and verify the local project drawer contains one 3 yd³ line worth $495. The test entry remains on the local preview origin.
- [x] Verify the mobile preview selector, check browser errors and warnings (none observed on the live calculator), 81 core tests, web type checking, and static build.

## Follow-up polish

Physical phone keyboard behavior and real touch gestures were not tested. PDF, sharing and third-party embedding were not end-to-end tested in this pass. No production deployment.

final result: passed
