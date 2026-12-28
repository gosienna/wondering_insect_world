# How the oak gets its bark

Three textured Meshy models supply the ridge shapes and surface colors. Each model becomes a small repeating patch. The game selects and blends separate texture layers by elevation, wraps them around the oak, then adds the deeper branching gutters the beetle can follow.

![Four columns showing the baked color and corresponding height of Ancient Bark Ridges, Rugged Tree Bark, Ancient Bark Texture and the combined oak atlas](images/oak-bark-bake.webp)

**Read the preview from left to right.** The first three columns show the individual bakes. The fourth shows the former four-region atlas, scaled down to fit beside them. The top row is base color. The bottom row is relative height, with bright areas on ridge tops and dark areas in gutters. Each source has its own normalized height range.

## 1. Choose a patch from each model

| Input order | Source GLB | Centered square crop in model units | Depth treatment |
|---|---|---|---|
| 1 | Ancient Bark Ridges | 1.68 × 1.68 | Keep the relief of the original slab. |
| 2 | Rugged Tree Bark | 0.72 × 0.72 | Subtract the broad trunk curvature to isolate local ridges. |
| 3 | Ancient Bark Texture | 1.00 × 1.00 | Apply the same curvature removal to this larger crop. |

The existing GLBs can be baked directly. To inspect a replacement in Blender, look along the exported GLB’s positive Z axis toward the origin. Check that the detailed face fills the centered crop, its furrows run approximately along Y, and the exported mesh retains its UVs and material textures. The crop dimensions above are in source coordinates. The game sets the physical scale separately.

## 2. Bake geometry and textures together

1. Project each crop onto a **512 × 512** grid. At every pixel, keep the frontmost triangle. Its Z coordinate gives the surface height. Interpolating that triangle’s UVs gives the matching point in the source textures.
2. For the two curved samples, blur the depth field with a 36-pixel Gaussian radius and subtract that broad shape. This preserves smaller variations such as raised plates when the patch is applied to another trunk.
3. Crossfade 64 pixels of overlap on each axis and average each 2 × 2 block. Each source becomes a **224 × 224** tile. Lightly smooth the height and map its 0.5th through 99.5th percentiles to the stored height range.
4. Bake base color, roughness from the material texture’s green channel, and a fine-detail strength from the normal map’s sideways tilt. The shader uses that last value to vary fine bump shading. [Single-source baker](../tools/bake_bark.py)

## 3. Package three independent layers

Each source occupies a separate **224 × 224** layer. The packer stores the three layers consecutively for each channel in `assets/oak-height.js`. The renderer gives each distant layer its own repeating texture and mipmaps. Height weights select the material at each point on the tree. [Layer packer](../tools/combine_bark.py)

### Rebuild with the supplied files

Run this from the project root with Python, NumPy and Pillow. The arguments follow the input order in the table. Running the command replaces the generated game atlas.

```sh
python3 tools/combine_bark.py \
  "$HOME/Downloads/Meshy_AI_Ancient_Bark_Ridges_20261227_texture.glb" \
  "$HOME/Desktop/Meshy_AI_Rugged_Tree_Bark_20261227_texture.glb" \
  "$HOME/Desktop/Meshy_AI_Ancient_Bark_Texture_20261227_texture.glb"
```

## 4. Turn the atlas into climbable bark

- **Branch alignment.** `oak-surface.js` measures distance along each Blender-exported centerline and uses a repeating angle around the limb. Groove direction follows the trunk, roots and branches. At a bend or fork, each segment within 3.5 game units of the nearest segment’s surface distance contributes a smoothly weighted projection. This keeps height, color and roughness continuous where the nearest segment changes. A wrapped three-tap filter in each texture direction suppresses single-texel height spikes before displacement. The bark projection uses a stable radial reference per limb and can stretch around sharp bends or strongly tapered tips.
- **Geometry.** Each source patch spans a nominal 40 cm along the limb, with smoothly warped coordinates to vary the grain. Bark relief combines the baked grooves with broader procedural variation. The reference contributes up to 20.75 mm of relief throughout mature wood. Forking channels add up to 23 mm of additional relief, with raised crossings and smoother twig tips. Steep uphill faces slow or block forward travel. Players can turn along a channel, retreat or look for a crossing. Incomplete footholds are intentional on difficult terrain.
- **Plates.** Between two gutters, `sampleLimb` names each ridge and cuts it into plates about 8 cm long with staggered cross-breaks. About 85% also split lengthwise. Cracks reach up to 11.5 mm deep. Each plate sits at its own height and lifts at one end, like a loose shingle. These offsets fade to zero inside cracks and gutters, so the height never jumps. Scanned ridge tops are partly leveled and gutter walls are steeper. The `PLATE` values in `oak-surface.js` set all of this. Changing them changes climbing as well as the look.
- **Tapering limbs.** A limb keeps the same number of ridges along its length, so ridges narrow as it tapers. Below 80% of their usual width, relief gets shallower in proportion. Without this, thin root tips turn spiky and feet miss the drawn bark. Shading still uses the full profile, so furrows stay dark.
- **Starting point.** `spawn` in `oak-surface.js` follows the first exposed root down to where its top is 20 cm above the soil. It faces an open line through the plates, so holding W reaches the trunk. After changing the bark, run `node test-oak.cjs`. If the climb now meets a wall, adjust the 1° offset in `spawn`. The soil height is `soil`, and the beetle stops before walking down into it.
- **Footholds.** `oak-relief.js` and the gait solver call the same height sampler on the underlying wood surface. The mesh raises bark along the local wood normal, so the solver searches for the wood point whose raised bark lies under the foot. The typical gap between feet and drawn bark is under 0.2 mm at the root, branch and trunk checkpoints. The render worker builds three local meshes at 2, 6.75 and 22.5 mm grid spacing. Their half-widths are 35.2 cm, 1.08 m and 3.24 m. Each patch starts tapering at 76% of its half-width and requests a replacement when the beetle is over 40 grid cells from its center. The replacement leads measured travel by up to one second, capped at 20 cells. The current mesh stays visible while the worker builds its replacement during ordinary movement. The coarse meshes sit beneath the detailed ones to hide the edges.
- **Shading.** Close-range meshes carry the projected color and roughness, with a procedural moss blend. At load time, each height tile also yields an ambient occlusion tile. The sampler estimates how much nearby ridges obstruct the sky in eight directions at three distances, wrapping at tile edges. Both near and distant wood sample this channel with the same elevation weights as their other maps. The shader uses it to darken indirect diffuse light in crevices. Whole-tree wood keeps the cheaper triplanar shading in `oak-view.js`.
- **Close-up crust.** `bark-detail.js` adds what the 2 mm mesh cannot hold: flakes, grit, hairline cracks and pale lichen. It generates one seamless 1024 × 1024 tile at load, about 0.1 mm per texel over 10 cm. The tile stores surface slope, height and lichen cover. The climbing shader samples it at two scales, 10 cm and 34 cm, and mipmaps fade it with distance. It changes shading only, so footholds and collision stay the same.
- **Limb-aligned texture.** `limbPoint` in `oak-surface.js` gives each mesh vertex a position on a straightened copy of its limb: two side offsets and the distance along it. The shader projects the crust and fine wood grain along those three axes, so cracks cross the branch and grain runs along it, with no seam around the back. Within 3.5 game units of a tie between two limbs, the texture blends to world axes. It is fully on world axes where the closest limb changes, which hides the jump.
- **Furrow contrast.** Each vertex also carries its relief, from about 0.5 in furrows to 1.8 on ridge tops. The shader darkens furrows to 20% of their color, brightens crests by up to 35% and keeps lichen on exposed bark.
- **Tuning the close-up look.** The `amount` array at the top of `bark-detail.js` sets bump depth, lichen cover, crack darkness and furrow contrast. Zero turns an effect off. Keep bump depth near 0.5. At 1.0, slanting light smears the bumps into parallel wrinkles that look like stretched texture.

