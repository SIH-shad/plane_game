# Plane Game

A smooth 3D open world that runs in the browser. Walk, swim, drive, sail and fly around autumn islands at sunset, alone or with up to 20 friends in one shared world.

**Version 0.10.1** (the switches in the cabin answer clicks again): Apollo 11, part 2. Fly Columbia round and dock with Eagle by hand, correct your path, and burn behind the Moon into Moon orbit. There are 8 new maths lessons, 4 new failures, a map of the Moon where you change the burn yourself, and you can stop and go on with your flight later. The cabin also runs faster.

**Play:** <https://sih-shad.github.io/plane_game/>

## Play

- **Online:** open the link above, press **Play online**, and send the same link to your friends.
- **Alone, offline:** double-click `play.html`.
- **On your own Wi-Fi, no hosting needed:** install [Node.js](https://nodejs.org), run `npm install` once, then `npm start`. It prints an address that friends on the same Wi-Fi can open.

## Playing together

- Everyone shares the same 124 vehicles. If a friend takes the ship, it is gone from the port for everyone.
- Get in next to a friend: cars, jeeps and speedboats have 4 seats, mini planes, helicopters and bombers have 2. On the ship, walk around on deck while someone sails it.
- **Dogfights:** friends in jets and helicopters in the air can shoot each other and bombers down. People on foot, in cars, boats or mini planes cannot be shot.
- **Races:** sit in any vehicle, open the menu (P) and choose **Start a race**. Set a marker on the map first to choose the finish. Friends in the same kind of vehicle press J to join.
- **Missiles:** friends in the same base build one missile together, each carrying a part. Everyone sees the launch and where it lands. Missiles and bombs can hit friends who are flying a plane or sailing a ship or boat. People on foot, cars and anything parked are always safe, and so is everyone within about 700 m of an airport or 450 m of a port.
- **Submarine:** friends go aboard and walk around while you sail. One steers, and everyone else can listen, aim, fire or give orders at any panel. If the one at the helm drops out, a friend on board keeps the boat going.
- **Space:** there is one launch pad, one space clock and one sky for everyone. Friends see your countdown and can press J to watch.
- Wrecks return to their airport or town after two and a half minutes. Vehicles left alone for eight minutes go home too.
- **Private world:** add a name to the link, such as `https://sih-shad.github.io/plane_game/#our-gang`. Only people with that link meet there.

## Hosting the shared world (free, once)

GitHub Pages serves the game. A small server on [Render](https://render.com) keeps everyone in the same world.

1. Sign in at <https://dashboard.render.com> with your GitHub account.
2. Choose **New**, then **Blueprint**, connect this repo, and deploy. Render reads `render.yaml`, so there is nothing to fill in.
3. When it says **Live**, check the address it shows. If it is not `https://plane-game-sih-shad.onrender.com`, put the right one in `src/config.js` and push.

On the free plan the server sleeps after 15 quiet minutes, and the first visitor waits about a minute. It includes 5 GB of outgoing data a month. In our tests, 20 people standing together used about 0.4 GB an hour, and small groups use far less.

## Space centre

Dhruba Space Centre is on the coast, marked with a planet on the map. Walk to a desk in the control room (or in the tall hall) and press E. The rocket computer has four pages.

1. **Build.** Choose a satellite, then the stages: engine, number of engines, fuel. Add side boosters if you like. It shows how much speed each stage adds, and the push compared with the weight. The push must be more than 1, and 1.2 or more is good. The four ready rockets all work, so start from one and change it.
2. **Program.** The rocket does your lines one after the other. Tap a line to add it, then change its numbers. **Test flight** flies it in the computer and shows the height, the speed, what went wrong, and where the fuel went.
3. **Booster.** Make the first stage fly home and land. See below.
4. **Launch**, and watch. Press B to change between the rocket and its booster. Then open **In space** to see the whole Earth, speed time up, and send a satellite a new program to move it up or down.

### Program words

| Say when | Say what |
|---|---|
| `AT HEIGHT 2 KM` | `ENGINE 100` (40 to 100), `ENGINE OFF` |
| `AT 90 S`, `WAIT 10 MIN` | `HEADING 90` (compass, 90 is east) |
| `WHEN STAGE EMPTY`, `WHEN FUEL 19 %`, `WHEN BOOSTERS EMPTY` | `TURN 10` (degrees from straight up), `FOLLOW` (nose along the path) |
| `AT TOP`, `AT BOTTOM` (of the orbit) | `POINT FORWARD` (or `BACK`, `UP`, `DOWN`) |
| `WHEN TOP 400 KM`, `WHEN BOTTOM 200 KM` | `DROP STAGE`, `DROP BOOSTERS`, `DROP NOSE`, `RELEASE SATELLITE` |
| `WHEN SPEED 3000 M/S` | `BURN FORWARD 50 M/S` (or `BACK`, `UP`, `DOWN`) |
| `WHEN HOME 110 DEG AHEAD` | `BURN UNTIL TOP 600 KM`, `BURN UNTIL BOTTOM 300 KM`, `BURN UNTIL ROUND`, `BURN UNTIL ROUND AT 200 KM` |

A line can be only the right side (do it now) or both together: `WHEN STAGE EMPTY DROP STAGE`. Everything after `#` is a note.

### Bringing the booster home

The first stage can fly back and land beside the launch pad, about eight minutes after the start. On the **Booster** page you decide:

- **Little engines.** Up to four rings of cold gas engines. For each ring choose the height on the booster, how many, how strong, and whether they tip the nose or spin the booster.
- **Landing kit.** Gas, four grid fins, four legs. Everything has a weight.
- **Flight code.** Your own program, in a small Python. The lines at the top run once, then `loop()` runs 50 times a second.
- **Practice.** Drop only the booster from 3 km or 36 km, with or without wind, or with broken little engines. **Try it** gives graphs and a log, **Watch it drop** shows it.

The standard code lands. Read it, change one number, and see what happens.

Your code **reads measurements** and **gives commands**:

| Measurements | Commands |
|---|---|
| `height`, `climb` | `engines(1)`: light big engines, 0 is off |
| `lean_east`, `lean_north`: the gyroscope, in degrees | `throttle(70)`: 40 to 100 |
| `turn_east`, `turn_north`, `turn_spin`: how fast it turns | `swing(1, 0)`: swing the big engines |
| `east`, `north`, `speed_east`, `speed_north` | `jets(2, 0, 0)`: the little engines share this turn |
| `hit_east`, `hit_north`: where it would fall now | `jet(3, 0.5)`: fire one little engine yourself |
| `fuel`, `gas`, `mass`, `air` | `fins(5, 0, 0)`, `legs()` |
| `engine_push`, `swing_power`, `fin_power`, `lean_power` | `say("hi", height)`, `show("name", number)` |

It knows `if`, `elif`, `else`, `for`, `while`, `def`, lists, and `sqrt`, `sin`, `atan`, `clamp`, `min`, `max` and more. Angles are in degrees. Tap a word on the page to see what it means. A program can only do sums and give these commands, so a friend's code is safe on your computer.

The booster is a solid body that moves and turns in three dimensions: weight and balance point change as fuel burns, every little engine pushes where you put it, engines need a second to light and can be started four times, the air pushes on five slices of the body, wind grows with height and comes in gusts, and the legs are springs. It breaks if it comes in too fast, flies sideways in thick air, or lands harder than 7 m/s. Simplified: fuel does not slosh about, and the measurements have no noise.

### How real is it?

The Earth has its real size, mass and spin. Gravity gets weaker with height. The air is the 1976 US Standard Atmosphere. Engines, fuels and weights are close to real ones, and give less push at sea level than in space. Nothing is scaled down, so a 400 km orbit needs 7,669 m/s and takes 92 minutes, and a satellite 35,786 km up stays above one place.

Simplified: the Earth is a perfect ball, the Sun and Moon do not pull, and the rocket turns at a steady 3 degrees a second instead of being balanced by its engines. The islands stand on the equator at 90° east, in the Indian Ocean.

Space time runs with real time. Speed it up to × 1,000, and it slows down by itself when an engine starts. The free server forgets everything when it sleeps, so every player's browser keeps a copy of the sky and gives it back.

## Submarine

Open the menu (P) and choose **Go to the submarine**. Walk along the quay to the boat and press E to climb in. Press G for all panels, the plan of the boat and the lessons.

It has 12 rooms on two decks. Upper deck: officers, sonar room, control room, captain and radio, mess and galley, engine room, motor room. Lower deck: torpedo room, crew bunks, and the battery, pump and store rooms. All screens in the rooms are live, and you can work at them.

### Your first trip

1. In the control room, sit at the helm (E).
2. Hold W for speed. Steer with A and D. The harbour channel is about 15 m deep, so stay on the surface until **Under you** shows 40 m or more.
3. Hold X to go deeper, Space to come up. The crew opens the tanks, trims the boat and stays 10 m above the bottom.
4. At 18 m press V and look round through the periscope. Click a ship to get its name, course and distance.
5. Press F to fill a tube with water, and F again to fire. The torpedo course is worked out for you, or do it yourself on the **Fire** page.

| Key | What it does | Phone |
|---|---|---|
| W, S | Speed up, slow down, reverse | Left thumb |
| A, D | Rudder | Left thumb |
| Space, X | Up, down | UP, DOWN |
| G | All panels | PANEL |
| V | Periscope (wheel zooms, click names a ship) | SCOPE, ZOOM, NAME |
| T | Next target | Sonar page |
| F | Flood a tube, then fire | FIRE |
| Q | Ping: exact distances, but everyone hears you | Sonar page |
| E | Use, climb, leave the helm | DO IT, LEAVE |
| C | Camera | CAM |

### The lessons

Each lesson explains one idea, shows the formula with the numbers of your own boat, and checks by itself that you did it: know your boat, leave the harbour, dive, fly through the water, stand still, do it yourself, look without being seen, listen, how far away is it, aim ahead, pressure, breathe.

### How real is it?

Weight and push of the water are real forces in newtons on 6,000 tonnes (Archimedes). The ballast tanks follow Boyle's law, so blowing them at 100 m takes eleven times the air. The planes lift like wings, with speed squared. Deep water squeezes the hull and makes the boat heavier. Power grows with the cube of speed. Sound gets weaker with distance, a cold layer at 75 m hides you, and you are deaf behind your own propeller. From sound alone you only get a direction. Turn and sail on, and the distance follows. The hull is safe to 250 m and breaks below 300 m.

Smaller than real on purpose: the battery (about a sixth), and the time it takes to fill tanks and load torpedoes. Hits are simplified: one torpedo sinks a drone ship.

## Apollo 11

Choose **Apollo 11** on the first screen, or **Apollo 11: fly to the Moon** in the pause menu. Parts 1 and 2 of 5 are ready: from the launch pad in Florida to an orbit round the Moon. It is a flight for one person for now, and it is best on a computer.

### Your first flight

1. Pick what can go wrong: **Nothing** (as in 1969), **Surprise**, or **I choose**.
2. Press **Walk to the rocket**. Go to the lift in the red tower, press E, cross the arm and climb into Columbia. **Sit in the cabin now** skips the walk.
3. Do the list. The next step stands at the top of the screen, and yellow rings show which switch to click. Click the step to turn your head there. Open the **Book** (G) to read why each step is needed.
4. Say GO. **Skip to T − 20 seconds** saves you the wait.
5. The Saturn V flies itself. Change the view with C. Do the steps that come up on the way.
6. In orbit, ask Houston for the numbers, set up the computer and burn for the Moon. Time can run up to 10,000 times as fast.

| Key | In the mission |
| --- | --- |
| WASD, mouse, Shift | Walk, look, run |
| E | Lift and hatch |
| Click | Press a switch |
| Drag | Look around |
| F or Enter | Do or show the next step |
| V, N, 0 to 9 | Keys of the computer |
| C | Cabin, outside, launch pad |
| G | Open and close the book |
| , and . | Slower and faster time |
| W A S D, Q E | Steer by hand, after the guidance fails |

To get away, click the handle at your left hand twice. In the first three minutes the escape tower pulls you off. Later you fall into the sea or fly to orbit with Columbia's own engine.

### Dock with Eagle and go to the Moon

You can begin here: in the menu, under **Start further on**, choose **Dock with Eagle**, **Correct the course** or **Enter Moon orbit**. You then start from the place and speed that NASA wrote down in 1969. **Go on with my flight** loads the flight you left.

1. Slide the docking probe out and cut Columbia free. Hold W for three seconds, let go, and you drift ahead. Nothing slows you down in space: to stop, push back for just as long.
2. Type V 4 9 ENTR. The computer turns Columbia round to face Eagle.
3. Dock. Bring the cross on Eagle into the middle of your sight. Touch at 0.1 to 0.3 metres a second and less than 30 cm off the middle. **Let Mike fly** if you want to watch first.
4. Pull the probe back, cut Eagle free, and burn for three seconds to get away from the empty stage.
5. Correct your course on the way, as in 1969. Run the time up to 10,000 times as fast.
6. Near the Moon, ask Houston for the numbers of the big burn. The engine must work behind the Moon, where no radio reaches you. Four hours later a short burn makes the orbit round.

| Key | When Columbia flies alone |
| --- | --- |
| W, S | Ahead, back |
| A, D | Left, right |
| R, F | Up, down |
| Arrow keys, Q, E | Turn |

On a phone, buttons for this appear by themselves.

**Change a burn yourself.** Open the book (G), page **Way**, and choose **At the Moon**. Under the map you can start the engine later, burn longer or shorter, and tip the nose. The green line shows at once where that takes you, and the ship flies what stands there. With 20% you fly past the Moon. With 125% you hit it.

### Learn the mathematics

The **Maths** page has 18 lessons, from "why does it lift off" to "how long must the engine burn to stay at the Moon". Each shows the formula, the same formula filled in with your numbers, sliders to change it, the result, and a task. During a flight it also shows the numbers of your own rocket.

The **Lab** changes the rocket itself: engines, fuel, push, cargo, lean, direction, air and wind. It works out the whole launch again at once and compares it with 1969. **Fly this rocket** lets you fly it for real.

### How real is it?

Compared with NASA's own flight report, when nothing goes wrong:

| | Your flight | 16 July 1969 |
| --- | --- | --- |
| First stage, centre engine off | 0:02:15, 44.0 km, 1,983 m/s | 0:02:15, 44.0 km, 1,979 m/s |
| First stage empty | 0:02:42, 66.4 km, 2,782 m/s | 0:02:41, 66.1 km, 2,764 m/s |
| Second stage, centre engine off | 0:07:41, 177.8 km, 5,758 m/s | 0:07:40, 180.2 km, 5,708 m/s |
| In orbit | 0:11:33, 191.2 km, 7,791 m/s | 0:11:39, 191.1 km, 7,791 m/s |
| On the way to the Moon | 2:49:51, 328.3 km, 10,839 m/s | 2:50:03, 320.9 km, 10,841 m/s |
| Hardest push of the air | 34.8 kPa | 35.2 kPa |
| Most g | 3.96 g | 3.94 g |
| Engine on for the Moon | 2:44:07 | 2:44:16 |

From docking to the Moon, begun with **Dock with Eagle** and with Mike at the controls:

| | Your flight | July 1969 |
| --- | --- | --- |
| Burn away from the stage | 6.0 m/s | 6.0 m/s |
| Course correction | 1.6 m/s | 6.4 m/s |
| At the Moon, engine on | 75:46:10, 2,514 m/s | 75:49:50, 2,515 m/s |
| Speed lost in the big burn | 877 m/s | 889 m/s |
| In Moon orbit | 1,667 m/s, 117 by 320 km | 1,670 m/s, 111 by 314 km |
| Orbit made round | 101 by 122 km | 101 by 122 km |
| Weight after it | 32,500 kg | 32,163 kg |

- **The path** from NASA's place and speed at the end of the burn for the Moon passes it at 1,235 km without any correction. NASA worked out 1,300 km in 1969. That small difference is why your course correction is smaller than the real one.
- **Docking:** the limits for speed, side, angle and turning are those of the real probe. The real crew judged them by eye through a sight. The numbers on your screen are a help they did not have.
- **Simplified in part 2:** the burn at the Moon does not turn the plane of the orbit, the uneven gravity of the Moon is left out, and the ground of the Moon is a smooth ball under drawn craters.
- **Real:** sizes, weights, fuel and engine push of each stage, gravity of the Earth (with its flattened shape), the Moon and the Sun, the turning Earth, the air, the times of all events, the switches and lamps that are used, the program numbers of the computer, and the positions of the Moon and Sun on that day (good to about 20 km).
- **The way to orbit** is worked out again every second, with the same kind of steering law as in 1969. The path to the Moon is worked out from your own orbit. A mistake of one metre a second moves you by hundreds of kilometres at the Moon.
- **Estimated:** how strongly the air brakes the rocket at each speed, and the exact table for leaning over. Both were fitted until the flight matched the report.
- **Simplified:** 29 switches and the 19 keys of the computer work, out of several hundred controls, two crewmates can help you, and the computer answers the commands on your list and a few more, but it does not run the original 1969 program. The sky keeps the sunset colours of the game, although the real launch was in the morning.
- **The failures** are real cases or things NASA trained for, such as the lightning that struck Apollo 12.

Sources: NASA SP-4029 *Apollo by the Numbers*, *Saturn V Launch Vehicle Flight Evaluation Report AS-506*, and the *Apollo 11 Flight Journal*.

## Missile bases

There are four, hidden in the jungle between the hills and marked with a rocket on the map. Each has two helicopters on top.

1. **Go down.** Walk to the bunker door and press E.
2. **Build.** Carry the four parts from the shelves to the yellow stand, in order: engine, fuel tank, guidance box, nose cone.
3. **Measure.** At the launch desk under the big map, click a target. The ruler gives distance and direction. Turn the ruler off to get only metres east and north, and work out the rest yourself.
4. **Calculate.** Pick an angle and read S and T from the table on the desk.
   - `speed = √(distance × 10 ÷ S)`
   - `time = speed × T`
   - The wind carries the missile `wind × time` metres. Aim that far the other way. The wind changes every 10 minutes. The desk warns you 3 minutes before, so do the sums again after it changes.
5. **Launch.** Type direction, angle and speed, press L, and follow it down. The desk tells you how far you missed, so you can correct the next one.

**Moving targets.** The map is a live radar: an arrow for every drone and every friend who is flying or sailing.

1. Click an arrow. You see its speed, direction, height and its route as dots.
2. Click a dot ahead of it to choose where to meet it. **Gets there in** starts counting down.
3. Do the same sums for that spot. For something that flies, use `distance + height × C` instead of the distance, and take 1 second off the time. For a target on the ground well below the base, use `distance - height × C`. The desk shows the height.
4. Press L when **Gets there in** equals your missile's time.

Next to something that flies, the missile goes off by itself as it passes, up to 180 m away.

Example: a target 1,614 m away at 55° has S = 0.94, so speed = √(16,140 ÷ 0.94) = 131 m/s and time = 131 × 0.16 = 21 s. A wind of 6 m/s moves it about 126 m.

Within 45 m the target is destroyed, within 95 m it is damaged. Targets come back after 3 minutes. Destroy a base's radar and nobody can launch from it until it is repaired. Helicopter rockets and guns work on targets too. The numbers are game physics: gravity is a round 10 and there is no air drag.

## What is in the world

- 5 airports with runways, hangars, jets, mini planes and cars
- 4 underground missile bases, 6 rafts, 2 old huts and 4 radars to aim at
- 4 drone ships, 5 drone planes and 3 drone helicopters that travel the world on their own
- 5 stealth bombers, one at each airport
- 14 fighter helicopters, at every airport, every missile base and the space centre
- A space centre with a launch pad, a landing pad, an assembly hall, a control room and three big antennas
- 11 towns with streets, shops, flats, houses, market stalls and three rooftop helipads each. 7 of them have a port with speedboats, a ship and a float plane
- Roads and bridges that join them, and 28 petrol stations
- 2 submarines, each at its own quay, a sea down to 350 m deep, whales and fish
- Rivers, sea, beaches, forests and mountains you can swim in, drive over and climb

The world is 16 km across and wraps round, so you never reach an edge.

## Picture quality

The game picks the nicest picture that still runs at about 60 pictures a second (FPS) on your computer, and remembers it. To choose it yourself, press P and click **Picture quality**: auto, best, high, medium, low, lowest or fastest. **Show FPS** in the same menu shows the speed in the corner. It needs a browser with WebGL 2, which every current one has.

Still slow? Plug the laptop in. In the browser settings, turn on **graphics acceleration**. If your Windows laptop has two graphics cards, open Settings > System > Display > Graphics, add your browser and choose **High performance**.

## Controls

| Action | Keyboard and mouse | Gamepad | Phone |
|---|---|---|---|
| Move, drive, sail | WASD or arrows | Left stick | Left thumb |
| Look around | Mouse | Right stick | Drag on the right |
| Get in or out | E | X | GET IN, GET OUT |
| Run, boost, afterburner | Shift | RT | Push the thumb far, BOOST |
| Jump, climb out of water | Space | A | JUMP |
| Handbrake | Space or X | LT | BRAKE |
| Map (click to set a marker) | M | Back | MAP |
| Chat | Enter | | CHAT |
| Players, go to a friend | Tab | | Menu, Players |
| Join a race | J | | RACE! |
| Watch a launch, stop watching | J, E | | WATCH, CLOSE |
| Rocket or booster, drop again | B, R | | SEE THE BOOSTER, DROP IT AGAIN |
| Change camera | C | Y | CAM |
| Pause and settings | P or Esc | Start | II |
| Sound | N | | |

### Flying

| Action | Keyboard and mouse | Gamepad | Phone |
|---|---|---|---|
| Take off | Hold W, or Shift | Left stick up, RT | GO |
| Steer | Mouse, or WASD | Left stick | Left thumb |
| Land (wheels down, slows you) | L | D-pad down | LAND |
| Stop on the runway | S or X | LT | STOP |
| Parachute out | B | | OUT |
| Guns | Left click or Space | A or RB | GUN |
| Missile (wait for LOCK) | Right click or F | B or LB | MSL |
| Throttle | Mouse wheel, or R and G | | |
| Look behind | Hold V | Right stick | |
| Easy or pro flying | T | | |

### Helicopter

| Action | Keyboard and mouse | Gamepad | Phone |
|---|---|---|---|
| Up, down | Space, X | RT, LT | UP, DOWN |
| Forward, back | W, S | Left stick | Left thumb |
| Turn | Mouse, or A and D | Right stick | Left thumb |
| Sideways | Q, R | Left stick | |
| Aim the gun up and down | Mouse | Right stick | |
| Faster | Shift | Left stick press | FAST |
| Guns | Left click or G | A or RB | GUN |
| Rockets | Right click or F | B or LB | RKT |

Let go of everything and it hovers. Hold X over flat ground to land.

### Bomber

A big flying wing with 16 bombs, parked at every airport. Fly it like a jet. **You choose where to bomb**, in any of these ways:

- **Bombsight:** press C. Move the mouse to look around (WASD still flies), and left click the exact spot. On a phone, tap the spot.
- **Map:** press M and click anywhere in the world.
- **Targets:** press T to go through rafts, huts, radars and ships, starting with those ahead of you.

Then fly towards it and press **F** (or right click, or Space). Hold it for more bombs. Bombs steer to your spot when it is in reach. If you hold F too early, they wait and drop as soon as they can reach it. With no spot chosen, bombs fall straight down to the green ring.

Radar cannot see the bomber until its doors open, and then for 8 seconds after each drop.

### Landing a plane

Press L, line up with the green runway marks, and let go. Near the ground the plane settles by itself. Then hold S to stop.

### Fuel

Stop at the right place and the tank fills by itself: airports for planes and cars, petrol stations for cars, ports for boats, ships and float planes. Airports also repair jets and reload missiles. Helicopters refuel at airports and missile bases.

## Where things are

```
index.html              page used while developing
play.html               whole game in one file (made by "npm run build")
src/main.js             start-up, screens and frame loop
src/input.js            mouse, keyboard, gamepad, touch
src/audio.js            sound, generated in code
src/config.js           address of the shared world, jacket colours
src/net/                talking to the server, and the 29-byte update format
server/                 the shared world: seats, wrecks, races, chat, missiles
render.yaml             tells Render how to run the server
src/sim/world.js        islands, rivers, mountains, forests (same seed = same world)
src/sim/places.js       airports, towns, ports, roads, bridges, petrol stations
src/sim/person.js       walking, swimming, parachute: tune the numbers in FOOT
src/sim/drive.js        cars, boats, ship: tune the numbers in KINDS
src/sim/flight.js       jet and mini plane: tune JET and MINI
src/sim/heli.js         helicopter: tune the numbers in HELI
src/sim/forts.js        missile bases, targets, wind and the missile's flight
src/sim/orbit.js        the Earth, its air, gravity and orbits, in real units
src/sim/rocket.js       engines, fuel, weights and the flight of a rocket
src/sim/program.js      reads the flight program
src/sim/booster.js      the booster's way home: a turning body, engines, fins, legs, wind
src/sim/code.js         the small Python of its flight computer
src/sim/homecode.js     the standard landing code
src/sim/space.js        satellites, the space clock, ready rockets
src/sim/centre.js       where the space centre stands and what is on it
src/sim/traffic.js      drones and their routes
src/sim/solid.js        what you can stand on and bump into
src/sim/game.js         getting in and out, fuel, weapons, damage, enemy pilots
src/render/             sky, sea, land, trees, models, buildings, effects, cameras
src/render/post.js      shadows, glow, sun rays, quality levels
src/render/tune.js      picks the picture quality that stays smooth
src/render/space.js     the Earth from space, stars, chase camera
src/ui/                 HUD, map, launch desk, rocket computer, cockpit, text
src/sim/sub.js          the submarine: tanks, planes, battery, air, torpedoes
src/sim/sonar.js        what you hear, and how a distance is found
src/sim/boat.js         rooms, ladders and work places inside it
src/sim/lessons.js      the twelve lessons
src/render/deep.js      under water: light, bubbles, fish, whales
src/ui/sub.js           the submarine's panels
src/apollo/heavens.js   Earth, Moon and Sun: where they are and how they pull
src/apollo/saturn.js    the Saturn V: weights, engines, air, steering, getting away
src/apollo/guide.js     the way to orbit and the burn for the Moon
src/apollo/lunar.js     orbits round the Moon and the burns that lead there
src/apollo/dock.js      two ships close together: drift, touch, catch
src/apollo/coast.js     the list from docking to Moon orbit, saved flights
src/apollo/lessons.js   the 18 maths lessons and the lab
src/apollo/mission.js   the list, radio, failures and time
src/apollo/             the rest: tower, rocket, cabin, computer, Moon, book
tests/                  "npm test" flies, drives, sails and swims by itself
```

**How online play works:** each player's own computer moves their own body and whatever they are driving, so the controls never lag. It tells the server ten times a second, and the server passes that on to everyone nearby. The server decides who gets which seat, what is wrecked, and who won a race.

After changing anything in the world, run `npm run build`. It also refreshes the list of vehicles the server uses.

## Roadmap

- [x] 0.1 Flight, three cameras, guns, missiles, enemy pilots
- [x] 0.2 Open world: on foot, cars, boats, ship, mini plane, airports, towns, roads, fuel, map
- [x] 0.3 Online: one shared world for 20, passengers, chat, dogfights, races
- [x] 0.4 Fighter helicopters, underground missile bases, launch desk with real sums
- [x] 0.5 Live radar map, moving targets, stealth bomber with bombs
- [x] 0.6 New graphics, real towns, jungle bases, rooftop landings
- [x] 0.7 Space centre: build and program rockets, real orbits, satellites you can move
- [x] 0.7.1 Boosters that fly home and land, with your own code
- [x] 0.7.2 Smoother: about half the drawing work, automatic picture quality, FPS display
- [x] 0.8 Submarine: 12 rooms, real diving, sonar, periscope, torpedoes, lessons
- [x] 0.9 Apollo 11, part 1: launch, Earth orbit, the burn for the Moon, maths lessons
- [x] 0.10 Apollo 11, part 2: dock with Eagle, correct the path, enter Moon orbit
- [ ] 0.11 Apollo 11, part 3: land by hand, walk on the Moon, flag and rocks
- [ ] 0.12 Apollo 11, part 4: lift off, meet Columbia, fly home, splash down
- [ ] 0.13 Apollo 11, part 5: three friends as one crew
- [ ] Satellites at work: GPS in cars, planes and missiles, radar that sees further
- [ ] A home for everyone, invites, and a database that remembers
- [ ] The big ship: pool, kitchen, fishing, cabins, table tennis
- [ ] People and traffic in the towns

## Credits

Rendering uses [three.js](https://threejs.org) (MIT licence, in `vendor/`). The world, models, sound and font are made in code. The coastlines of the Earth come from [Natural Earth](https://www.naturalearthdata.com) (public domain).
