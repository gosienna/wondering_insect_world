# wondering_insect_world

## English oak

Open index.html in a desktop WebGL browser. Three.js r160 is bundled under vendor with its MIT license. The game runs offline with no build step.

The game opens on the mature oak exported from the Blender growth study. Drag to orbit and scroll to zoom. Choose a beetle and click Start climbing or press W to begin low on an exposed root, just above the grass. Press O to pause and inspect the whole oak, then O again to resume.

Hold W to walk toward the center of the view and drag to steer. Hold Shift to brace on slippery bark, and press Space to drop. R returns you to the starting root. See the [gameplay guide](GAMEPLAY.md) for all controls, climbing rules, shelters and routes.

The head and prothorax return to rest when the arrow keys are released. Their angle limits are at the top of neck.js. Lowering stops where the head would touch the ground.

For contact inspection press F and V, then drag to a side view. Cyan dots should stay fixed on the ground while amber dots indicate the next footholds. V toggles 22% speed. Three nested grids generate relief around the beetle from the same procedural oak used for foot placement. A background worker updates the grids on HTTP. The offline file version builds them on the main thread. World-space texture projections keep grain and fissures visible on distant wood. Run `node test-relief.cjs` to check the grids for tears at a root, the trunk and a fork.

Run `node test-oak.cjs` to verify both beetles cross from the root to the trunk. Run `node test.cjs` to check tripod support, terrain clearance, rigid segment lengths and settling across twelve starting headings on controlled slopes, that swinging feet clear a log and a ledge, and that at least three feet stay anchored in world space as each species climbs the middle trunk. Run `node test-trunk.cjs` to send both beetles down, backward and a full lap each way around the middle trunk. Run `node test-climb.cjs` to climb from the root to the underside of the lowest bough and back with both beetles in two overlapping legs, checking tripod support, frame changes and the camera. Run `node test-survival.cjs` to check stamina, weather and hazards and to climb from the root to the treetop. Run `node test-grip.cjs` to play the climbing rules: a wet shortcut with and without bracing, its dry detour, a drop to a lower bough and a fall to the meadow. See the [giant tree build plan](GIANT_TREE_BUILD_PLAN.md) for the tree's design and the [gameplay guide](GAMEPLAY.md) for the climbing rules and next steps. gait.js owns simulation, climb-grip.js footing, stamina and falls, survival.js weather, shelters and hazards, climb-camera.js the climbing camera, and world.js rendering and input.

The amber dot on the tree map tracks the beetle during climbing. Click the map to switch between side and overhead views.

## Test locations

Press **T** to enable test mode from either view. Click a destination or press **1** for the root, **2** for a lower branch, **3** for the middle trunk, **4** for the upper trunk, **5** for the treetop, **6** for the sap flow, **7** for the hollow knot, **8** for the wet shortcut **9** for a ledge to drop from or **0** for rotten bark. T or Escape closes the menu without moving the beetle.

## Editing the spreading oak

See the [oak generation guide](OAK_TREE_GENERATION.md) for the shape, foliage, and export pipeline.

Open `assets/blender/english-oak-curved.blend` at frame 480. The earlier growth study is preserved separately. After restarting Blender, open `tools/oak_panel.py` in the Blender Text Editor and choose Run Script to register the **Oak** tab for this session.

In the 3D viewport press N and select **Oak**. Set **Trunk leaders** to 2–6 for a divided crown or 1 for a single trunk. The current oak splits at 5 m into four leaders. **Leader spread** sets how far those stems fan out. In the multi-leader layout the seven reach sliders control the horizontal distance from a parent stem to a bough tip, with interpolation by branch attachment height. The current settings from the lowest boughs to the crown are 35, 30, 25, 20, 15, 5, and 2 m. Actual lengths vary slightly for asymmetry.

Use **Branch curvature** to control sideways sweep and vertical dip. **Bend variation** changes how much individual branches differ, and **Branch seed** reshuffles the bends independently of the roots. Current values are 1.0, 0.56 and 193. Regenerate the shape to apply changes.

The base diameter is 6 m. Use **Root rise**, **Root thickness** and **Root reach** to adjust the overall flare. **Root variation** sets the differences between roots. Change **Root seed** for another arrangement. The growth curves remain editable at frame 160. Frame 161 onward displays a fused trunk and root mesh. Export rebuilds that mesh from the curves, so make manual edits on the source curves.

Set **Main branches** (8–72) and **Fork spacing** (2–8 m) and click **Regenerate shape**. Any change to the number of limbs creates a separate scene and preserves the previous layout. The current canopy uses 48 branches that fork about every 4.5 m. Larger angles from vertical make the lower branches flatter. Regenerating the same layout replaces manual edits to the main curves. Save the Blender file separately to keep changes.

Choose **Export to game** to update the local GLB, climbing paths and visible crown together, then reload the game. The browser uses the two JavaScript assets. Keep the first exposed root intact for spawning.

### The hollow

The hollow at 5 m comes from the Meshy Hollow Oak Haven model. Beetles can climb over its lip and walk around inside. Press **T** then **7** to start just below it.

`tools/bake_hollow.py` crops the hole and nearby bark, removes the model's own trunk curvature, drops the leaf sprig and reduces the mesh. Rebuild both generated files with Blender:

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b -P tools/bake_hollow.py -- "$HOME/Downloads/Meshy_AI_Hollow_Oak_Haven_20261228_texture.glb"
```

- `assets/hollow-shape.js` holds distances to the wood. `createHollow` in `oak-surface.js` uses them to carve the climbing surface and sets the hollow's height on the trunk.
- `assets/hollow-model.js` holds the visible mesh and textures. `hollow.js` bends the mesh onto the trunk, fades its rim into the oak's bark and tints it to match.

Change `SCALE` in the baker to resize the hollow, along with `REACH`, `LOW` and `COUNT`, which bound the patch in game units. After a change, increase the `?v=` numbers in `index.html` and `oak-relief.js`, then run `node test-hollow.cjs`.

### Bark relief

The game uses the geometry and material from the Meshy Ancient Bark Ridges sample. See the [oak bark geometry plan](TREE_BARK_GEOMETRY.md) for the Blender preparation, bake command, branch mapping and climbing checks.
