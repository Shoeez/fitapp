# builds src/data/exercises.json and public/exercises/* from free-exercise-db
import json, os, subprocess, sys

SRC = sys.argv[1]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# id, category, sets, reps, rest seconds, mistakes
C = [
 ("Barbell_Bench_Press_-_Medium_Grip","chest",3,"6-10",120,["Bouncing the bar off your chest","Flaring elbows out to 90 degrees","Lifting your hips off the bench"]),
 ("Dumbbell_Bench_Press","chest",3,"8-12",90,["Letting the dumbbells drift too wide","Losing tension at the top","Arching your lower back excessively"]),
 ("Incline_Dumbbell_Press","chest",3,"8-12",90,["Setting the bench too steep","Pressing the weights forward instead of up","Rushing the lowering phase"]),
 ("Pushups","chest",3,"8-15",60,["Letting your hips sag","Flaring elbows straight out","Doing half reps"]),
 ("Dumbbell_Flyes","chest",3,"10-15",60,["Locking your elbows straight","Going too heavy","Dropping the weights too low"]),
 ("Cable_Crossover","chest",3,"12-15",60,["Using momentum","Bending the elbows too much","Shrugging your shoulders"]),
 ("Dumbbell_Floor_Press","chest",3,"8-12",90,["Slamming elbows into the floor","Letting wrists bend back"]),
 ("Bent_Over_Barbell_Row","back",3,"8-10",120,["Rounding your lower back","Standing too upright","Jerking the weight up"]),
 ("One-Arm_Dumbbell_Row","back",3,"10-12",60,["Twisting your torso","Pulling with the arm instead of the back","Shrugging toward the ear"]),
 ("Wide-Grip_Lat_Pulldown","back",3,"10-12",90,["Leaning far back","Pulling the bar behind your neck","Letting the bar fly up"]),
 ("Seated_Cable_Rows","back",3,"10-12",90,["Rocking your torso","Rounding your back at the start","Shrugging"]),
 ("Pullups","back",3,"5-10",120,["Kipping or swinging","Not reaching full extension","Craning the neck over the bar"]),
 ("Chin-Up","back",3,"5-10",120,["Swinging","Half reps at the bottom"]),
 ("Inverted_Row","back",3,"8-12",60,["Letting hips drop","Pulling the bar to your neck"]),
 ("Superman","back",3,"10-15",45,["Hyperextending the neck","Moving too fast"]),
 ("Dumbbell_Shoulder_Press","shoulders",3,"8-12",90,["Arching the lower back","Pressing the weights forward","Partial range of motion"]),
 ("Seated_Dumbbell_Press","shoulders",3,"8-12",90,["Bringing the weights too low too fast","Flaring the ribcage"]),
 ("Standing_Military_Press","shoulders",3,"6-10",120,["Leaning back to press","Not squeezing glutes","Bar path drifting forward"]),
 ("Side_Lateral_Raise","shoulders",3,"12-15",60,["Swinging the weights","Raising above shoulder height","Shrugging"]),
 ("Arnold_Dumbbell_Press","shoulders",3,"8-12",90,["Rushing the rotation","Arching the back"]),
 ("Face_Pull","shoulders",3,"12-15",60,["Using too much weight","Pulling to the chest instead of the face"]),
 ("Reverse_Flyes","shoulders",3,"12-15",60,["Using momentum","Squeezing shoulder blades too hard and shrugging"]),
 ("Dumbbell_Bicep_Curl","arms",3,"10-12",60,["Swinging the body","Moving the elbows forward","Dropping the weight fast"]),
 ("Hammer_Curls","arms",3,"10-12",60,["Swinging","Letting wrists bend"]),
 ("Barbell_Curl","arms",3,"8-12",60,["Leaning back","Partial reps"]),
 ("Triceps_Pushdown","arms",3,"10-15",60,["Elbows drifting forward","Leaning over the bar"]),
 ("Bench_Dips","arms",3,"10-15",60,["Going too deep and straining the shoulders","Hips drifting away from the bench"]),
 ("Dips_-_Triceps_Version","arms",3,"6-10",90,["Shrugging at the bottom","Partial reps"]),
 ("Lying_Triceps_Press","arms",3,"8-12",60,["Flaring the elbows","Moving the upper arms"]),
 ("Push-Ups_-_Close_Triceps_Position","arms",3,"8-12",60,["Hips sagging","Elbows flaring out"]),
 ("Barbell_Squat","legs",3,"6-10",150,["Knees caving in","Heels lifting","Rounding the lower back"]),
 ("Goblet_Squat","legs",3,"10-12",90,["Leaning far forward","Knees caving in","Not reaching depth"]),
 ("Bodyweight_Squat","legs",3,"12-20",60,["Heels lifting","Knees caving in","Rounding the back"]),
 ("Leg_Press","legs",3,"10-12",120,["Locking out the knees","Lower back lifting off the pad","Going too heavy with short reps"]),
 ("Romanian_Deadlift","legs",3,"8-10",120,["Rounding the back","Bending the knees too much","Bar drifting away from the legs"]),
 ("Stiff-Legged_Dumbbell_Deadlift","legs",3,"10-12",90,["Rounding the back","Looking up and straining the neck"]),
 ("Barbell_Deadlift","legs",3,"5",180,["Rounding the back","Bar away from the shins","Jerking the bar off the floor"]),
 ("Dumbbell_Lunges","legs",3,"10 each",90,["Front knee caving in","Short stride","Leaning forward"]),
 ("Bodyweight_Walking_Lunge","legs",3,"10 each",60,["Back knee slamming the floor","Torso leaning forward"]),
 ("Dumbbell_Step_Ups","legs",3,"10 each",60,["Pushing off the back foot","Box too high"]),
 ("Barbell_Hip_Thrust","legs",3,"8-12",90,["Arching the lower back at the top","Feet too far away"]),
 ("Butt_Lift_Bridge","legs",3,"12-15",45,["Pushing through toes","Overarching at the top"]),
 ("Glute_Kickback","legs",3,"12-15",45,["Arching the lower back","Swinging the leg"]),
 ("Leg_Extensions","legs",3,"12-15",60,["Kicking the weight up","Lifting hips off the seat"]),
 ("Lying_Leg_Curls","legs",3,"10-12",60,["Lifting the hips","Dropping the weight fast"]),
 ("Standing_Calf_Raises","legs",3,"12-15",45,["Bouncing","Partial range"]),
 ("Plank","core",3,"30-45s",45,["Hips sagging","Hips too high","Holding your breath"]),
 ("Side_Bridge","core",3,"20-30s",45,["Hips dropping","Rolling forward"]),
 ("Dead_Bug","core",3,"8 each",45,["Lower back lifting off the floor","Moving too fast"]),
 ("Crunches","core",3,"12-20",45,["Pulling on your neck","Using momentum"]),
 ("Air_Bike","core",3,"10 each",45,["Pulling the neck","Rushing"]),
 ("Flat_Bench_Lying_Leg_Raise","core",3,"10-15",45,["Arching the lower back","Swinging the legs"]),
 ("Russian_Twist","core",3,"10 each",45,["Rounding the back","Twisting only the arms"]),
 ("Mountain_Climbers","fullbody",3,"30s",45,["Hips too high","Bouncing on the toes"]),
 ("One-Arm_Kettlebell_Swings","fullbody",3,"10 each",60,["Squatting instead of hinging","Lifting with the arms","Rounding the back"]),
 ("Kettlebell_One-Legged_Deadlift","fullbody",3,"8 each",60,["Twisting the hips open","Rounding the back"]),
 ("Jumping_Jacks","cardio",3,"30-60s",30,["Landing stiff-legged"]),
 ("Rope_Jumping","cardio",3,"60s",45,["Jumping too high","Swinging from the shoulders"]),
 ("Walking_Treadmill","cardio",1,"20-30 min",0,["Holding the handrails","Overstriding"]),
 ("Bicycling_Stationary","cardio",1,"20-30 min",0,["Seat set too low","Rocking the hips"]),
 ("Rowing_Stationary","cardio",1,"10-20 min",0,["Pulling with the arms first","Rounding the back"]),
 ("Cat_Stretch","mobility",2,"8-10",0,["Moving too fast","Holding your breath"]),
 ("Childs_Pose","mobility",2,"30-60s",0,["Forcing the hips down"]),
 ("Hamstring_Stretch","mobility",2,"30s each",0,["Bouncing","Rounding the back"]),
 ("Kneeling_Hip_Flexor","mobility",2,"30s each",0,["Arching the lower back","Not squeezing the glute"]),
 ("Worlds_Greatest_Stretch","mobility",2,"5 each",0,["Rushing through positions"]),
 ("Spinal_Stretch","mobility",2,"30s",0,["Forcing the twist"]),
 ("Hip_Circles_prone","mobility",2,"10 each",0,["Moving the lower back instead of the hip"]),
 ("Split_Squat_with_Dumbbells","legs",3,"8-10 each",90,["Front knee caving in","Leaning far forward","Back foot too close"]),
 ("Dumbbell_Squat","legs",3,"10-12",90,["Heels lifting","Knees caving in","Rounding the back"]),
 ("Dumbbell_Rear_Lunge","legs",3,"10 each",60,["Front knee drifting in","Short step back"]),
 ("Single_Leg_Glute_Bridge","legs",3,"10 each",45,["Hips tilting to one side","Pushing through the toes"]),
 ("Step-up_with_Knee_Raise","legs",3,"10 each",45,["Pushing off the back foot","Leaning forward"]),
 ("Side_Leg_Raises","legs",3,"12-15 each",30,["Rolling the hips back","Swinging the leg"]),
 ("Freehand_Jump_Squat","legs",3,"10-12",60,["Landing with stiff knees","Knees caving in on landing"]),
 ("Seated_Calf_Raise","legs",3,"12-15",45,["Bouncing","Partial range"]),
 ("Good_Morning","legs",3,"8-10",90,["Rounding the back","Going too heavy"]),
 ("Thigh_Abductor","legs",3,"12-15",45,["Using momentum","Leaning forward"]),
 ("Thigh_Adductor","legs",3,"12-15",45,["Letting the weight slam back"]),
 ("Bent_Over_Two-Dumbbell_Row","back",3,"10-12",60,["Rounding the back","Standing too upright","Jerking the weights"]),
 ("Dumbbell_Incline_Row","back",3,"10-12",60,["Lifting the chest off the bench","Shrugging"]),
 ("Alternating_Renegade_Row","back",3,"8 each",60,["Twisting the hips","Feet too close together"]),
 ("Band_Pull_Apart","back",3,"15-20",30,["Shrugging","Bending the elbows"]),
 ("Straight-Arm_Pulldown","back",3,"12-15",60,["Bending the elbows","Leaning too far forward"]),
 ("Close-Grip_Front_Lat_Pulldown","back",3,"10-12",90,["Leaning far back","Using momentum"]),
 ("Hyperextensions_Back_Extensions","back",3,"12-15",60,["Over-arching at the top","Swinging up fast"]),
 ("Dumbbell_Shrug","back",3,"12-15",45,["Rolling the shoulders","Bending the elbows"]),
 ("Incline_Push-Up","chest",3,"10-15",60,["Hips sagging","Flaring elbows"]),
 ("Decline_Push-Up","chest",3,"8-12",60,["Hips piking up","Half reps"]),
 ("Push_Up_to_Side_Plank","chest",3,"6 each",60,["Hips dropping in the plank","Rushing the turn"]),
 ("Leverage_Chest_Press","chest",3,"10-12",90,["Seat set too high","Locking the elbows hard"]),
 ("Front_Dumbbell_Raise","shoulders",3,"10-12",60,["Swinging","Raising above eye level"]),
 ("Upright_Row_-_With_Bands","shoulders",3,"12-15",45,["Pulling above chest height","Wrists bending"]),
 ("Cable_Rope_Rear-Delt_Rows","shoulders",3,"12-15",60,["Shrugging","Using the arms only"]),
 ("Machine_Shoulder_Military_Press","shoulders",3,"10-12",90,["Arching the back","Partial reps"]),
 ("Concentration_Curls","arms",3,"10-12",45,["Swinging the shoulder","Partial reps"]),
 ("Incline_Dumbbell_Curl","arms",3,"10-12",60,["Elbows drifting forward","Going too heavy"]),
 ("Standing_Dumbbell_Triceps_Extension","arms",3,"10-12",60,["Elbows flaring wide","Arching the back"]),
 ("Tricep_Dumbbell_Kickback","arms",3,"12-15",45,["Upper arm dropping","Swinging the weight"]),
 ("Reverse_Crunch","core",3,"12-15",45,["Swinging the legs","Rushing the lowering"]),
 ("Cross-Body_Crunch","core",3,"10 each",45,["Pulling the neck","Elbow moving instead of the torso"]),
 ("Bent-Knee_Hip_Raise","core",3,"12-15",45,["Using momentum","Lower back arching"]),
 ("Dumbbell_Side_Bend","core",3,"12 each",45,["Leaning forward","Going too heavy"]),
 ("Ab_Roller","core",3,"6-10",60,["Lower back sagging","Rolling out too far too soon"]),
 ("Hanging_Leg_Raise","core",3,"8-12",60,["Swinging","Only lifting the knees a little"]),
 ("Cocoons","core",3,"10-15",45,["Pulling the neck","Arching the back"]),
 ("Pallof_Press","core",3,"10 each",45,["Rotating toward the cable","Standing too close"]),
 ("Knee_Tuck_Jump","cardio",3,"8-10",60,["Landing stiff","Rounding the back"]),
 ("Star_Jump","cardio",3,"10-12",45,["Landing on the heels"]),
 ("Scissors_Jump","cardio",3,"20s",45,["Short range","Landing heavy"]),
 ("Elliptical_Trainer","cardio",1,"20-30 min",0,["Leaning on the handles","Resistance too low"]),
 ("Stairmaster","cardio",1,"15-20 min",0,["Leaning on the rails","Taking tiny steps"]),
 ("Jogging_Treadmill","cardio",1,"20-30 min",0,["Overstriding","Holding the rails"]),
 ("Kettlebell_Sumo_High_Pull","fullbody",3,"10-12",60,["Pulling with the arms first","Rounding the back"]),
 ("Lower_Back_Curl","mobility",2,"8-10",0,["Forcing the stretch"]),
 ("Pelvic_Tilt_Into_Bridge","mobility",2,"10",0,["Lifting too fast"]),
 ("Side_Lying_Groin_Stretch","mobility",2,"30s each",0,["Bouncing"]),
 ("Toe_Touchers","mobility",2,"10",0,["Pulling on the neck"]),
]

