# Right hand and wrist demonstrations

`INNOVA-Movement-Atlas-Hand-Animations.blend` is an editable Blender 5.3 project built from this project's exported rig. It preserves the four body clips and adds nine right-hand and wrist clips:

- `Hand_OpenClose_R` - open the hand, make a fist, and release.
- `Finger_Sequence_R` - curl the fingers in sequence.
- `Finger_Isolation_R` - move one finger at a time.
- `Finger_Spread_R` - spread and close the fingers.
- `Index_Pointing_R` - point with the index finger.
- `Pinch_Grip_R` - bring the thumb and index together.
- `Thumb_Opposition_R` - move the thumb across the palm.
- `Wrist_Flexion_R` - flex and extend the wrist.
- `Wrist_Deviation_R` - move the wrist radially and ulnarly.

Open the Blender file, select `INNOVA_Movement_Rig`, and use the Action Editor to choose a demonstration. Run `extend_hand_animations.py` with Blender 5.3 to rebuild the nine hand and wrist actions and export the app-ready GLB. Every clip poses the same armature that skins the anatomy, so both bone and muscle meshes deform with the movement. The export script restores the app's bone/muscle node metadata from `anatomy-node-extras.json` after Blender writes the GLB. It also adds joint influences to the right lumbricals, interossei, thumb muscles and long finger tendons, which were previously anchored to the palm or wrist and stayed still during a finger curl.

The authored finger clips stay below common active flexion ranges: the finger MCP, PIP and DIP keyframes peak at 70, 94 and 72 degrees. Finger spread is limited to 12 degrees at each MCP. Wrist clips stay within 30 degrees of flexion or extension and 15 degrees of deviation. The animation curves use clamped handles to prevent interpolation overshoot. These are educational demonstrations and should receive Kinesiology review before clinical use.

This source starts from the app's current exported GLB. The authoritative anatomy package remains in the Musculoskeletal Project folder.
