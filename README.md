# Plane Game

A pixel-art jet game that runs in the browser. Fly over autumn islands at sunset and dogfight enemy pilots. Online multiplayer is the end goal.

**Version 0.1**: single player.

## Play

- **Quickest:** double-click `play.html`.
- **While developing:** install [Node.js](https://nodejs.org), then run `npm install` once and `npm start`. Open <http://localhost:8080>. Refresh the page after you change a file.

## Controls

| Action | Mouse and keyboard | Gamepad | Phone |
|---|---|---|---|
| Steer | Mouse, arrows or WASD | Left stick | Left thumb |
| Guns | Left click or Space | A or RB | GUN |
| Missile (wait for LOCK) | Right click or F | B or LB | MSL |
| Afterburner | Shift | RT | BOOST |
| Brake (turns tighter) | X | LT | |
| Throttle | Mouse wheel, or R and G | | |
| Rudder | Q and E | | |
| Look behind | Hold V | Right stick looks around | |
| Change camera | C | Y | CAM |
| Easy or pro controls | T | | |
| Pause and settings | P or Esc | Start | II |
| Sound | M | | |

**Easy** levels the wings for you and helps you avoid the ground. **Pro** gives full loops and rolls with no help.

## Where things are

```
index.html            page used while developing
play.html             whole game in one file (made by "npm run build")
src/main.js           start-up and frame loop
src/input.js          mouse, keyboard, gamepad, touch
src/audio.js          sound, generated in code
src/sim/world.js      islands, rivers, mountains (same seed = same world)
src/sim/flight.js     how the jet flies: change the numbers in JET to tune it
src/sim/game.js       guns, missiles, damage, enemy pilots: change RULES to tune it
src/render/           sky, sea, trees, clouds, jet, effects, cameras
src/ui/               HUD, cockpit, pixel font
tests/                "npm test" checks flight and combat
```

`src/sim` has no graphics code. A multiplayer server can run those same files, so every player sees the same world and the same physics.

## Roadmap

- [x] 0.1 Flight, three cameras, guns, missiles, enemy pilots
- [ ] 0.2 Runway take-off and landing, missions, more jets
- [ ] 0.3 Multiplayer in one room: a WebSocket server runs `src/sim`, browsers send only their stick
- [ ] 0.4 Player names, teams, room links to share
- [ ] 0.5 Hosted online

## Credits

Rendering uses [three.js](https://threejs.org) (MIT licence, in `vendor/`). The jet, world, sound and font are made in code.
