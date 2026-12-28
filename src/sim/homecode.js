// The flight code every new booster starts with. It works. Read it, change a number, and see what happens.
export const HOME_CODE = `# ===== NUMBERS YOU CAN CHANGE =====
home_engines = 3      # engines for flying back
brake_engines = 3     # engines for slowing down high up
land_engines = 1      # engines for the last part
entry_height = 60000  # start slowing down here, in metres
entry_speed = 800     # and stop at this speed
legs_at = 180         # open the legs at this height
plan = 0.7            # share of full power we plan with
learn = 0.00002       # how quickly it learns the wind

trim_east = 0
trim_north = 0
wind_east = 0           # what it has learned about the wind
wind_north = 0

def limit(x, most):
    return clamp(x, -most, most)

# ===== KEEP THE BALANCE =====
# How fast to turn, so that it can still stop in time.
# Like a car: twice as fast needs four times the braking distance.
def turn_speed(off, power):
    return limit(off * 0.8, min(9, 0.3 + sqrt(power * abs(off))))

# Turn the nose to a lean. 0, 0 is straight up. 90, 0 lies to the east.
def hold(to_east, to_north):
    off_east = to_east - lean_east
    off_north = to_north - lean_north
    # what do we have to turn with right now?
    if swing_power > 1:
        power = swing_power * 3
    elif fin_power > 0.15:
        power = fin_power * 10
    else:
        power = jet_power
    rate_east = turn_speed(off_east, power)
    rate_north = turn_speed(off_north, power)
    # remember a push that is always needed, for example against wind
    trim_east = limit(trim_east + limit(off_east, 2) * 0.008, 12)
    trim_north = limit(trim_north + limit(off_north, 2) * 0.008, 12)
    # how hard to turn, in degrees per second, every second
    e = (rate_east - turn_east) * 2.5
    n = (rate_north - turn_north) * 2.5
    s = limit(-turn_spin * 0.5, 4)
    if swing_power > 1:             # engine on: swing the engine
        swing((e + trim_east) / swing_power, (n + trim_north) / swing_power)
        fins(0, 0, 0)
        jets(0, 0, s)
    elif fin_power > 0.15:          # thick air: use the fins
        fins((e + trim_east) / fin_power, (n + trim_north) / fin_power, s / fin_spin_power)
        jets(0, 0, 0)
    else:                           # empty space: the little engines
        trim_east = 0
        trim_north = 0
        if abs(e) + abs(n) + abs(s) > 0.2:
            jets(e, n, s)           # they share the work
        else:
            jets(0, 0, 0)           # quiet: save the gas

# Move sideways: lean just enough for this push, in m/s every second.
# lean_power: push for one degree of lean. It is minus when it falls
# (leaning east pushes it WEST) and plus when the engine is strong.
# face: the lean that points the engines straight into the air.
# side: the push it would feel if it stood straight up.
def go(push_east, push_north, most):
    if abs(lean_power) < 0.04:
        hold(0, 0)
    elif burning:
        hold(limit((push_east - side_east) / lean_power, most), limit((push_north - side_north) / lean_power, most))
    else:
        e = (push_east - side_east) / lean_power - face_east
        n = (push_north - side_north) / lean_power - face_north
        hold(face_east + limit(e, most), face_north + limit(n, most))

# Height needed to stop: first with many engines, then with few
def stop_height(v):
    many = plan * brake_engines * engine_push / mass - g
    few = plan * land_engines * engine_push / mass - g
    slow = min(v, 110)
    return (v * v - slow * slow) / (2 * many) + slow * slow / (2 * few)

# ===== THE PLAN =====
if climb > 0:
    mode = "turn"
elif height > entry_height:
    mode = "wait"
else:
    mode = "glide"

def loop():
    miss = max(hypot(hit_east, hit_north), 1)   # where it would hit now
    left = max(-height / min(climb, -1), 1)     # seconds left, about

    if mode == "turn":              # 1. point back to the pad
        hold(-80 * hit_east / miss, -80 * hit_north / miss)
        if time > 3 and lean > 65 and hit_east * lean_east < 0:
            engines(home_engines)
            throttle(100)
            best = miss
            mode = "home"

    elif mode == "home":            # 2. push until it would fall on the pad
        hold(-80 * hit_east / miss, -80 * hit_north / miss)
        if miss < 15000:            # nearly there: one engine, gently
            engines(1)
            throttle(40)
            hold(lean_east, lean_north)
        best = min(best, miss)
        if miss < 60 or miss > best + 100:
            engines(0)
            say("would hit", miss, "m from the pad")
            mode = "wait"

    elif mode == "wait":            # 3. engines down, wait for the air
        hold(0, 0)
        if climb < 0 and height < entry_height:
            if climb < -entry_speed - 100:
                engines(brake_engines)
                throttle(100)
            mode = "entry"

    elif mode == "entry":           # 4. slow down before the thick air
        # the engines are strong up here: use them to aim as well
        hold(limit(-hit_east * 0.01, 8), limit(-hit_north * 0.01, 8))
        if climb > -entry_speed:
            engines(0)
            mode = "glide"

    elif mode == "glide":           # 5. steer to the pad with the fins
        most = clamp(700000 / max(air, 1), 3, 14)   # thick air: lean less, or it breaks
        # still off the pad after a while? Then the wind pushes: lean against it
        if height < 15000:
            wind_east = limit(wind_east + limit(hit_east, 300) * learn, 5)
            wind_north = limit(wind_north + limit(hit_north, 300) * learn, 5)
        go(-9 * hit_east / left ** 2 - wind_east, -9 * hit_north / left ** 2 - wind_north, most)
        if height < stop_height(-climb) + 40 and height < 9000:
            engines(brake_engines)
            throttle(100 * plan)
            say("landing burn at", height, "m")
            mode = "brake"

    elif mode == "brake" or mode == "land":   # 6. zero speed at zero height
        v = -climb
        count = brake_engines
        if mode == "land" or v < 110:
            mode = "land"
            count = land_engines
            engines(land_engines)
        full = count * engine_push / mass
        if mode == "land":
            need = v * v / (2 * max(height, 0.5)) + g
        else:
            need = plan * full + 4 * (stop_height(v) - height) / max(v, 1)
        throttle(100 * need / full)
        left = max(2 * height / max(v, 1), 2.5)
        if mode == "brake":
            # short and strong: only stop sliding
            hold(limit(-speed_east * 0.3, 4), limit(-speed_north * 0.3, 4))
        else:
            near = left * left * 0.55   # farther cannot be reached: land safely first
            push_east = -6 * limit(east, near) / left ** 2 - 4 * speed_east / left
            push_north = -6 * limit(north, near) / left ** 2 - 4 * speed_north / left
            go(push_east, push_north, clamp(height / 10, 1.5, 14))
        if height < legs_at:
            legs()
        if touching or (height < 2 and climb > -0.4):
            engines(0)
            jets(0, 0, 0)
            mode = "done"
`;
