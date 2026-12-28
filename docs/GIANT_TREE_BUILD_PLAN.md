# Giant tree build plan — English oak

Build a tree 1,000 beetle body lengths tall in Three.js. Start the beetle at the base and let the player climb to the canopy or circle the trunk without loading screens.

**Tree species** — English oak (*Quercus robur*). Give it the weathered appearance of a 300–500-year-old tree, with a broad, asymmetric crown and twisting limbs.

**Game scale** — Keep the tree 50 m tall and 6 m across at the base. Use a fixed 5 cm reference beetle for scale across both playable species.

**First playable milestone** — Complete phases 1–3 on the trunk of an editable Blender oak. Verify climbing, foot contact and streaming before adding scanned bark and opening the branches for exploration.

## 1. Build the oak in Blender and replace the sand and flat bark scenes

- [ ] Use Blender curves or Geometry Nodes to shape a gently tapered trunk with 12 exposed roots and 36 twisting main branches with two forks each. Start the first bough at 5 m with an 81° angle from vertical and a 35 m target reach. Split the trunk into four spreading leaders and use seven reach targets of 35, 30, 25, 20, 15, 5, and 2 m from base to crown. Keep the editable source in `assets/blender/`.
- [ ] Export a lightweight GLB targeting 30,000–80,000 triangles for the base tree. Verify scale against both beetles in Three.js and reserve fine bark geometry for streaming.
- [ ] Give the trunk continuous surface coordinates around its circumference and along its length. Mark the spawn point and a route to the canopy. Verify the seam wraps cleanly after export.
- [x] Make the giant tree the only playable scene. Spawn the beetle at the base facing up the trunk.
- [x] Remove the scene selector from `index.html` and the sand and flat bark setup and switching logic from `world.js`. Keep the beetle selector.
- [x] Remove `sand.js` and the flat terrain mesh from `bark.js`. Preserve the bark generation functions for the trunk in phase 4.
- [x] Replace tests that depend on the old scenes with trunk tests and update the README.

## 2. Adapt movement and camera

- [ ] Replace horizontal ground queries for climbing with surface points and normals. Use the local surface to orient the body and solve each leg in `gait.js`.
- [x] Preserve the alternating tripod gait, body motion and planted foot positions. Extend the contact tests in `test.cjs` to vertical surfaces and seam crossings.
  - Each foot now ends in a four-link tarsus that flexes over the bark. A swinging foot checks its whole path at liftoff and clears ridges in one arc. `test-trunk.cjs` covers descents, backing down and full laps in both directions.
  - Missed footholds are part of the design. Some bark should offer no landing spot, so the surface works like a maze to explore. Do not add foothold searching or a test limit on misses.
- [ ] Update `world.js` so W follows the camera direction along the surface, E sprints and the camera stays outside the bark.

## 3. Stream the surface

- [ ] Load the base GLB once. Divide the climbable trunk into reusable patches roughly eight body lengths across. Replace nearby coarse faces with detailed patches so the surfaces never overlap.
- [x] Generate patches ahead of movement in a background worker. Use stable coordinates and a fixed seed so revisiting a patch restores the same bark.
- [ ] Recycle distant buffers, stitch patch edges and keep contact geometry stable as visual detail changes.

On HTTP the stream builds one mesh at a time in a worker. New patch centers lead the beetle along its measured movement by up to one second, capped at 20 cells for each resolution. Jumping to a distant checkpoint cancels the previous build. Local file playback uses the same scheduler with synchronous generation.

`node test-stream.cjs` checks scheduling over a simulated 50 m descent and return, including a checkpoint jump with an unfinished build. It uses an immediate mock worker. Hardware frame times, GPU memory and full-route playability still need a live climb. The relief test now checks for tears in the bark height and triangles joining distant cells. All nine sampled patches pass. Blending the projections of adjacent root segments fixed a measured height discontinuity. The longest edge of the fine root mesh fell from 1.33 to 0.39 game units.

| Distance from beetle in body lengths | Initial level of detail |
| --- | --- |
| Under 5 | Full relief and precise foot contact |
| 5–20 | Detailed ridges and nearby vegetation |
| 20–80 | Simplified relief and normal maps |
| Beyond 80 | Trunk, branch and canopy silhouettes |

