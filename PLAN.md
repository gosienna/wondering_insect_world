# Beetle locomotion plan

1. Build a repeatable ground test. Render a triangulated slope with ridges and shallow hollows. Sample those same triangles for contact, so a foot cannot land on an invisible approximation.
2. Fit the chassis to the ground at four points. Smooth pitch and roll. Keep planted feet fixed in world space even as the beetle turns. Predict the next foothold using forward and angular velocity.
3. Alternate two tripods (front and rear on one side, middle on the other). Trigger steps from positional error, freeze each destination at liftoff, check clearance along the arc and settle with zero endpoint velocity. Finish the last step after stopping.
4. Solve the knee analytically from hip, foot and two rigid lengths. Bias knees outward and up. Show targets, contacts and reach failures in a diagnostic view. Test starts, stops, reverse, turns and uneven ground with deterministic simulation.
5. Frame a jewel beetle against moss, clover, grass and pollen. Provide a close inspection camera and slow motion. Give the player a short trail of dew drops to find.
6. Next field tests: compare video of real beetles with slow-motion captures, tune stance width and timing, split off a flexible tarsus, then add obstacle sweeps and surface-normal probes for logs and walls. Require stable contacts on each test before extending to ceilings or flight.
