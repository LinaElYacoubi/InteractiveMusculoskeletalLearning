# INNOVA Movement Atlas · 0.1

1. Extract the entire ZIP to a folder on a Windows x64 computer. Keep its files together.
2. Double-click **Start Movement Atlas.cmd**. A bundled Node runtime starts the local app and opens your browser at http://127.0.0.1:4185/.
3. Use **Stop Movement Atlas.cmd** when finished. This stops only a server started by the launcher.

No Node/npm installation, internet hosting, or Blender installation is required to use the web app. Use current Chrome or Edge with WebGL 2 support. Local narration needs an installed Windows speech voice. Files can be copied to the capsule computer as a complete folder.

Explore anatomy includes bones, muscles and combined layers; original-only coverage; structure search/selection; floating labels and automatic focus; narration voice/speed; and six synthetic demo animations (including left knee flexion and a two-knee squat). Use UHD display for the large portrait layout. If fullscreen is unavailable inside an embedded browser, open the app in desktop Chrome/Edge and use F11.

Movement lab includes opt-in camera preview, camera selection, local pose detection, neutral calibration and experimental live rig retargeting. Start the camera, prepare tracking, stand with the full body visible and arms relaxed, calibrate, then start live anatomy. Changing mirror mode needs recalibration. Stop releases the camera. No recording or video upload is implemented.

The first retargeter drives limb directions and a simplified torso lean. Live knees act as hinges limited to 0–140° of flexion (no backward or sideways bending), with extra smoothing on the legs. Both knee angles are shown. It does not track root translation, independent hand/foot orientation or fingers. It does not measure muscle activity or validated clinical joint motion. Source muscles remain incomplete; mirrored anatomy is labelled. The physical Bose VB1/ARHT capsule workflow and latency still need on-device verification with the teaching team.

Source modules, tests and architecture notes are in web-app/. The completed editable Blender asset package is maintained separately in the Musculoskeletal Project folder. This ZIP includes the rigged GLB required for playback, all browser dependencies and the Windows runtime.
=======
# InteractiveMusculoskeletalLearning
Interactive Musculoskeletal Learning Experience

