# Mycelium

## Veins

`mycelium_data.py` traces nine photographs of cord-forming fungi that grew out of a block
of wood over eight days: *Phanerochaete velutina*, *Phallus impudicus* and *Resinicium
bicolor*, three of each. It finds the bright cords, thins them to lines and follows them
back to the wood. One row is one vein: 32 headings relative to the cord it left, 32
widths, 32 places where others leave it, its length and its first width. 3,241 veins.

Source: M. Fricker, C. Aguilar-Trigueros, L. Boddy, M. Rillig, "Fungal Network Analysis -
Dataset", basidiomycota.zip, CC BY 4.0, https://doi.org/10.5281/zenodo.5725751.

`mycelium.py` trains a ParticleGAN (`unified_v21`, critic coupling off) on six of the
photographs. Each of 1,152 particles also has to redraw one traced vein, or the game
drifts away; what is drawn in the scene is always a blend of two neighbors. A sixth of
those veins chose the checkpoint. The last photograph of each fungus was kept for one test.

Mean distance of 14 measures (bends, straightness, widths, forks, length) from the
veins of the unseen photographs, in standard deviations; and the error of the
correlations between them:

| | distance | correlations |
| --- | --- | --- |
| network | 0.252 | 0.155 |
| correlated random walk with the turns, widths and forks of the same veins | 0.414 | 0.251 |
| the other real photographs | 0.097 | 0.064 |

So it is well ahead of the usual growth model and not yet as good as another photograph.
The walk is as good at the first heading and better at where along a vein the forks lie and
at how wide the widest one is. A generated vein is 0.83 times as far from the nearest training
vein as a real unseen one is: it varies what it saw more than it invents.

An evaluation of an unfinished checkpoint was started on the three sealed photographs while
the scene was wired up. Its result went unread and chose nothing.

The network has no say in where the first cords start and who arrives first at a place:
`src/radio/mycelium-grow.js` lets the veins take turns and fuse, and fills gaps. The
fine threads between them are agents on the graphics card with hand-written rules.

Slime mould recordings (K. and I. Harrington, doi 10.5281/zenodo.22868368, CC BY 4.0) were
tried and left out: at 0.085 mm a pixel, nearly no vein could be followed.

## Bones

All of them are animals. `mycelium_bones.py` turns 3D scans into height maps, seen from one
side: each is sunk to about its widest line, tall horns are bent down a little, and earth is
banked up where a height map cannot overhang. From https://zenodo.org/records/ (copies of
Objaverse / Sketchfab models):

| record | title | by | license |
| --- | --- | --- | --- |
| 10309125 | Saber-Toothed Tiger Skull (scan of a skull model) | jtredden | CC BY 4.0 |
| 10330172 | Cráneo de Drill, Mandrillus leucophaeus | MUVHN | CC BY 4.0 |
| 10262260 | Bison Skull | DLT-Lethbridge-College | CC BY 4.0 |
| 10269252 | Raven skull | uod_museums | CC0 |
| 10239664 | Cráneo Capra Pyrenaica | virtual3Dugr | CC BY 4.0 |
| 10302350 | Lebka koně - Horse skull | matousekfoto | CC BY 4.0 |
| 10286714 | Deer Mandible | msorrel | CC BY 4.0 |
| 10322255 | Antler 3D Scan | gomeasure3d | CC BY 4.0 |

An earlier version used scans of human skulls and bones, which appeared to be real remains.
They were taken out, with their height maps.
