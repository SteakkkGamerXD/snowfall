"""Winter features: snowman, collectibles, seats, hand holding, cabin radio and aurora."""
import asyncio, math, os, random, time

ITEMS = [(25.3, -19.6), (37.7, -13.8), (-37.6, -11.8), (-30.7, -22.4), (-7.7, -15.9), (-17.3, 3.6), (31.1, 25.5),
         (18.5, 35.0), (16.3, -37.4), (-10.7, 9.8), (33.3, 7.0), (-12.7, 28.4), (-26.0, 12.4), (7.6, 24.3), (8.5, -37.1)]
PILES = [(11.9, 0.6), (6.9, 14.1), (-14.4, 11.5), (-12.2, 2.4), (-8.4, -9.4), (0.8, -17.2), (13.3, -8.6)]
SNOWMAN = (-5, 13)
CABIN = (-15, -13)
NEED = (12, 8, 5)  # metres each snowball must be rolled: bottom, middle, head
WEAR = {"santa": 3, "antlers": 6, "halo": 9, "lights": 12, "crown": 15}  # items needed to unlock
DECO = {"hat": {"": 0, "tophat": 0, "beanie": 0, "santa": 3, "crown": 15}, "scarf": {"": 0, "red": 0, "green": 0, "blue": 0},
        "face": {"": 0, "on": 0}, "buttons": {"": 0, "on": 0}, "arms": {"": 0, "on": 0}, "mittens": {"": 0, "on": 0},
        "lantern": {"": 0, "on": 9}}
# seat prefix -> (centre, how far in front of it you stand up)
SEATS = {"c": ((CABIN[0], CABIN[1] - 0.9), (0, 1.3)), "k": ((5, 11), (-0.5, -1.1)), "j": ((-5, -8), (0.65, 1.04))}
radios, auroras, tasks = {}, {}, {}

def dist(p, at):
    return math.hypot(p["x"] - at[0], p["z"] - at[1])

def prepare(room):
    room.setdefault("found", [])
    room.setdefault("snowman", {"parts": 0, "deco": {}})

def welcome(code, room):
    radio = radios.get(code, {"track": 0, "at": time.time()})
    return {"type": "world", "items": ITEMS, "piles": PILES, "need": NEED, "found": room["found"], "snowman": room["snowman"],
            "radio": {"track": radio["track"], "age": time.time() - radio["at"]},
            "aurora": max(0, auroras.get(code, 0) - time.time())}

def start_aurora(code, players, cast):
    """One timer per occupied room, so both players see the same sky."""
    fixed = float(os.environ.get("AURORA_EVERY", 0))
    async def run():
        wait = fixed or random.uniform(90, 180)  # the first one comes sooner
        while True:
            await asyncio.sleep(wait)
            if not players:
                break
            auroras[code] = time.time() + 75
            await cast(players, {"type": "aurora", "left": 75})
            wait = fixed or random.uniform(300, 600)
        tasks.pop(code, None)
    if code not in tasks:
        tasks[code] = asyncio.create_task(run())

def stop_aurora(code):
    task = tasks.pop(code, None)
    if task:
        task.cancel()

async def release(players, p, cast):
    """Let go of hands, from either side."""
    o = players.get(p["hand"])
    if not o:
        p["hand"] = None
        return
    follower = o if p["lead"] else p
    o["hand"] = p["hand"] = None
    o["lead"] = p["lead"] = False
    await cast(players, {"type": "unhands", "a": p["id"], "b": o["id"], "who": follower["id"], "x": follower["x"], "z": follower["z"]})

async def moved(players, me, old, cast):
    """Called after a position update: grow a rolled snowball and bring a hand-holding partner along."""
    if me["ball"] is not None and me["y"] < 0.1:
        before = int(me["ball"] * 4)
        me["ball"] += min(1.0, math.hypot(me["x"] - old[0], me["z"] - old[1]))
        if int(me["ball"] * 4) != before:
            await cast(players, {"type": "ball", "id": me["id"], "d": me["ball"]})
    other = players.get(me["hand"])
    if other and me["lead"]:
        other["x"], other["y"], other["z"] = me["x"] + math.cos(me["r"]) * .62, me["y"], me["z"] - math.sin(me["r"]) * .62

