# Gameplay

How climbing works in the game, the values behind it and the steps still to build. The [giant tree build plan](GIANT_TREE_BUILD_PLAN.md) covers the oak and its surroundings.

Climb the oak from an exposed root to the canopy. Ordinary bark is easy to climb. The challenge comes from choosing a route, crossing slippery bark, saving stamina and recovering from falls.

## Controls

| Input | Action |
| --- | --- |
| W | Turn toward the center of the view and walk |
| S | Back up |
| A / D | Step sideways |
| E | Sprint forward at twice the usual pace for 0.6 seconds. S cancels it. Costs stamina |
| Shift | Brace. Also helps catch the bark during a fall |
| Space | Let go and drop. Hold W as well to leap forward |
| Drag | Orbit, and steer while walking. Keep dragging up to look away from the bark |
| Scroll | Zoom |
| ↑ ↓ ← → | Raise, lower and turn the head |
| Q / C | Open and close the stag beetle's jaws |
| R | Return to the starting root |
| O | Pause and view the whole oak |
| T | Open the test locations |
| F / V | Show foot contacts / toggle 22% speed |

## Moving on bark

The beetle grips any climbable surface by itself, including undersides, and its body follows the wood under its feet. At least three feet stay planted while it walks. W follows the camera's direction along the surface.

### Bark as a maze

The main grooves run along each limb as walls about 4.5 cm deep, too steep to cross. Each has an opening about 20 cm long, roughly every 1.25 m, where the bark is level. Neighboring grooves open at different heights. A ridge enclosed by a forked groove always has an opening. Smaller cracks can be crossed.

Some bark also offers no landing spot for a foot. This is intentional, so the surface works like a maze to explore. Feet do not search for another spot.

## Grip and footing

The footing meter appears on wet bark, while bracing and whenever footing is not full. It drains when the bark offers less traction than the beetle needs. The beetle slips when it is empty.

| Surface | Traction | Effect |
| --- | ---: | --- |
| Rough bark | 1.00 | Holds everywhere, even at a sprint on an underside |
| Moss | 1.00 | Slows walking by up to half |
| Wet bark | 0.25 | Slippery. In a fissure the claws hook in and traction is about 0.63 |
| Thin, smooth branch | 0.55 | Starts below a radius of 14 cm and is complete at 6 cm |
| Thin branch among leaves | 0.40 | Leaf sprays themselves cannot be climbed |
| Any bark in heavy rain | × 0.60 | × 0.80 in a fissure. Shelters stay dry |
| Sticky sap | 1.00 | Holds the feet even in rain, but slows walking to 45% |

| What the beetle is doing | Traction needed |
| --- | ---: |
| Hanging on, on top of a limb | 0.12 |
| Hanging on, on a vertical trunk | 0.35 |
| Hanging on, on an underside | 0.57 |
| Walking | + 0.10 |
| Sprinting | + 0.30 |

- **Draining:** each second, footing falls by the missing traction. Standing still on a wet vertical trunk drains it too.
- **Recovering:** footing returns at 30% per second on bark that holds.
- **Bracing:** the beetle stops, lowers its body and plants all six feet. This adds 0.30 traction, and footing returns at 90% per second. Out of stamina, it adds 0.20 and footing returns at 30%, which is still enough to hold on in heavy rain on a wet vertical trunk.

Wet bark is dark and carries water beads. It runs down the trunk below nine of the forks.

## Stamina

The stamina meter appears whenever it is not full.

| Action | Change per second |
| --- | ---: |
| Sprinting | − 20% (12% for each press of E) |
| Bracing for longer than 2 seconds | − 5% |
| Pulling through sap | − 2% |
| Walking | 0 |
| Standing still on bark that holds | + 4% |
| Standing still in a shelter | + 15% |