### First milestone checks

- [ ] Verify that starting or resetting the game places the beetle at the tree base. Confirm that neither old scene loads and no scene selector appears.
- [ ] With both beetles, climb, descend, turn, stop and sprint across patch boundaries. Circle the trunk in both directions without camera flips, foot sliding or visible gaps.
- [ ] Traverse the full height and return. Confirm that active patch counts and GPU memory stabilize after warm-up.
- [ ] Record hardware, resolution, frame times and visible triangle counts. Start with targets of 60 FPS and roughly 550,000 visible triangles. Adjust after profiling.

**Measured on 2026-12-28** at the middle trunk, on an Apple M5 in a 986 × 901 window:

| Check | Result |
| --- | --- |
| Frame rate over 5 seconds of climbing | 60 FPS, slowest frame 18 ms |
| Triangles drawn | About 2 million, nearly four times the target |
| Memory over a sped-up 4 m climb and most of the way back | Steady at 102 meshes and 18 textures |
| Level laps, both beetles, both directions | Full 360°, at least three feet planted, no frame flips |

Still to check: laps near the base (deep grooves stopped a level lap there), the camera during laps, visible gaps, sprinting across patches and the full 50 m climb.

## 4. Combine scanned oak bark with procedural relief

- [x] Use the supplied English oak photos as visual reference. Wrap the three supplied Meshy models’ baked material around the tree and exaggerate selected furrows into winding channels.
- [ ] Validate a continuous playable route from the root to the first major fork.
- [ ] Replace or supplement the Meshy references with a measured or licensed scan. Record the physical scale, source and license. The current tiles represent a nominal 40 cm of bark in game.
- [x] Bake tileable base color, height, and roughness from the source models. Use their normal-map detail strength for fine bump shading. Derive tileable ambient occlusion from the height tiles and blend it with the material at every elevation. Ship the compact tiles without the source GLBs.
- [ ] Unify displaced triangle geometry and foot contact. `oak-surface.js` currently supplies the same deterministic height function to the gait and the render mesh. The fine mesh approximates that function. Raycasts over three beetle-sized footprints measured a worst sampled gap of 3.34 mm.
- [ ] Finish beetle-eye inspection for repetition, seams and sliding feet across detail boundaries. The updated bark rendered at the starting root and the middle trunk in a short browser playtest.

## 5. Extend climbing to roots and branches

- [ ] Refine forks, broken limbs, knots and cavities in the Blender source. Re-export and verify that the original trunk route and spawn point still work.
- [ ] Extend surface sampling and patch streaming across forks and root junctions. Keep the camera clear of neighboring limbs.
- [ ] Test movement from roots to trunk, across branch junctions and onto undersides.

## 6. Build the surrounding forest

Keep the English oak as the only playable scene. Place neighboring trees at fixed world positions so the view changes naturally as the beetle climbs. Use the following camera distances as starting points for scenery detail, independent of the trunk patches in phase 3.

| Camera distance | Scenery | Rendering approach |
| --- | --- | --- |
| 0–1 m | Moss, mushrooms, roots and leaf litter | Detailed meshes with collision on reachable surfaces |
| 1–5 m | Ferns, grasses, rocks and fallen branches | Simplified instanced meshes |
| 5–30 m | Neighboring trunks and crowns | Low-poly 3D trees with instanced foliage |
| 30–200 m | Distant forest | Hundreds of trees represented by angled image planes (impostors) |
| Beyond 200 m | Hills, clouds and sky | Panoramic backdrop and HDRI lighting |

- [ ] Build five tree variants and 5–10 fallen branches in Blender. Place 10–15 neighboring trees around the oak, varying scale, rotation and color. Leave gaps for views across the forest.
- [ ] Render each tree variant from multiple angles, including above. Blend between meshes and impostors at the same position. Check that distant crowns retain their shape when viewed from the canopy.
- [ ] Choose a licensed sky panorama, record its source and match the sunlight direction to it. Use the environment map for reflections on the beetle shell.
- [ ] Convert meter distances to game units using the 5 cm reference beetle. Tune fog and camera clipping so distant crowns remain visible without flickering at the beetle’s feet.

## 7. Bring the climb to life

