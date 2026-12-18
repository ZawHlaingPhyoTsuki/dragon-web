# Above the Forgotten Kingdom

Double-click **[Play.cmd](Play.cmd)** on Windows 11. When the leaves start moving, press **Space** to leap. **W / S** climbs and dives, **A / D** banks. You can also hold the **left mouse button** and drag to fly. Press **H** for controls and preferences.

For a gentle first flight, turn on **G** at the cliff, tap **Space** and let go. Follow six wind bells through the valley. Each one plays a different note as you cross it. You can steer away whenever you like. There is no timer. **F** starts the separate 43-second guided ride, which you can take over in flight.

## Flying the Reedcrown

| Action | Keyboard and mouse | XInput controller |
| --- | --- | --- |
| Leap, then beat your wings | Space | A |
| Bank and turn | A / D or ← / → | Left stick left / right |
| Climb / dive | W / S or ↑ / ↓ | Left stick up / down |
| Steer and pitch together | Hold left mouse and drag from the point you pressed | Left stick |
| Accelerate / slow down | Shift / Ctrl | Right / left trigger |
| Look around in free flight | Hold right mouse and drag, or hold Q / E | Right stick |
| Adjust chase distance | Mouse wheel | — |
| Start the guide / take over | F | Y |
| Return to the cliff / skip the approach | R | X |
| Show controls / resume | H | View or Back |
| Pause / resume | P | Menu or Start |
| Mute | M | — |
| Switch window / borderless | F11 | — |
| Close the overlay, then exit | Esc | — |

The cliff prompts, preferences and Resume prompt are clickable. The game searches all four XInput slots and uses the first connected controller. B dismisses the controls or pause screen. If you switch away from the game in flight, press P to continue when you come back.

### Preferences

Press the key or use the D-pad. You can also click the corresponding row on the **H** screen. The game saves these four settings in `work/flight.cfg`.

| Default | Change it | What it does |
| --- | --- | --- |
| Wind assist off | **G** or D-pad left | Near the gold trail, ease off the controls and the dragon trims its speed, heading and height to follow the route. Turn or climb to leave the trail. |
| Cinematic camera | **C** or D-pad right | Steady camera keeps the horizon level, softens the chase response, reduces zoom changes and disables live motion blur. |
| Normal pitch | **I** or D-pad up | Reverse vertical steering and the vertical look controls. |
| High graphics | **U** or D-pad down | Switch between High and Ultra. Both render the scene at native 1920 × 1080. Ultra adds finer distant trees, more detailed atmospheric lighting and full-size reflections. |

### Getting the feel of flight

- **Glide.** The launch carries you into a dive. Let go to level out. Dive to gather speed, then pull up using W. Tap Space to drive a wingbeat or hold it to climb with more power.
- **Turn.** Ease off Shift and touch Ctrl to tighten a bank. The dragon tucks the inside wing beside a wall. Hold the right mouse button to look past the shoulder. Release to centre the view.
- **Find the six bells.** Aim through the lanterns at Sunweave Meadow. Follow the red gates through the Vermilion Wood and the Last Orchard. Fly past the falls to the Veil of Rain and the Hanging Path. Climb through the last ring into the Sea of Clouds. In free flight, a brief caption names each discovery.
- **Take the guide.** Start F with the controls released. A steering input, throttle, brake or wingbeat hands the ride back to you. The camera eases from the directed view into the chase. The guide ends in free flight above the kingdom.
- **Come home.** R takes you through a brief bank of mist to the final approach. The dragon flares, settles and folds its wings at the ledge. A second R skips the landing. Starting a new run resets the bells.

Even with wind assist off, the dragon anticipates rising ground and obstacles. The camera checks the path to the rider, looks ahead around turns and makes intervening objects fade. The world uses simplified collision shapes for trees, gates and buildings. A tip can still brush leaves or a roof in a very tight gap.

## The film

The separate film follows one uninterrupted flight with music and environmental sound. Press F in the game for the same route, animation and camera. The movie samples motion and light 16 times at native resolution per frame. Live play reuses information from the previous view, updates distant shadows less often and uses a lighter cloud pass. The window scales to the display.