- **Dew:** restores 35%. Drops sit beside every shelter and around the trunk, and gather again in the rain.
- **Acorns:** restore all stamina. Nine are lodged in the bark, and each comes back after five minutes.
- **Empty:** the beetle can still walk, brace weakly and rest. It can sprint again at 12%. Falling to the meadow returns it to shelter with at least 50%.

The beetle picks up dew or an acorn by walking onto it when stamina is below 98%.

## Weather

Weather repeats: about 110 seconds clear, 20 seconds of rising wind as a warning, then 60 seconds of rain.

- **Wind** tosses the outer and higher leaves and grows louder. It does not push the beetle.
- **Rain** dims the light, darkens the bark and makes it shine. Bark is fully soaked after 20 seconds and dries 40 seconds after the rain stops. Walking on open vertical bark stays safe. Sprinting there, or walking on an underside, drains footing.

The view of the whole oak pauses the weather along with the climb.

## Hazards

- **Sticky sap:** a shiny amber film at about 2.5, 10, 21 and 33 m. It slows the beetle, stops sprinting and costs stamina.
- **Rotten bark:** a pale, flaking patch at about 7, 17 and 31 m. It cracks and shakes under the beetle, then falls away after 7 seconds in total and causes a slip. Leaving early keeps what is left. The sound wood behind it holds afterward. R and the test stops restore it.

Each hazard has a way around it that the tests walk.

## Slips, drops and landings

- **Slip:** the beetle loses hold and slides or falls. After 0.4 seconds its legs reach for bark within about 5 cm, and its claws drag until it stops.
- **Drop:** Space springs the beetle off the bark. It falls freely and lands on whatever is below. Its legs reach for bark only once it has touched wood, or while Shift is held.
- **Landing:** a hard hit bounces and briefly stuns the beetle. Moss, leaves and bracing each raise the speed it can absorb. Leaves also slow the fall.
- **After a catch or landing:** footing starts at 60%.
- **Unrecovered fall:** reaching the meadow fades the view and returns the beetle to its last shelter.

## Shelters

The large hollow at about 5 m and the hollow knots at about 13, 25 and 35 m are shelters. Coming within 30 cm of the ledge below one makes it the place to return to. The beetle can also walk into the large hollow, and its whole chamber is dry. Until the first is found, that place is the starting root. R always returns to the root and keeps the shelter.

## Routes to try

| Test stop | Choice | Test result |
| --- | --- | --- |
| 8, wet shortcut | Climb straight up without bracing | Slips after about 25 seconds |
| 8, wet shortcut | Climb straight up and stop to brace | 56 seconds |
| 8, wet shortcut | Step aside onto dry bark | 62 seconds, footing stays full |
| 9, drop ledge | Press Space | Falls 2.5 m onto the bough below |
| 0, rotten bark | Walk straight over it | Crumbles after about 7 seconds on it |
| 0, rotten bark | Go around | 33 seconds, no slip |

The test menu can also start and stop the rain.

## Tuning

These values are first guesses to adjust by playing. One game unit is 2.5 cm.

| Value | Setting | Where |
| --- | --- | --- |
| Traction of each surface, moss pace | see above | `bark` in `climb-grip.js` |
| Traction needed to hang on | 0.12 to 0.57 | `Climb.hang` in `climb-grip.js` |
| Walking and sprinting load, brace bonus, drain and recovery | see above | `tick` in `climb-grip.js` |
| Fall gravity | 90 units/s² (2.25 m/s²) | `fly` in `climb-grip.js` |
| Top falling speed | 130 units/s (3.25 m/s) | `fly` in `climb-grip.js` |
| Hardest landing without a bounce | 45 units/s (1.1 m/s) | `fly` in `climb-grip.js` |
| Stamina costs and rest | see above | `tire` in `climb-grip.js` |
| Rain's effect on traction | × 0.60 | `bark` in `climb-grip.js` |
| Time before rotten bark crumbles | 7 seconds | `crumble` in `climb-grip.js` |
| Length of each kind of weather | 110, 20 and 60 seconds | `Weather.seconds` in `survival.js` |
| Places of sap, rot, dew and acorns | see above | `OakTrail` in `survival.js` |
| Depth, wall width and openings of the main grooves | 1.8 units deep, sides about 0.5 units wide | `GROOVE` in `oak-surface.js` |
| Place and size of wet seeps | below every other fork on the main stem | `seeps` in `oak-surface.js` |
| Shelter heights | 5, 13, 25 and 35 m | `hollows` in `survival.js` |
| Walking speed | 0.9 units/s (2.2 cm/s), 60% of that sideways | `Walker` in `gait.js` |

