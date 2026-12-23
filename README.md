# Plane Game

A pixel-art open world that runs in the browser. Walk, swim, drive, sail and fly around autumn islands at sunset. Online multiplayer is the end goal.

**Version 0.2**: open world, single player.

## Play

- **Quickest:** double-click `play.html`.
- **While developing:** install [Node.js](https://nodejs.org), then run `npm install` once and `npm start`. Open <http://localhost:8080>. Refresh the page after you change a file.

Choose **Explore the world** to start on foot at an airport, or **Dogfight** to start in the air with enemies.

## What is in the world

- 5 airports with runways, hangars, jets, mini planes and cars
- 7 towns with houses and shops, each with a port, speedboats, a ship and a float plane
- Roads and bridges that join them, and 25 petrol stations
- Rivers, sea, beaches, forests and mountains you can swim in, drive over and climb

The world is 16 km across and wraps round, so you never reach an edge.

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

**To land:** press L, line up with the green runway marks, and let go. Near the ground the plane settles by itself. Then hold S to stop.

### Fuel

Stop at the right place and the tank fills by itself: airports for planes and cars, petrol stations for cars, ports for boats, ships and float planes. Airports also repair jets and reload missiles.

## Where things are

```
index.html              page used while developing
play.html               whole game in one file (made by "npm run build")
src/main.js             start-up, screens and frame loop
src/input.js            mouse, keyboard, gamepad, touch
src/audio.js            sound, generated in code
src/sim/world.js        islands, rivers, mountains, forests (same seed = same world)
src/sim/places.js       airports, towns, ports, roads, bridges, petrol stations
src/sim/person.js       walking, swimming, parachute: tune the numbers in FOOT
src/sim/drive.js        cars, boats, ship: tune the numbers in KINDS
src/sim/flight.js       jet and mini plane: tune JET and MINI
src/sim/solid.js        what you can stand on and bump into
src/sim/game.js         getting in and out, fuel, weapons, damage, enemy pilots
src/render/             sky, sea, land, trees, models, buildings, effects, cameras
src/ui/                 HUD, map, cockpit, pixel font
tests/                  "npm test" flies, drives, sails and swims by itself
```

`src/sim` has no graphics code. A multiplayer server can run those same files, so every player sees the same world and the same physics.

## Roadmap

- [x] 0.1 Flight, three cameras, guns, missiles, enemy pilots
- [x] 0.2 Open world: on foot, cars, boats, ship, mini plane, airports, towns, roads, fuel, map
- [ ] 0.3 Multiplayer in one room: a WebSocket server runs `src/sim`, browsers send only their input
- [ ] 0.4 Player names, room links to share, passengers in cars and ships
- [ ] 0.5 People and traffic in the towns, missions and deliveries
- [ ] 0.6 Hosted online

## Credits

Rendering uses [three.js](https://threejs.org) (MIT licence, in `vendor/`). The world, models, sound and font are made in code.