| Time | Landmark |
| --- | --- |
| 0–4 s | Wind on the ledge, wings unfolding and leap |
| 4–9 s | Dive past the roofs and pull out over the valley |
| 9–13 s | Golden grass and the first red gate |
| 13–19 s | Turns beneath the maple crowns |
| 19–27 s | The river, falling water and basalt arches |
| 27–35 s | Climb into the cloud bank and break into sunlight |
| 35–43 s | High temples, distant peaks and a widening view of the kingdom |

This portable game includes the source, shaders, score, loading art and tools for making your own copy of the film. The rendered movies, PNG stills, raw frame packs, comparisons and backup are in the full project. The local [capture checkpoint](RESUME.md) will track any movie you render here.

## How it was made

- **Flight and camera.** `src/Flight.cs` and `Steering.cs` advance flight in steps of at most 1/120 s. Pitch trades height for speed. Throttle, braking, roll and wing pressure build and decay independently. The wind assist follows the curves in `Journey.cs`. `Framing.cs` checks points on the bent wing spars, moves the camera back for a wide pose and limits sudden changes in angle and field of view.
- **Creature.** `Wyrm.cs`, `Muzzle.cs` and `Regalia.cs` form the Reedcrown's spine, overlapping scales, forked antlers, four feet, cheek plumes, tail vanes, saddle and little hooded rider. Articulated digits draw the membrane into folds on each stroke. Wingbeats respond to lift, speed and bank. The neck leads the turn and the tail trails it. The rider remains the only person in the world.
- **Landscape.** The terrain combines a sculpted route with mountain ridges, broken rock, depressions and a river channel. Separate generators place the empty settlements, shrines, paths, suspended bridge, lanterns, maple groves and birds. The hills hold over 250,000 distant trees. Grass bends into gusts and a double wake. Seeds and leaves follow time and position so they repeat after resuming a capture.
- **Light and materials.** `Painter.cs` drives the Direct3D 11 renderer. The HLSL shaders sample cloud volumes, cast shafts through mist, break up reflected scenery with currents and foam, and simulate light through veined wing membranes. The final passes combine bloom, colour grading, a light depth-of-field effect in the cinematics and temporal anti-aliasing in play. The High preset uses a 960 × 540 reflection pass. Ultra uses 1920 × 1080. Both use a 960 × 540 cloud buffer in real time. The movie uses native-size cloud and reflection buffers.
- **Music.** *Where the River Rises* is an original 16-bar piece for synthesized strings, flute, plucked notes and drums. `Score.cs` generates both 48 kHz stereo tracks. `data/Journey.wav` contains the complete film and guided ride mix. Free flight combines `data/Music.wav` with wingbeats, stereo wind, the rush of skimming the ground, leaves, water and wind bells in `Audio.cs`.

## Running and rebuilding

Use a writable local folder on 64-bit Windows 11 with Direct3D 11, the .NET Framework, Windows PowerShell and standard Windows media components. The included executable is ready to run. No downloads, sign-in or installer are needed. Keep the adjacent `shaders` and `data` folders with it. See [CREDITS.md](CREDITS.md) for platform dependencies.

Close the game and any capture in this folder before rebuilding. Run these lines **in Command Prompt from the project folder**, one at a time. The `start` commands wait for the Windows executable to finish.

```bat
call Build.cmd
start "" /wait Kingdom.exe score
Play.cmd
```

`Build.ps1` compiles `src\*.cs` locally with the Windows C# compiler. HLSL is compiled when the renderer starts. Temporary build files stay in `tmp`. Regenerating the music is optional unless you change the score or remove the audio. After editing terrain generation, increment `CacheVersion` in `Land.cs` to rebuild the local cache.

The loading screen uses `data/Cliff.png`, a copy of the first selected still. To regenerate it, run `start "" /wait Kingdom.exe preview opening 16 0.1` and copy `review\opening-0006.png` to `data\Cliff.png`. If the file is missing, the title and loading bar appear on a dark background. The ledge comes alive when the 3D world is ready.

### Rebuild or resume the movie

Use one renderer at a time. Close the game first and leave about 10 GB free for the frame packs, master and checks. Use the same build and artwork that produced any existing packs. To render new art, first put the old `frames` directory aside and use an empty one, or work from a fresh copy of the game. Keep `RESUME.md` in the project root.

