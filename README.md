# wondering_insect_world

## Morning dew

Open index.html in a desktop WebGL browser. Three.js r160 is bundled under vendor with its MIT license. No build is needed, and only online fights need a network.

Sand opens by default. Use the Habitat menu to switch between Sand and Tree bark. Switching restarts the dew trail.

Follow the camera-relative directions to collect five drops in order. Hold W to turn and walk toward the center of the view. Tap E to sprint forward at twice the usual pace for 0.6 seconds. S cancels the sprint. Drag while walking to steer, or drag while stopped to look around. S backs up, A/D turn and scrolling zooms. R resets the trail and camera.

Hold the up or down arrow to raise or lower the head, and left or right to turn it. The prothorax pitches with the head, and both return to rest on release. For the stag beetle, hold Q to open the jaws or C to close them. The angle limits are at the top of neck.js. Lowering stops where the head would touch the ground.

For contact inspection press F and Space, then drag to a side view. Cyan dots should stay fixed on the ground while amber dots indicate the next footholds. Space toggles 22% speed. Sand ripples and bark furrows share their geometry with the foot contact solver. Fine surface grain is visual only.

Run `node test.cjs` to check tripod support, terrain clearance, rigid segment lengths and settling across twelve starting headings on each terrain. See PLAN.md for design and future steps. gait.js owns simulation and world.js handles rendering and input.

## Beetle fight

Open fight.html, or follow the link under the title of the walking scene. You fight a computer beetle of the other species on tree bark, and whoever is pushed out of the ring loses the round. W pushes toward the center of the view. Hold the left mouse button to charge up: the body rocks back over its feet while strength builds. Release it to swing forward into the charge. More strength makes the swing bigger and the charge longer and harder, but the hold breaks after 1.2 seconds and loses it all. Hold the right mouse button to hold ground: the beetle drops low, pulls its legs in and cannot walk or turn, but a full charge barely moves it. Holding lasts up to 3 seconds and then needs 3 seconds before the next one. Press Space to dash about half a body length: forward, or in the direction of W, A, S or D. Storing a charge lowers the grip to 0.8, so a beetle is easiest to push then. The computer uses all three moves, and a bar over each beetle shows its stored strength. Dragging with any mouse button turns the camera, so you can aim while charging. T toggles slow motion. The head and jaw keys work as in the walking scene. F shows the contact shapes.

### Playing a friend online

Choose Play a friend online, then send the link or the room code to the other player. The room creator picks the beetles and can restart. The guest gets the other species. Slow motion is off online, and the fight waits when either window is hidden. Both players need the same version of the page, served from an address they can both open.

The two browsers connect directly over WebRTC. PeerJS 1.5.5, bundled under vendor with its MIT license, introduces them through its free public server. The room creator's browser runs the fight; the guest sends its controls and draws the snapshots it gets back about 50 ms late, so it feels a slight delay. There is no relay server, so some strict networks cannot connect. One can be added in peerOptions in online.js.

sync.js holds the messages, online.js the connection. Raise syncVersion in sync.js whenever the messages or fight rules change. Run `node test-sync.cjs` to check the messages.

### Files and tests

contact.js attaches capsules to the shell's joints and finds overlaps between the two beetles. duel.js holds the pushing, the ring and the computer opponent, with the numbers to tune at the top. fight.js draws the scene. Legs do not collide, and beetles cannot yet lift, grip or flip each other. Run `node test-duel.cjs` to check contacts, pushing and whole simulated fights.
