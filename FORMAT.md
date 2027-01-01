# Dancer files

There is no single open standard for dance. Dancer therefore uses two formats:

- **`.dancer.json`** is Dancer's own format. It keeps everything, so a move or dance that is shared can be opened and changed.
- **`.bvh`** is a plain motion file that Blender, Maya, Unreal, Unity and most other 3D tools read. Dancer writes and reads it.

## `.dancer.json`

```jsonc
{
  "format": "dancer", "v": 1,
  "moves": [{
    "format": "dancer-move", "v": 1, "id": "…", "name": "My Halo",
    "beats": 8,          // how long it is
    "perBeat": 12,       // frames for each beat, so a move fits any speed of music
    "joints": ["hips", "chest", "upper", "neck", "head", "face", "lS", "lE", "lH", …],
    "unit": "mm",
    "data": "…"          // base64 of 16-bit little-endian integers
  }],
  "dances": [{ "format": "dancer-dance", "v": 1, "turns": [{ "move": "<id or built-in name>", "flip": false }], … }]
}
```

`data` holds `beats × perBeat + 1` frames. A frame is x, y, z for each joint in the order of `joints`: x to the right of the
screen, y up from the floor, z towards the viewer, from the dancer's own spot. `l` and `r` are the left and right of the
**screen** (the dancer faces you). S is shoulder, E elbow, H hand, T hip joint, K knee, F ankle, O toe. `face` is the
direction the face looks in, not a place.

## `.bvh`

Centimetres, y up, facing +z, 30 frames a second, joint names as in Mixamo (`LeftArm` is the dancer's own left).
BVH holds no beats, so an opened file is cut into eights at the speed of the current dance.
