Body figure renders in public/body come from the MakeHuman base mesh, released CC0 by the MakeHuman team.

1. Download base.obj and the macrodetails targets from github.com/makehumancommunity/makehuman (makehuman/data) into ../mh
2. npm i three sharp in this folder
3. node geo.mjs male 0.3 30 9 and node geo.mjs female 0.15 30 9 (sex, muscle, arm angle, smoothing passes)
4. node shoot.cjs with a job list, then crop and convert to webp with sharp