DISPLAY = {"Pushups":"Push-Up","Barbell_Bench_Press_-_Medium_Grip":"Barbell Bench Press","Butt_Lift_Bridge":"Glute Bridge","Dips_-_Triceps_Version":"Triceps Dips","Push-Ups_-_Close_Triceps_Position":"Close-Grip Push-Up","Walking_Treadmill":"Treadmill Walk","Bicycling_Stationary":"Stationary Bike","Rowing_Stationary":"Rowing Machine","Hip_Circles_prone":"Hip Circles","Flat_Bench_Lying_Leg_Raise":"Lying Leg Raise","Air_Bike":"Bicycle Crunch","Pullups":"Pull-Up","Childs_Pose":"Child's Pose","Worlds_Greatest_Stretch":"World's Greatest Stretch","Kneeling_Hip_Flexor":"Kneeling Hip Flexor Stretch","Side_Bridge":"Side Plank","Kettlebell_One-Legged_Deadlift":"Single-Leg Kettlebell Deadlift","One-Arm_Kettlebell_Swings":"Kettlebell Swing","Wide-Grip_Lat_Pulldown":"Lat Pulldown","Seated_Cable_Rows":"Seated Cable Row","Hammer_Curls":"Hammer Curl","Dumbbell_Flyes":"Dumbbell Fly","Dumbbell_Lunges":"Dumbbell Lunge","Dumbbell_Step_Ups":"Dumbbell Step-Up","Leg_Extensions":"Leg Extension","Lying_Leg_Curls":"Lying Leg Curl","Standing_Calf_Raises":"Standing Calf Raise","Reverse_Flyes":"Reverse Dumbbell Fly","Crunches":"Crunch","Mountain_Climbers":"Mountain Climber","Jumping_Jacks":"Jumping Jack","Rope_Jumping":"Jump Rope","Dumbbell_Bicep_Curl":"Dumbbell Curl","Lying_Triceps_Press":"EZ-Bar Skull Crusher","Triceps_Pushdown":"Cable Triceps Pushdown","Bench_Dips":"Bench Dip","Glute_Kickback":"Glute Kickback","Standing_Military_Press":"Overhead Press","Split_Squat_with_Dumbbells":"Dumbbell Split Squat","Freehand_Jump_Squat":"Jump Squat","Step-up_with_Knee_Raise":"Step-Up With Knee Raise","Side_Leg_Raises":"Side-Lying Leg Raise","Thigh_Abductor":"Hip Abduction Machine","Thigh_Adductor":"Hip Adduction Machine","Bent_Over_Two-Dumbbell_Row":"Bent-Over Dumbbell Row","Dumbbell_Incline_Row":"Chest-Supported Dumbbell Row","Alternating_Renegade_Row":"Renegade Row","Band_Pull_Apart":"Band Pull-Apart","Close-Grip_Front_Lat_Pulldown":"Close-Grip Lat Pulldown","Hyperextensions_Back_Extensions":"Back Extension","Leverage_Chest_Press":"Machine Chest Press","Front_Dumbbell_Raise":"Front Raise","Upright_Row_-_With_Bands":"Band Upright Row","Cable_Rope_Rear-Delt_Rows":"Rear-Delt Rope Row","Machine_Shoulder_Military_Press":"Machine Shoulder Press","Concentration_Curls":"Concentration Curl","Standing_Dumbbell_Triceps_Extension":"Overhead Triceps Extension","Tricep_Dumbbell_Kickback":"Triceps Kickback","Bent-Knee_Hip_Raise":"Bent-Knee Hip Raise","Ab_Roller":"Ab Wheel Rollout","Cocoons":"Tuck Crunch","Knee_Tuck_Jump":"Tuck Jump","Elliptical_Trainer":"Elliptical","Jogging_Treadmill":"Treadmill Jog","Kettlebell_Sumo_High_Pull":"Kettlebell Sumo High Pull","Lower_Back_Curl":"Lower Back Curl","Toe_Touchers":"Toe Touches"}

