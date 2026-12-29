# English oak generation

The playable oak is a procedural English oak (*Quercus robur*), about 50 m tall and 6 m across at the base. Editable curves in Blender define the shape. The game uses an exported mesh for the whole-tree view and the exported curves to build the surface the beetle climbs.

## 1. Lay out the trunk, roots, and branches

[The shape generator](../tools/oak_shape.py) builds centerlines in metres. Each point stores a position and a radius. The changing radius tapers the wood along each path.

- **Trunk.** A short common trunk splits at about 5 m into four heavy stems that fan outward. The tallest continues to the crown. This spreading form is called *decurrent*.
- **Roots.** Twelve buttress roots begin inside the trunk, flare outward, and taper below ground. A fixed root seed varies their height, thickness, reach, and bend. The beetle starts near the outer end of the first exposed root, 20 cm above the soil.
- **Branches.** The current oak has 48 main boughs. Their forks follow the length-based rules below. Boughs attach from roughly 5 to 42 m and are assigned in turn to the four stems. The lower boughs leave at about 81° from vertical. Higher boughs rise more steeply. About one bough in five grows inward and crosses the middle of the crown, so the space between the stems is not empty. The `inward` setting in the shape generator controls how often this happens (0 turns it off). Seeded sideways bends and dips give the limbs different silhouettes, and spline interpolation smooths each path.

### Fork and leaf rules

The number of side branches depends on the length of each bough.