## 5. Bark variation by elevation

Each stage of the climb has a dominant source. Two slow horizontal waves offset the local transition height by up to 0.85 m to soften the contour around the oak.

| Height above ground | Dominant source | What the player encounters |
|---|---|---|
| Roots and lower trunk, 0–10 m | Ancient Bark Ridges | Deep branching gutters around raised plates. The player can follow a channel and look for a crossing. |
| Middle trunk, 10–35 m | Rugged Tree Bark | Irregular plates and cross-cracks offer more opportunities to turn across the grain. |
| Upper trunk and crown, 35–50 m | Ancient Bark Texture | Finer relief on slender branches. Large forks retain deeper channels. |

**Blend across each boundary over 5 m.** From 7.5 to 12.5 m, gradually replace Ancient Bark Ridges with Rugged Tree Bark. From 32.5 to 37.5 m, transition from Rugged Tree Bark to Ancient Bark Texture. At 10 m and 35 m, the adjacent sources contribute equally at that local elevation.

**Future refinement for thin limbs.** At the same elevation, bias a slender offshoot toward Ancient Bark Texture and taper its displacement. Keep more of the coarse ridged pattern and deeper gutters on the thick parent limb. Blend through the fork as the supporting limb changes. Tune this effect by comparing the parent and offshoot from beetle height.

**Next refinements for close-up bark.** These are not built yet, in suggested order:

1. Add a mesh patch of about 1 mm around the beetle if plate edges still look soft in outline.
2. Vary the crust by height, with more moss and damp bark near the roots and more lichen higher up.

### Maintenance and playtest

1. Retain the three tile sets separately at bake time so the game can choose each source’s contribution at a particular point on the tree.
2. Calculate three weights from world height and local limb radius. Normalize their sum to one and use the same mix for displacement, color, roughness and fine detail. Feed the blended displacement to both the climbing mesh and the foot solver. Apply the same material mix to distant wood.
3. Walk through both transition ranges and across a thick-to-thin fork. Check that color changes gradually, grooves taper continuously, and feet follow the visible ledges. Preserve steep walls and occasional unreachable footholds as route choices.

## Bark photo references

The three reference views show long furrows with short diagonal fractures across the ridges. The climbing mesh uses staggered cross-breaks between plates, with neighboring ridges breaking at different heights. The cross-breaks are roughly 5–11.5 mm deep. These are artistic dimensions inferred from the images. The three GLBs supply the base relief and color.

## Verify and tune

Run `node test-oak.cjs` for both beetles at the root and checkpoints, `node test-relief.cjs` for mesh edge continuity at each resolution, `node test.cjs` for the gait checks, and `node test-trunk.cjs` for laps around the trunk. The lap test currently fails: the stag beetle stops after about 3° around the middle trunk. This began with the fuller oak, before the close-up shading. Steep groove walls pass the mesh check. Only a tear in the height or a triangle joining distant cells fails it. In the game, press **T**, then **2** for the lower branch or **3** for the middle trunk. Use **F** to show the feet while crossing grooves. Increase the relief a little at a time and rerun the root-to-trunk test.

The height field represents one outer surface per sample. True overhangs and undercuts require a separate 3D mesh with collision. To add those to a showcase section, retain the gutter walls in Blender, export a simplified mesh alongside the display mesh, and feed that collision surface into foot placement for the same section.