EQUIP = {"bands":"Band","exercise ball":"Exercise ball","body only":"Bodyweight","None":"Bodyweight","dumbbell":"Dumbbells","barbell":"Barbell","cable":"Cable","machine":"Machine","kettlebells":"Kettlebell","e-z curl bar":"EZ bar","other":"Other"}

data = {e["id"]: e for e in json.load(open(os.path.join(SRC, "dist/exercises.json")))}
out = []
for (eid, cat, sets, reps, rest, mistakes) in C:
    e = data[eid]
    slug = eid.lower().replace("_", "-")
    imgdir = os.path.join(ROOT, "public/exercises", slug)
    os.makedirs(imgdir, exist_ok=True)
    imgs = []
    for i, p in enumerate(e["images"][:2]):
        dst = os.path.join(imgdir, f"{i}.webp")
        if not os.path.exists(dst):
            srcimg = os.path.join(SRC, "exercises", p)
            if not os.path.exists(srcimg):
                os.makedirs(os.path.dirname(srcimg), exist_ok=True)
                subprocess.run(["curl", "-sSf", "-m", "60", "-o", srcimg, "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/" + p], check=True)
            subprocess.run(["convert", os.path.join(SRC, "exercises", p), "-resize", "640x640>", "-quality", "72", dst], check=True)
        imgs.append(f"exercises/{slug}/{i}.webp")
    out.append({
        "id": slug,
        "name": DISPLAY.get(eid, e["name"]),
        "category": cat,
        "level": e["level"],
        "equipment": EQUIP.get(str(e["equipment"]), str(e["equipment"]).title()),
        "primary": e["primaryMuscles"],
        "secondary": e["secondaryMuscles"],
        "instructions": e["instructions"],
        "images": imgs,
        "sets": sets, "reps": reps, "rest": rest,
        "mistakes": mistakes,
        "kind": "cardio" if "min" in reps else ("time" if reps.endswith("s") or "s each" in reps else "reps"),
    })
os.makedirs(os.path.join(ROOT, "src/data"), exist_ok=True)
json.dump(out, open(os.path.join(ROOT, "src/data/exercises.json"), "w"), indent=1)
print(len(out), "exercises")