- **Fork spacing.** A bough forks about every 4.5 m, starting a quarter of the way out, because shaded inner growth dies back. A 37 m bough at the base carries up to 14 side branches, including secondary ones. The shortest upper boughs carry one.
- **Alternation.** Forks switch sides, vary in angle, and shorten toward the tip. One that would hit a main stem moves to the other side or is left out.
- **Repetition.** Forks longer than 6 m divide again by the same rule. These smaller limbs are named *offshoots*.
- **Thickness.** The cross-sections after a fork add up to roughly that of the limb before it (Leonardo's rule).
- **Leaves.** Leafy branchlets sit at regular intervals along the outer wood. `LEAF_SPACING` sets that interval, from 5.5 m in the shaded base to 1.6 m in the sunlit top. Every bough carries at least six branchlets.

### Horizontal reach and density

The seven reach targets are **35, 30, 25, 20, 15, 5, and 2 m**, from the lowest boughs to the crown. The generator interpolates between those controls by attachment height and adds slight variation between boughs. The broad lower canopy and taper near the crown come from this profile.

**Main branches** controls the number of boughs distributed through the canopy. **Fork spacing** sets the distance between side branches. Increasing reach lengthens the boughs, which adds forks and leaves to match. The current oak uses 48 boughs; the Blender panel allows up to 72.

## 2. Build the editable Blender tree

[The Blender generator](../tools/live_oak.py) turns the centerlines into bevelled curves, adds curved branchlets and twigs near the outer branches, and places folded, lobed oak leaves in clusters. Individual blades on the playable oak span 7–20 cm from base to tip, including the leaves generated in the game around the summit and on side shoots. The growth animation reveals roots, trunk, boughs, forks, twigs, and foliage in sequence.

[The union script](../tools/oak_union.py) fuses the base wood with a voxel remesh, smooths the root collars, and reduces the mesh for export. The source curves remain editable at frame **160**. Frame **480** shows the mature oak.

## 3. Export the oak to the game

**Export to game** rebuilds the fused base and updates the wood, climbing paths, and foliage assets together.

| File | Purpose |
| --- | --- |
| `assets/english-oak.glb` | Standalone export of the main wood geometry |
| `assets/oak-crown.js` | Mature trunk, branches, and supporting twigs |
| `assets/oak-foliage.js` | One detailed spray mesh, its material colors, and all 5,048 placements |
| `assets/oak-cards.js` | Transparent atlas and projection bounds for the medium and distant canopy |
| `assets/oak-paths.js` | Centerlines and radii for climbing, test locations, and the minimap |

[The climbing surface](../oak-surface.js) blends tapered volumes along the exported paths to give roots, trunk, and limbs a continuous underlying shape. [The relief worker](../oak-relief.js) generates fine, medium, and coarse bark meshes around the beetle. Foot placement samples the same procedural bark height that displaces those meshes. The fine mesh approximates the height field between its vertices. The [bark geometry guide](TREE_BARK_GEOMETRY.md) covers the source assets, material maps, and gutters.

### Dense foliage and rendering distance

Each of the 2,524 twigs carries one spray at its tip and one near its middle. These **5,048** Blender placements share one mesh containing **10 small shoots with 44 lobed leaves per shoot**. That gives the main canopy **50,480 small shoots and 2,221,120 leaves**. Individual blades measure 7–20 cm from base to tip. The separate terminal fork at the summit adds its own foliage. A fixed seed varies the rotation of each spray. Edit the shared mesh to change all placements. [Spray generator and exporter](../tools/oak_foliage.py)

English oak leaves grow singly at alternate nodes. They may crowd near a shoot tip, creating the appearance of a whorl. The generator progressively reduces node spacing along each shoot and gives each blade a short stalk and rounded lobes. [Brooklyn Botanic Garden flora](https://nymf.bbg.org/species/481) · [Oregon State University species profile](https://landscapeplants.oregonstate.edu/plants/quercus-robur)

Blade orientation is art-directed. The main spray draws a stable pitch per leaf from 72° below to 18° above horizontal, weighted toward 34° below. Independent sideways roll, an arched midrib, and downward-bending shoot tips vary the silhouette. The summit uses a similar downward bias. These angles are scene settings.

At export, the baker projects the Blender mesh along three perpendicular axes into a transparent atlas. Each view has ten tiles for individual shoots and one tile for the full spray. The bake uses Python 3 and Pillow. All assets ship with the game and work offline. [Card baker](../tools/bake_oak_cards.py)

| Camera distance to a spray center | Representation | Triangles per placement |
| --- | --- | ---: |
| Within roughly 2.5 m | Instanced 3D shoots and folded leaf blades | 23,120 |
| From roughly 2.5 to 10 m | Ten textured quads at their respective shoot depths | 20 |
| Beyond roughly 10 m | One textured quad for the whole spray | 2 |

The renderer picks the projection most closely facing the camera. Distance and angle thresholds include a margin so small camera movements do not repeatedly switch representations. The switches are discrete. When the whole canopy is distant, its 5,048 placements use **10,096 foliage triangles** before shadow passes. This count excludes the wood, terminal fork, beetle, and surrounding forest. Camera movement changes the instance lists in up to seven shared batches. All representations are loaded once.

### Sunlight and shade

The sun stands about 53° above the horizon. `sunDirection` in [world.js](../world.js) sets the light, and [sky.js](../sky.js) draws the sun in the same place, along with the blue sky and drifting clouds.

Sunlight reaches bark and grass only through gaps in the leaves. Leaves leave roughly 35–50% of the ground under the crown sunlit, before branch shadows. Raise `LEAF_SPACING` or **Fork spacing**, or lower **Main branches**, to let in more. `sun.intensity` sets the brightness of the sunlit patches. The hemisphere, contact, and rim lights ignore the canopy, so they set how dark the shade is. A 4096-pixel shadow map, drawn once at load, keeps the edges of the patches crisp. That map uses the overhead leaf cards, because the visible cards turn with the camera and the shadow must not depend on the view. It is drawn when the leaf texture finishes loading, so the shade does not follow the breeze.

## 4. Edit and preview

1. Open `assets/blender/english-oak-curved.blend` and select **English oak • Open crown** at frame **480**. The denser previous tree is in **Natural forks**, and the earlier trees with two forks per bough remain in the **Full crown**, **Lush crown** and **Dense crown** scenes. Regenerating one of those creates a new scene with the current rules.
2. If the **Oak** tab is missing, open `tools/oak_panel.py` in Blender’s Text Editor and click **Run Script**. Press **N** in the 3D viewport and choose **Oak**.
3. Adjust **Leader spread**, the seven **reach** sliders, **Main branches**, or **Fork spacing**, then click **Regenerate shape**. Any change that alters the number of limbs creates a separate Blender scene, including a longer reach that adds forks. Regenerating the same layout replaces manual edits to the main curves.
4. Save the Blender file and click **Export to game**. Reload the game and use **O** to inspect the silhouette. Changing the number of limbs also shifts the bark on the first root, so run `node test-oak.cjs`. If the beetle no longer reaches the trunk, adjust the start angle in `spawn` in `oak-surface.js`. For a quick climbing check, press **T** and jump to the root or lower branch.