async def act(code, room, players, me, m, free, cast, save):
    """Returns True when the action belongs to this module."""
    what, snow, found = m.get("act"), room["snowman"], len(room["found"])
    async def ball(p, d):
        p["ball"] = d
        await cast(players, {"type": "ball", "id": p["id"], "d": d})
    if what == "snow":
        if me["ball"] is None:
            if snow["parts"] < 3 and free(me) and any(dist(me, p) <= 1.8 for p in PILES):
                await ball(me, 0.0)
        elif dist(me, SNOWMAN) <= 2.8 and snow["parts"] < 3 and me["ball"] >= NEED[snow["parts"]]:
            snow["parts"] += 1
            save()
            await ball(me, None)
            await cast(players, {"type": "snowman", "snowman": snow, "by": me["name"]})
            if snow["parts"] == 3:
                for p in players.values():
                    if p["ball"] is not None:
                        await ball(p, None)
    elif what == "dropball":
        await ball(me, None)
    elif what == "deco":
        key, value = str(m.get("key")), str(m.get("value"))
        need = DECO.get(key, {}).get(value)
        if need is not None and need <= found and snow["parts"] == 3 and dist(me, SNOWMAN) <= 4:
            snow["deco"][key] = value
            save()
            await cast(players, {"type": "snowman", "snowman": snow})
    elif what == "collect":
        i = m.get("id")
        if type(i) is int and 0 <= i < len(ITEMS) and i not in room["found"] and dist(me, ITEMS[i]) <= 2.4:
            room["found"].append(i)
            save()
            await cast(players, {"type": "found", "found": room["found"], "id": i, "by": me["name"]})
    elif what == "wear":
        item = str(m.get("item"))
        if item == "" or (item in WEAR and WEAR[item] <= found):
            me["wear"] = item
            await cast(players, {"type": "wear", "id": me["id"], "item": item})
    elif what == "radio":
        if dist(me, CABIN) <= 5:
            track = (radios.get(code, {}).get("track", 0) + 1) % 4
            radios[code] = {"track": track, "at": time.time()}
            await cast(players, {"type": "radio", "track": track, "age": 0})
    elif what == "hands":
        if me["hand"] is not None:
            await release(players, me, cast)
        else:
            near = [p for p in players.values() if p is not me and free(p) and p["y"] < 0.1 and dist(p, (me["x"], me["z"])) <= 2.2]
            if near and free(me) and me["y"] < 0.1:
                o = min(near, key=lambda p: dist(p, (me["x"], me["z"])))
                me["hand"], o["hand"], me["lead"], o["lead"] = o["id"], me["id"], True, False
                await moved(players, me, (me["x"], me["z"]), cast)
                await cast(players, {"type": "hands", "a": me["id"], "b": o["id"]})
    elif what in ("bench", "fire"):
        kinds = ("k", "j") if what == "bench" else ("c",)
        taken = {p["seat"] for p in players.values()}
        if me["seat"] and me["seat"][0] in kinds:
            (cx, cz), (ox, oz) = SEATS[me["seat"][0]]
            me["x"], me["z"], me["seat"] = cx + ox, cz + oz, None
        else:
            kind = next((k for k in kinds if dist(me, SEATS[k][0]) <= 2.4), None)
            seat = kind and next((kind + str(i) for i in (0, 1) if kind + str(i) not in taken), None)
            if not seat or not free(me):
                return True
            me["seat"] = seat
        await cast(players, {"type": "seat", "id": me["id"], "seat": me["seat"], "x": me["x"], "z": me["z"]})
    else:
        return False
    return True
