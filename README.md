# Hex Trainer

A home training game for older adults, made for UIC SHARP.

Light-up hexagon tiles go on the floor, a table or a wall. A sleeve on the knee or elbow adds resistance. Hit the tiles quickly and the band tightens; slow down and it eases off.

**Play it:** https://s1g6r.github.io/hex-trainer/

## Where it stands

The games, levels, scoring and saved progress work. The tiles and sleeve are simulated on screen until the real ones are built. In `app.js`, `Device` is the one place that talks to hardware: replace `send()` with a Bluetooth write and call `receive()` when a tile or the sleeve reports something.

## Games

| Game | Trains |
|---|---|
| Catch | Balance and quick reactions |
| Lift | Strength and control |
| Power | Strength and speed together, with resistance that changes as you play |
| Repeat | Memory while you move |
| Choose | Thinking before you step |

The band is only worn sitting down.

## Files

- `core.js`: game rules, difficulty and levels
- `room.js`: the 3D room, tiles, person and sleeve
- `app.js`: screens, sound, saving and the device link
- `test.js`: run `node test.js` to check the rules

No build step. Serve the folder (`python3 -m http.server`) and open it.
