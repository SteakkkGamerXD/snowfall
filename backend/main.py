import asyncio
import json, math, os, secrets, time
from datetime import datetime
from pathlib import Path
from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles

app = FastAPI()

@app.middleware("http")
async def fresh_files(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-cache"
    return response
STORE = Path(os.environ.get("ROOMS_FILE", Path(__file__).parent / "rooms.json"))
rooms = json.loads(STORE.read_text("utf-8")) if STORE.exists() else {}
live = {}  # code -> {slot: player}
rides = {}  # code -> sleigh position
MAX_PLAYERS, SPAWN_Z, LAVA = 8, 7, (13, 9, 2.4)
BALLS = [(5, 13), (-12, -6), (14, -8), (-4, -14), (10, 17), (-16, 10), (2, -18), (18, 3)]
MAN, BENCH = (-5, 13), (6, 10)
for i in range(70):  # same spiral as the client
    a, r = i * 2.39996, 6 + math.sqrt(i) * 3.8
    x, z = round(math.cos(a) * r, 2), round(math.sin(a) * r, 2)
    if math.hypot(x - LAVA[0], z - LAVA[1]) > 4:
        BALLS.append((x, z))
gone, bags = {}, {}  # per room: collected snowballs and inventories
HOUSES = [(-60, -28), (56, -44), (6, -70), (-105, 45), (95, 65), (-35, 112)]
SHOP, PRICES, blooms = (-9, 4), (2, 4, 6), {}  # flower held by each player, per room
wilting, tasks, asks = {}, set(), {}  # when a proposal flower dies
BEDS = {**{k: (x - 2.2, z - 1.6) for k, (x, z) in zip("efiklm", HOUSES)}}
SEATS = {"c": (6, 10), "d": (-11, -9), **{k: (x + 1.7, z + 0.2) for k, (x, z) in zip("ghjnop", HOUSES)}}
DURATION = {"dance": 20000, "kiss": 6000, "passion": 14000, "hug": 7000, "slow": 24000, "tight": 8000, "propose": 8000}

def save():
    tmp = STORE.with_suffix(".tmp")
    tmp.write_text(json.dumps(rooms), "utf-8")
    tmp.replace(STORE)

def letters(code):
    """Names for everyone; the text is withheld until 26 December (server clock)."""
    out = []
    for n in rooms[code]["notes"]:
        opened = time.time() >= datetime(datetime.fromtimestamp(n["ts"]).year, 12, 26).timestamp()
        out.append({"name": n["name"], "open": opened, **({"text": n["text"]} if opened else {})})
    return {"type": "letters", "letters": out}

@app.post("/api/rooms")
def create_room(request: Request):
    free = [c for c in map(str, range(1000, 10000)) if c not in rooms]
    if not free:
        return {"error": "No room codes left"}
    code, key = secrets.choice(free), secrets.token_urlsafe(24)
    rooms[code] = {"key": key, "owner_ip": request.client.host, "created": time.time(), "notes": []}
    save()
    return {"code": code, "key": key}

async def cast(players, msg, skip=None):
    for i, p in list(players.items()):
        if i != skip:
            try:
                await p["ws"].send_json(msg)
            except Exception:
                pass

def public(p):
    return {k: p[k] for k in (
        "id", "name", "char", "model", "x", "y", "z", "r",
        "a", "holds", "seat", "back", "yoga"
    )}

def free(p):
    return p["pair"] is None and p["holds"] is None and p["held"] is None and p["seat"] is None and p["hand"] is None and time.time() > p["flying"]

async def unpair(players, p):
    o = players.get(p["pair"])
    if o:
        o["pair"] = p["pair"] = None
        await cast(players, {"type": "unpair", "a": p["id"], "b": o["id"]})

def winter(code):
    left = {i: t + 20 - time.time() for i, t in gone.get(code, {}).items() if t + 20 > time.time()}
    return {"type": "winter", "gone": left, "inv": bags.get(code, {}), "flowers": blooms.get(code, {}), "wilt": {i: t - time.time() for i, t in wilting.get(code, {}).items()}, "man": rooms[code].setdefault("snowman", {"balls": 0, "deco": []})}

async def die(players, code, who, end):
    await asyncio.sleep(end - time.time())
    if wilting.get(code, {}).get(who) == end:  # not replaced by a new flower
        del wilting[code][who]
        blooms.get(code, {}).pop(who, None)
        await cast(players, winter(code))

def later(job):
    task = asyncio.create_task(job)
    tasks.add(task)
    task.add_done_callback(tasks.discard)

async def auto(players, code, entry):
    await asyncio.sleep(5)
    if asks.get(code) is entry:
        await answer(players, code, True, rides[code])

async def answer(players, code, yes, ride):
    a, b = asks.pop(code)
    held = blooms.get(code, {}).get(a["id"])
    if held is None or players.get(a["id"]) is not a or players.get(b["id"]) is not b:
        return await cast(players, {"type": "cancel"})
    if not yes:
        del blooms[code][a["id"]]
        await cast(players, {"type": "reject", "a": a["id"], "b": b["id"], "flower": held})
        return await cast(players, winter(code))
    if a["pair"] is None and free(a) and free(b):
        await act(players, a, "propose", ride, held)
    if a["pair"] != b["id"]:
        return await cast(players, {"type": "cancel"})
    del blooms[code][a["id"]]  # the flower is now theirs
    blooms[code][b["id"]] = held
    wilting.setdefault(code, {}).pop(a["id"], None)
    end = wilting[code][b["id"]] = time.time() + 20
    later(die(players, code, b["id"], end))
    await cast(players, winter(code))

async def play(players, me, what, code):
    man, bag, taken = winter(code)["man"], bags.setdefault(code, {}), gone.setdefault(code, {})
    near = lambda p, r: math.hypot(me["x"] - p[0], me["z"] - p[1]) <= r
    if what == "pick":
        i = min((i for i, b in enumerate(BALLS) if near(b, 2.8) and taken.get(i, 0) + 20 < time.time()),
                key=lambda i: math.hypot(me["x"] - BALLS[i][0], me["z"] - BALLS[i][1]), default=None)
        if i is None or bag.get(me["id"], 0) >= 9:
            return
        taken[i], bag[me["id"]] = time.time(), bag.get(me["id"], 0) + 1
    elif what.startswith("buy"):
        i = int(what[3])
        if not near(SHOP, 3.8) or bag.get(me["id"], 0) < PRICES[i]:
            return
        bag[me["id"]] -= PRICES[i]
        blooms.setdefault(code, {})[me["id"]] = i
        wilting.get(code, {}).pop(me["id"], None)
    elif not near(MAN, 3.5):
        return
    elif what == "place" and man["balls"] < 3 and bag.get(me["id"], 0):
        man["balls"] += 1
        bag[me["id"]] -= 1
    elif what == "melt":
        man.update(balls=0, deco=[])
    elif what in ("hat", "scarf", "nose", "arms") and man["balls"] == 3:
        man["deco"] = [d for d in man["deco"] if d != what] if what in man["deco"] else man["deco"] + [what]
    else:
        return
    save()
    await cast(players, winter(code))

def follow(lead, o):
    """Keep the led player's stored position beside the leader (same spacing as the client)."""
    apart = sum(0.42 if p["char"] == "female" else 0.445 for p in (lead, o))
    o["x"], o["y"], o["z"] = lead["x"] + math.cos(lead["r"]) * apart, 0, lead["z"] - math.sin(lead["r"]) * apart
    o["r"], o["a"] = lead["r"], lead["a"]

async def release(players, p):
    o = players.get(p["hand"])
    if o:
        o["hand"] = p["hand"] = None
        p["a"] = o["a"] = "idle"
        await cast(players, {"type": "hands", "a": p["id"], "b": o["id"], "on": False,
                             "at": [public(p), public(o)]})

async def seats(players, me, what, ride):
    now, taken = time.time(), {p["seat"] for p in players.values()}
    async def put(p, seat):
        p["seat"] = seat
        p["yoga"] = False   # reset whenever they get in or out
        await cast(players, {"type": "seat", "id": p["id"], "seat": seat, "x": p["x"], "z": p["z"]})
    if what in ("sleigh", "bed", "bench"):
        spots = {"s": (ride["x"], ride["z"])} if what == "sleigh" else BEDS if what == "bed" else SEATS
        if me["seat"] and me["seat"][0] in spots:
            cx, cz = spots[me["seat"][0]]
            me["x"], me["z"] = (cx + 1.8, cz) if what != "bench" else (cx, cz - 1.1 if me["seat"][0] in "ghjnop" else cz + 1)
            await put(me, None)
        elif free(me):
            kind = min(spots, key=lambda k: math.hypot(me["x"] - spots[k][0], me["z"] - spots[k][1]))
            seat = next((kind + str(i) for i in (0, 1) if kind + str(i) not in taken), None)
            if seat and math.hypot(me["x"] - spots[kind][0], me["z"] - spots[kind][1]) <= 4:
                await put(me, seat)
    elif what in ("cuddle", "roll") and (bed := (me["seat"] or " ")[0]) in BEDS and {bed + "0", bed + "1"} <= taken:
        ids = [p["id"] for p in players.values() if (p["seat"] or " ")[0] == bed]
        await cast(players, {"type": "emote", "ids": ids, "name": what, "dur": 4000 if what == "roll" else 0})
    elif what in ("jig", "gcheer") and free(me):
        ids = [p["id"] for p in players.values() if free(p) and math.hypot(p["x"] - me["x"], p["z"] - me["z"]) <= 6]
        await cast(players, {"type": "emote", "ids": ids, "name": "jig" if what == "jig" else "cheer", "dur": 6000})
    elif what in ("wave", "cheer", "bow") and free(me):
        await cast(players, {"type": "emote", "ids": [me["id"]], "name": what, "dur": 3000})

async def snowball(players, me, r, code):
    bag = bags.setdefault(code, {})
    if not math.isfinite(r) or bag.get(me["id"], 0) < 1 or me["held"] is not None or me["holds"] is not None:
        return
    bag[me["id"]] -= 1
    hit, far = None, 16.0
    for p in players.values():
        if p is me:
            continue
        dx, dz = p["x"] - me["x"], p["z"] - me["z"]
        along, side = dx * math.sin(r) + dz * math.cos(r), abs(dx * math.cos(r) - dz * math.sin(r))
        if 0 < along < far and side < 0.8:
            hit, far = p["id"], along
    await cast(players, {"type": "snow", "by": me["id"], "r": r, "dist": far, "hit": hit})
    await cast(players, winter(code))

async def act(players, me, what, ride, flower=None):
    now = time.time()
    if what == "hold":
        if me["hand"] is not None:
            return await release(players, me)
        o = next((p for p in players.values() if p is not me and free(p) and math.hypot(p["x"] - me["x"], p["z"] - me["z"]) <= 2.5), None)
        if o and free(me):
            me["hand"], o["hand"], me["lead"], o["lead"] = o["id"], me["id"], True, False
            await cast(players, {"type": "hands", "a": me["id"], "b": o["id"], "on": True})
        return
    if me["hand"] is not None:
        return
    if what in ("jig", "gcheer", "bench", "sleigh", "bed", "cuddle", "roll", "wave", "cheer", "bow"):
        return await seats(players, me, what, ride)
    if what == "yoga":
        if me["seat"] and me["seat"][0] in BEDS:
            me["yoga"] = not me.get("yoga", False)
            await cast(players, {
                "type": "yoga",
                "id": me["id"],
                "yoga": me["yoga"]
            })
        return
    if me["seat"]:
        return
    if me["pair"] is not None:
        if what == "stop" or now > me["until"]:
            await unpair(players, me)
        return
    if me["held"] is not None:
        return
    if me["holds"] is not None:
        o = players[me["holds"]]
        if what not in ("carry", "piggy", "throw") or (what == "throw" and o["back"]):
            return
        dist = 6 if what == "throw" else -0.8 if o["back"] else 0.8
        x, z = me["x"] + math.sin(me["r"]) * dist, me["z"] + math.cos(me["r"]) * dist
        lava = math.hypot(x - LAVA[0], z - LAVA[1]) < LAVA[2] + 0.6
        o["x"], o["y"], o["z"] = (0, 0, SPAWN_Z) if lava else (x, 0, z)
        o["held"] = me["holds"] = None
        o["back"] = False
        o["flying"] = now + (1.6 if what == "throw" else 0)
        await cast(players, {"type": what if what == "throw" else "drop", "by": me["id"], "who": o["id"],
                             "x": x, "z": z, "lava": lava})
        return
    near = [p for p in players.values() if p is not me and free(p) and p["y"] < 0.1
            and math.hypot(p["x"] - me["x"], p["z"] - me["z"]) <= 2.5]
    if not near or not free(me) or me["y"] >= 0.1:
        return
    o = min(near, key=lambda p: math.hypot(p["x"] - me["x"], p["z"] - me["z"]))
    if what in ("carry", "piggy"):
        me["holds"], o["held"], o["back"] = o["id"], me["id"], what == "piggy"
        await cast(players, {"type": "carry", "by": me["id"], "who": o["id"], "back": o["back"]})
    elif what in DURATION:
        x, z = (me["x"] + o["x"]) / 2, (me["z"] + o["z"]) / 2
        for cx, cz, r in ((0, 0, 3.2), (LAVA[0], LAVA[1], LAVA[2] + 1)):  # stay out of tree and lava
            d = math.hypot(x - cx, z - cz)
            if d < r:
                x, z = (cx + (x - cx) / d * r, cz + (z - cz) / d * r) if d > 0.01 else (cx, cz + r)
        me["pair"], o["pair"] = o["id"], me["id"]
        me["until"] = o["until"] = now + 0.3 + DURATION[what] / 1000
        await cast(players, {"type": "pair", "act": what, "a": me["id"], "b": o["id"], "x": x, "z": z,
                             "angle": math.atan2(o["x"] - me["x"], o["z"] - me["z"]), "dur": DURATION[what], "flower": flower})

@app.websocket("/ws")
async def socket(ws: WebSocket):
    await ws.accept()
    me = players = None
    try:
        join = json.loads(await ws.receive_text())
        code = str(join.get("code"))
        players = live.setdefault(code, {}) if code in rooms else None
        slot = next((i for i in range(MAX_PLAYERS) if i not in players), None) if players is not None else None
        if slot is None:
            await ws.send_json({"type": "error", "text": "No room with that code" if players is None else "That room is full"})
            return await ws.close()
        me = players[slot] = {"ws": ws, "id": slot, "name": str(join.get("name") or "Wanderer")[:16],
                              "char": "female" if join.get("char") == "female" else "male",
                              "model": int(join["model"]) if join.get("char") == "female" and join.get("model") in (1, 2) else 0,
                              "x": (slot % 4) * 1.2 - 1.8, "y": 0, "z": SPAWN_Z + slot // 4, "r": math.pi,
                              "a": "idle", "holds": None, "held": None, "back": False, "seat": None, "hand": None, "lead": False, "pair": None, "until": 0,
"flying": 0, "yoga": False}
        owner = secrets.compare_digest(str(join.get("key", "")).encode(), rooms[code]["key"].encode())
        await ws.send_json({"type": "welcome", "code": code, "owner": owner, "you": public(me),
                            "others": [public(p) for p in players.values() if p is not me],
                            "ride": rides.setdefault(code, {"x": 7, "z": -3, "r": 0})})
        await ws.send_json(letters(code))
        await ws.send_json(winter(code))
        await cast(players, {"type": "join", "player": public(me)}, slot)
        said = []  # recent chat times, to stop flooding
        while True:
            m = json.loads(await ws.receive_text())
            kind = m.get("type")
            if me["pair"] is not None and time.time() > me["until"]:
                await unpair(players, me)
            if kind == "chat":  # relayed only, never saved
                text = " ".join(str(m.get("text", "")).split())[:160]
                now = time.time()
                said = [t for t in said if now - t < 6]
                if not text:
                    continue
                if len(said) >= 5:
                    await ws.send_json({"type": "chat_wait"})
                    continue
                said.append(now)
                await cast(players, {"type": "chat", "id": slot, "name": me["name"], "char": me["char"], "text": text})
            elif kind == "look":
                y, p = float(m["y"]), float(m["p"])
                if math.isfinite(y) and math.isfinite(p):
                    await cast(players, {"type": "look", "id": me["id"], "y": max(-2, min(2, y)), "p": max(-1, min(1, p))}, slot)
            elif kind == "ride" and me["seat"] == "s0":
                for k in ("x", "z", "r"):
                    v = float(m[k])
                    if math.isfinite(v):
                        rides[code][k] = v if k == "r" else max(-230, min(230, v))
                me["x"], me["z"] = rides[code]["x"], rides[code]["z"]
                await cast(players, {"type": "ride", **rides[code]}, slot)
            elif kind == "state" and (me["hand"] is None or me["lead"]) and me["seat"] is None and me["pair"] is None and me["held"] is None and time.time() > me["flying"]:
                for k in ("x", "y", "z", "r"):
                    v = float(m[k])
                    if math.isfinite(v):
                        me[k] = max(-235, min(235, v))
                me["a"] = m["a"] if m.get("a") in ("idle", "walk", "run", "jump") else "idle"
                await cast(players, {"type": "state", "player": public(me)}, slot)
                if (o := players.get(me["hand"])):
                    follow(me, o)
            elif kind == "act" and m.get("act") in ("buy0", "buy1", "buy2", "pick", "place", "melt", "hat", "scarf", "nose", "arms"):
                await play(players, me, m["act"], code)
            elif kind == "snow":
                await snowball(players, me, float(m["r"]), code)
            elif kind == "act":
                if m.get("act") != "propose":
                    await act(players, me, m.get("act"), rides[code])
                elif me["id"] in blooms.get(code, {}) and free(me) and code not in asks:
                    near = [p for p in players.values() if p is not me and free(p) and math.hypot(p["x"] - me["x"], p["z"] - me["z"]) <= 2.5]
                    if near:
                        o = min(near, key=lambda p: math.hypot(p["x"] - me["x"], p["z"] - me["z"]))
                        entry = asks[code] = (me, o)
                        await o["ws"].send_json({"type": "ask", "from": me["id"], "flower": blooms[code][me["id"]]})
                        await ws.send_json({"type": "asked"})
                        later(auto(players, code, entry))
            elif kind == "answer" and code in asks and asks[code][1] is me:
                await answer(players, code, bool(m.get("yes")), rides[code])
            elif kind == "note":
                text = str(m.get("text", "")).strip()[:500]
                if text and len(rooms[code]["notes"]) < 100:
                    rooms[code]["notes"].append({"name": str(m.get("name") or me["name"])[:16], "text": text, "ts": time.time()})
                    save()
                    await ws.send_json({"type": "noted"})
                    await cast(players, letters(code))
                else:
                    await ws.send_json({"type": "noted", "error": "The note is empty or the tree is full"})
            elif kind == "letters":
                await ws.send_json(letters(code))
    except (WebSocketDisconnect, ValueError, KeyError, TypeError, AttributeError):
        pass
    finally:
        if me and players.get(me["id"]) is me:
            await unpair(players, me)
            await release(players, me)
            bags.get(code, {}).pop(me["id"], None)
            blooms.get(code, {}).pop(me["id"], None)
            wilting.get(code, {}).pop(me["id"], None)
            if code in asks and any(p is me for p in asks[code]):
                del asks[code]
            for p in players.values():
                if p["holds"] == me["id"]:
                    p["holds"] = None
                if p["held"] == me["id"]:
                    p["held"], p["back"] = None, False
            del players[me["id"]]
            await cast(players, {"type": "left", "id": me["id"]})

app.mount("/", StaticFiles(directory=Path(__file__).parent.parent / "frontend", html=True))