Run `node test-grip.cjs` after changing these. It plays the routes above, a fall to the meadow and a moss comparison with both beetles. `node test-survival.cjs` checks stamina, weather and a way around every hazard, then climbs from the root to the treetop with both beetles through changing weather. That climb runs as five legs between shelters, each starting with no stamina and ending in a rest. `route-finder.cjs` plans its routes over the real bark. `node test-climb.cjs` checks the climb from the root to an underside and back.

## Steps

The full climbing experience builds on the movement from phases 2 and 5 of the build plan. That plan placed this work after its phase 7 environment checks. P0 to P2 were built earlier.

### P0 — Core climbing and camera

- [x] Automatically grip climbable surfaces and move continuously from roots to trunk, across forks and onto branch undersides.
- [x] Project camera direction onto the local surface for W. Use S to reverse, A/D to move sideways and E for a short sprint. Allow mouse orbit and scroll zoom.
- [ ] Check each leg for reachable footholds. Keep at least three feet planted during normal tripod walking, reposition unstable feet and align the body with the surface.
  - Three planted feet and body alignment are checked by `test-climb.cjs`. A step shortens to stay within reach, and a standing beetle steps back toward its rest pose. Feet do not search for another landing spot, because missed footholds are part of the maze design described under [Bark as a maze](#bark-as-a-maze).
- [x] Smooth camera rotation across changes in slope. Allow a clear look down toward the forest floor without clipping through bark or flipping at overhangs.
- [x] Verify that both beetles can climb from the roots to an upside-down branch and return without losing contact or control.
  - `test-climb.cjs` makes this trip through a tight root crease, up the trunk, under the lowest bough and back. It steers around grooves too steep to cross. The upper fork between the four leaders is not on its route.

### P1 — Grip, recovery and route choice

- [x] Give rough bark and fissures strong grip. Slow movement on moss and reduce traction on wet bark, smooth branches and leaves.
  - Wet seeps run down the trunk below nine of its forks. Leaves only lower traction on thin limbs inside the crown, since the leaf sprays themselves cannot be climbed.
- [x] Hold Shift to brace with all six legs and improve recovery. Press Space to deliberately detach and drop.
  - Slow motion moved from Space to V.
- [x] After a slip, attempt to catch nearby bark or land on a lower branch. Let moss and leaves cushion falls. Return the player to the last discovered shelter after an unrecovered fall, using the tree base until the first shelter is found.
- [x] Create alternate routes across forks and fissures. Test a safe detour, a slippery shortcut and a deliberate drop to a lower branch.
  - `test-grip.cjs` plays all three at the lowest fork and between two side limbs. Test stops 8 and 9 start there. The amounts of grip, drain and gravity are first guesses to tune by playing.

### P2 — Survival and environmental challenges

- [x] Add stamina costs for sprinting and prolonged bracing. Let players recover by resting or finding food and dew.
- [x] Make rain reduce bark traction and wind move exposed leaves. Signal changing conditions through sound and visible movement.
- [x] Add sticky sap and crumbling rotten bark. Give players visible warning and a way around each hazard.
- [x] Play through the full ascent with both beetles. Check that players can reach shelter and recover even when stamina runs out.
  - Automated by `test-survival.cjs`. The amounts are first guesses, and nobody has played the whole climb by hand yet.
