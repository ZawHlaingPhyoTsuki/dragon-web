# Above the Forgotten Kingdom · second edition

## Local film progress

<!-- live -->

This portable game copy starts without raw packs. A fresh capture begins at frame 0 of 2,580. The renderer updates this section after every flushed frame.

<!-- /live -->

## Run or rebuild

Double-click Play.cmd. Space launches the dragon. G turns on wind assist, C steadies the camera, I inverts pitch and U changes the quality preset. F starts the 43-second guide. H shows the controls and preferences. The executable, game code, HLSL, score and sound are included. The folder does not need an installer. To rebuild it, run Build.cmd. All commands start in this folder.

See [README.md](README.md) for the full input list and the sequence of movie commands. Run Kingdom.exe status for the next zero-based index. Kingdom.exe capture resumes the first incomplete pack, then Kingdom.exe encode and Kingdom.exe verify make and check the film. Keep this file in the project root. Keep the same graphics code between chunks. The raw packs require 8.03 GB. To pause cleanly create work/pause.capture and let the renderer finish the current frame. Remove it before resuming.
