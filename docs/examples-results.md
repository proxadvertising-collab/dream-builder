# Example prompts, end to end

Run against http://localhost:3210 on 2026-12-08T20:25:45.340Z.
Each STL was downloaded from /api/stl and re-checked: every edge shared by exactly two triangles, positive volume.

| # | Prompt | Result | Print parts (size mm, watertight) | Buy items | Time |
|---|---|---|---|---|---|
| 1 | A box for my Raspberry Pi 4 with a lid, screw posts and two cable holes on the back | ok: Raspberry Pi 4 box | 1x Box base (99.8x70.8x32, yes, 107 KB)<br>1x Lid (99.8x70.8x6, yes, 109 KB) | 5 | 69 ms |
| 2 | Project enclosure 120 x 80 x 40 mm with vents and a USB hole on the left | ok: Project box | 1x Box base (124.8x84.8x42, yes, 94 KB)<br>1x Lid (124.8x84.8x6, yes, 109 KB) | 4 | 76 ms |
| 3 | Waterproof-ish case for an Arduino Uno with one power cable hole | ok: Arduino Uno box | 1x Box base (82.8x67.8x30, yes, 85 KB)<br>1x Lid (82.8x67.8x6, yes, 109 KB) | 6 | 72 ms |
| 4 | A small box 60x40x25mm for an ESP32 sensor with a lid | ok: ESP32 board box | 1x Box base (64.8x44.8x27, yes, 85 KB)<br>1x Lid (64.8x44.8x6, yes, 109 KB) | 5 | 68 ms |
| 5 | Shelf bracket 150mm by 120mm, 30mm wide, strong with a gusset | ok: Shelf bracket | 1x Bracket with support rib (120x150x30, yes, 97 KB) | 2 | 8 ms |
| 6 | Wall mount for a 32mm broom handle | ok: Wall clip for a 32 mm broom handle | 1x Clip for 32 mm round item (65.4x36.9x20, yes, 52 KB) | 2 | 18 ms |
| 7 | L bracket 60 x 60 mm to join two boards at a right angle | ok: L bracket | 1x L bracket (60x60x25, yes, 25 KB) | 2 | 14 ms |
| 8 | A wall hook for headphones, 25mm wide | ok: Hook for headphones | 1x Wall hook (45x60x25, yes, 25 KB) | 2 | 14 ms |
| 9 | Drawer organizer for a drawer 300 x 400 mm, 50mm tall, 3 by 4 grid | ok: Drawer bins | 12x Bin (99.4x99.4x50, yes, 20 KB) | 1 | 7 ms |
| 10 | Bins for my desk drawer 200x150mm, 40mm deep, 2x3 | ok: Drawer bins | 6x Bin (99.4x49.4x40, yes, 20 KB) | 1 | 8 ms |
| 11 | Bookshelf speaker cabinet for a 4 inch driver, ported, make a pair | ok: 4 inch ported speaker pair | 2x Cabinet (back and sides) (128x159x137, yes, 126 KB)<br>2x Front baffle (128x159x10, yes, 156 KB) | 9 | 17 ms |
| 12 | Small sealed speaker box for a 3 inch full range driver | ok: 3 inch sealed speaker | 1x Cabinet (back and sides) (104x129x86, yes, 101 KB)<br>1x Front baffle (104x129x10, yes, 156 KB) | 9 | 81 ms |
| 13 | a vase for flowers | unsupported: We can't make decorative or sculpted shapes yet. Right now we build boxes and enclosures, mounts and brackets, drawer organizers and speaker cabinets. More kinds of objects are coming soon. | - | - | 3 ms |
| 14 | storage for my screws | closest: Drawer organizer tray | 1x Drawer tray, 2 x 2 grid (199x149x40, yes, 24 KB) | 1 | 11 ms |

Failures: 0
