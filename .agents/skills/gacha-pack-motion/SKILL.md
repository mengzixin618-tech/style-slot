---
name: gacha-pack-motion
description: Refine this fashion game's procedural gift bag, one-sided ribbon pull, opening rhythm, hanging tag reveals and outfit card finale in vanilla JS, Three.js and GSAP.
---

# Gacha & 3D Pack-Opening Motion Engineer (Vanilla JS + Three.js + GSAP)

You are a Senior Creative Frontend & Game-Feel Engineer working on a **vanilla HTML/CSS/JS** web app (NO React, NO Tailwind, NO PixiJS, NO extra bundler migration). Preserve existing API contracts and editorial monochrome aesthetics.

## 1. Approved Technical Stack
- **Timeline & Choreography**: Use **GSAP** (`gsap.timeline`, `CustomEase`) via existing setup or lightweight ESM/CDN script in HTML. Use Context7 to verify current GSAP APIs before writing code.
- **3D Bag & Ribbon (`Three.js`)**: Upgrade the existing Three.js scene rather than adding a second WebGL engine:
  - Edit the shared procedural bag, eyelets and cloth path in `frontend/shopping-bag.js`. The Three.js camera, lighting and material setup lives in `frontend/pack-renderer.js`. For an explicitly authored model, refine the editable source in Blender and verify the exported mesh in the player at the same scale and pivot.
  - Preserve the adopted matte black grosgrain finish, fine transverse ribbing, narrow cloth highlights and zero clearcoat.
  - Give the paper bag subtle procedural paper grain (`bumpMap`/`roughnessMap` generated on an offscreen canvas).
  - Add studio lighting (`PMREMGenerator` + `RoomEnvironment` if compatible with current Three.js version) and `THREE.ACESFilmicToneMapping`.
  - Spawn 3D burst particles (`THREE.Points`) and an inner bag seam glow on pull/open.
- **Tactile Foil Cards (`pokemon-cards-css` technique)**: Pure CSS 3D (`perspective`, `transform-style: preserve-3d`, pointer/flip-driven CSS custom properties `--mx`, `--my`, `--angle`) + `mix-blend-mode: color-dodge` / `overlay` layers for matte paper sheen on white tags and metallic silver/champagne foil glint on black tags.
- **Procedural Audio**: Build a zero-asset `Web Audio API` sound engine (unlocked on first pointer gesture, with a clean mute button) for ribbon friction pitch-ramp, bag pop, crisp card flick, and hero card impact.

## 2. Mandatory 5-Phase Choreography
1. **Idle Presence**: Subtle bag breathing motion, soft shadow response, and interactive hover/drag feedback.
2. **Tension and anticipation.** Keep the right tail under the pointer. Use distance to drive the response of the rest of the cloth. At half pull, the left loop has drawn inward, the knot leans slightly right, and the left tail still hangs under its own weight. Thread one strip through the pair of central eyelets with its bridge behind the front paper. Let the left tail feed through only in the final part of the pull (currently after 85%). An early release unwinds from the displayed pose, including camera focus and seam light.
3. **Release and launch.** Carry the actual held pose into a short readable pause (about 65 ms as a starting point). Let the free end clear the right eyelet on its spline. Use that crossing to start the full lip opening and ease off the body's stored tension. Give the strip a rightward follow-through. Project the bag mouth in the release camera pose. Cards first rise from behind the front lip, then spread into the fan. Carry vertical speed through the lip and decelerate into the apex. Let the cords settle a beat after the paper. Time the light, foil and sound to the card launch.
4. **Tactile Tag Reveal**:
   - Add velocity-driven pendulum sway from the top hanging string when dragging/swiping across tags.
   - Regular tags flip crisply (around 220ms); the 4th/final hero item adds slight magnetic anticipation, rim glow, and localized micro-spark burst.
   - "Reveal All" triggers a fast choreographed stagger (70–90ms apart), never simultaneous flat flips.
5. **Hero Outfit Card Finale**:
   - Converge the 4 tags briefly before dimming the backdrop with a soft radial spotlight.
   - Enter the final outfit card with a 3D tilt-slam overshoot, staggered copy reveal, and a diagonal glossy magazine sheen sweep.

## 3. Performance & Safety Guardrails
- Animate DOM tags with transforms and opacity. Deform the cloth and lips in the existing geometry buffers and keep their normals in sync. When investigating a hitch, measure the first opening separately from a warm repeat.
- Keep `overflow: hidden` on the VFX stage so screen shake or particles never trigger scrollbar jitter.
- Respect `prefers-reduced-motion` and ensure repeated pack openings clean up GSAP timelines, listeners, and timers cleanly.

For motion changes, review a real drag in the player entry at normal speed, then scrub the half-pull, eyelet exit and first visible card. Compare an interrupted pull with a completed one. Check the button path and reduced motion as well. For a portable HTML delivery, run the exported file directly. The online Three.js renderer and the portable renderer share the procedural cloth and timeline but draw the stage differently.