```bat
start "" /wait Kingdom.exe budget
start "" /wait Kingdom.exe status
start "" /wait Kingdom.exe capture
start "" /wait Kingdom.exe encode
start "" /wait Kingdom.exe verify
```

1. `capture` writes 2,580 native 1920 × 1080 frames at fixed 1/60 s intervals. Each of 43 one-second NV12 packs holds 60 frames of 3,110,400 bytes each. The complete packs occupy 8,024,832,000 bytes. They are optional for play and useful for re-encoding or checking against the source.
2. To stop at a frame boundary, create an empty file named `work\pause.capture`. Wait for the renderer to exit. Remove that marker before resuming. For a small batch use `capture 60`. The next run finds the first incomplete frame from the pack lengths, discards any partial trailing frame there and resumes. `status` prints the next zero-based index when run with a console output stream. You can also read it in `RESUME.md`. The checkpoint is written to `RESUME.md` after each frame is flushed.
3. `encode` reads the complete packs and `data\Journey.wav`. Windows Media Foundation writes H.264 High with a 150 Mb/s target and 192 kb/s stereo AAC. A temporary file in `work` replaces the root MP4 only after encoding finishes.
4. `verify` inspects the MP4 sample tables and decodes picture and sound. See the report and checksum in `work\verify.txt` and the decoded contact sheet in `review\verification.png`. When the packs are present it also compares sampled luma against the original frames.

To make quarter-second review sheets on the CPU from complete frame packs, run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\Review.ps1` in the project root. It writes `review\v2\capture-*.png`, skips sheets already made, and updates the luma measurements in `work\raw-review.csv`. After changing the art, put the old sheets aside before making new ones.

### Performance and diagnostics

The game targets 60 fps. **High** is the recommended starting preset. It draws close branches first to avoid shading hidden leaves. The frame limiter reads GPU timing, the game's measured 3D use and machine-wide 3D load. Background rendering can slow or briefly pause the game. The movie always advances at 1/60 s per frame regardless of capture speed. Leave at least 6.2 GiB of system memory available on startup. The renderer logs the Windows GPU engine counters, dedicated memory and available RAM to `work/gpu.csv`. It waits at 70% measured total 3D load or less than 5.25 GiB free memory, and stops if the app uses over 7.85 GiB of video memory. Other programs can change the load between samples. If the machine is unusually hot or noisy, pause capture or exit the game.

An optional number in `work/ceiling.txt` gives diagnostics and captures a lower duty limit in percent. It does not change play or the quality of any frame. The offline renderer rechecks the file every four seconds. Keep the limit low if other render jobs are active. The controller treats failed counter reads as busy. Live play also checks pairs of consecutive slow GPU frames to respond before a new counter sample is available.

For diagnostics use `start "" /wait Kingdom.exe window-test` from Command Prompt and replace `window-test` with the desired command below. The game uses a Windows executable, so printed statistics require a redirected output stream. Results also go into the indicated folders. A failed command saves its exception to `work/error.log`.

| Command | Checks |
| --- | --- |
| `window-test` | Hidden presentation window, title, synthetic mouse, keyboard and controller input, settings, swap chain and window toggle |
| `trial` | Simulated keyboard and analogue inputs, transitions, gates and chase view in `review/control-*.png` |
| `ride-world` | Assisted routes, perch, hard turns and full world collisions with reports in `work` |
| `span` | Wing and tail clearance along the guided flight |
| `audit 8` | Visibility of the dragon on every eighth guided frame. Use 1 to test every frame. |
| `pace high` or `pace ultra` | Short timed samples of the live pipeline and PNGs in `review/v2`. A diagnostic cap or another renderer will lower measured fps. |
| `pace high ride` | 28 seconds flying the assisted route with steering and speed inputs, wall-clock timing, virtual sound and a hidden presentation window. See `work/pace-high-ride.csv`. |
| `pace high lap` | Timed guided lap on the wall clock in a hidden presentation window. Excludes the first 14 frames. See `work/pace-high-lap.csv`. |
| `preview myshot 16 10.78 17.36 42.97` | Three specific times in seconds, rendered into `review`. Use a different name for each comparison. |