Use these elevations above the tree base to guide placement and blend environmental effects gradually.

| Height | View and atmosphere |
| --- | --- |
| 0–2 m | Damp roots, grass, mushrooms and fallen leaves |
| 2–8 m | Neighboring trunks, ferns and glimpses of the forest floor |
| 8–20 m | Crossing branches and filtered sunlight |
| 20–35 m | Surrounding crowns, birds and wider gaps in the foliage |
| 35–50 m | Open canopy, distant hills, clouds and horizon |

- [ ] Use a sap flow and a hollow trunk chamber as landmarks between the mossy roots and the first fork. Add lobed oak leaves and clusters of acorns in the canopy.
- [ ] Add dew, lichens and other insects. Vary light, humidity cues and wind with height.
- [ ] Add dappled sunlight, wind-driven foliage, drifting pollen and ambient sounds of birds, insects and rustling leaves. Test subtle depth of field with the beetle and upcoming footholds in focus.

### Final performance and visual checks

Use the phase 3 target of 550,000 visible triangles for the entire scene, including the forest.

| Component | Initial triangle budget |
| --- | ---: |
| Beetle | 100,000 |
| Main oak and nearby bark | 300,000 |
| Nearby vegetation | 80,000 |
| Neighboring trees | 50,000 |
| Distant forest | 10,000 |
| Other objects | 10,000 |
| **Total** | **550,000** |

- [ ] Orbit the camera at the base, first fork and canopy. Check for abrupt changes in tree detail, visible gaps, flat-looking crowns and a horizon that shifts with the camera.
- [ ] Repeat the full climb and descent with both beetles. Profile frame times, draw calls, GPU memory and overlapping transparent foliage against the 60 FPS target. Reduce distant foliage or effects first if needed.

## 8. Build climbing gameplay after the environment is complete

Start after the Phase 7 environment checks pass. Use the movement and traversal prototypes from Phases 2 and 5 to build the full climbing experience. Keep ordinary bark easy to climb and reward players for discovering routes, collecting dew and finding shelters.

### P0 — Core climbing and camera

- [x] Automatically grip climbable surfaces and move continuously from roots to trunk, across forks and onto branch undersides.
- [x] Project camera direction onto the local surface for W. Use S to reverse, A/D to move sideways and E for a short sprint. Allow mouse orbit and scroll zoom.
- [ ] Check each leg for reachable footholds. Keep at least three feet planted during normal tripod walking, reposition unstable feet and align the body with the surface.
  - Three planted feet and body alignment are checked by `test-climb.cjs`. A step shortens to stay within reach, and a standing beetle steps back toward its rest pose. Feet do not search for another landing spot, because missed footholds are part of the maze design in phase 2.
- [x] Smooth camera rotation across changes in slope. Allow a clear look down toward the forest floor without clipping through bark or flipping at overhangs.
- [x] Verify that both beetles can climb from the roots to an upside-down branch and return without losing contact or control.
  - `test-climb.cjs` makes this trip through a tight root crease, up the trunk, under the lowest bough and back. It steers around grooves too steep to cross. The upper fork between the four leaders is not on its route.

### P1 — Grip, recovery and route choice

- [ ] Give rough bark and fissures strong grip. Slow movement on moss and reduce traction on wet bark, smooth branches and leaves.
- [ ] Hold Shift to brace with all six legs and improve recovery. Press Space to deliberately detach and drop.
- [ ] After a slip, attempt to catch nearby bark or land on a lower branch. Let moss and leaves cushion falls. Return the player to the last discovered shelter after an unrecovered fall, using the tree base until the first shelter is found.
- [ ] Create alternate routes across forks and fissures. Test a safe detour, a slippery shortcut and a deliberate drop to a lower branch.

### P2 — Survival and environmental challenges

- [ ] Add stamina costs for sprinting and prolonged bracing. Let players recover by resting or finding food and dew.
- [ ] Make rain reduce bark traction and wind move exposed leaves. Signal changing conditions through sound and visible movement.
- [ ] Add sticky sap and crumbling rotten bark. Give players visible warning and a way around each hazard.
- [ ] Play through the full ascent with both beetles. Check that players can reach shelter and recover even when stamina runs out.
