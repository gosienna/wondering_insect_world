# wondering_insect_world

## Morning dew

Open index.html in a desktop WebGL browser. Three.js r160 is bundled under vendor with its MIT license. No build or network required.

Sand opens by default. Use the Habitat menu to switch between Sand and Tree bark. Switching restarts the dew trail.

Follow the camera-relative directions to collect five drops in order. Hold W to turn and walk toward the center of the view. Tap E to sprint forward at twice the usual pace for 0.6 seconds. S cancels the sprint. Drag while walking to steer, or drag while stopped to look around. S backs up, A/D turn and scrolling zooms. R resets the trail and camera.

For contact inspection press F and Space, then drag to a side view. Cyan dots should stay fixed on the ground while amber dots indicate the next footholds. Space toggles 22% speed. Sand ripples and bark furrows share their geometry with the foot contact solver. Fine surface grain is visual only.

Run `node test.cjs` to check tripod support, terrain clearance, rigid segment lengths and settling across twelve starting headings on each terrain. See PLAN.md for design and future steps. gait.js owns simulation and world.js handles rendering and input.
