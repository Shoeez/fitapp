Body figure renders in public/body come from the MakeHuman base mesh, released CC0 by the MakeHuman team.

1. From github.com/makehumancommunity/makehuman (makehuman/data) download into ../mh
   - 3dobjs/base.obj
   - targets/macrodetails (universal and gender targets, plus height)
   - rigs/default.mhskel and rigs/default_weights.mhw
2. npm i three sharp playwright in this folder
3. Build posed geometry per sex and body size
   node geo.mjs '{"sex":"male","muscle":0.3,"weight":-0.4,"out":"g-male--0.4.json"}'
   weight runs -0.4, 0, 0.5, 1 for levels 0 to 3
4. node shoot.cjs jobs.json renders each glow and silver pass at 800x1760
5. Crop left 80 width 640, resize to 320x880 and write public/body/{sex}-{level}-{glow|silver}.webp

The pose is real skinning. geo.mjs reads the default rig and its vertex weights, rotates
shoulders, upper arms, elbows and legs about their joints with linear blend skinning,
then runs Taubin smoothing. Arms sit at 37 degrees with a slight elbow bend and finger curl.
