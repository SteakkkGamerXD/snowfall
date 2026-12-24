import json, math, os, secrets, time
from datetime import datetime
from pathlib import Path
from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles

app = FastAPI()
STORE = Path(os.environ.get("ROOMS_FILE", Path(__file__).parent / "rooms.json"))
rooms = json.loads(STORE.read_text("utf-8")) if STORE.exists() else {}
live = {}  # code -> {slot: player}
rides = {}  # code -> sleigh position
MAX_PLAYERS, SPAWN_Z, LAVA = 8, 7, (13, 9, 2.4)
DURATION = {"dance": 20000, "kiss": 6000, "hug": 7000}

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
    return {k: p[k] for k in ("id", "name", "char", "x", "y", "z", "r", "a", "holds", "seat")}

def free(p):
    return p["pair"] is None and p["holds"] is None and p["held"] is None and p["seat"] is None and time.time() > p["flying"]

async def unpair(players, p):
    o = players.get(p["pair"])
    if o:
        o["pair"] = p["pair"] = None
        await cast(players, {"type": "unpair", "a": p["id"], "b": o["id"]})

async def seats(players, me, what, ride):
    now, taken = time.time(), {p["seat"] for p in players.values()}
    async def put(p, seat):
        p["seat"] = seat
        await cast(players, {"type": "seat", "id": p["id"], "seat": seat, "x": p["x"], "z": p["z"]})
    if what in ("sleigh", "bed"):
        kind = what[0] if what == "bed" else "s"
        cx, cz = (ride["x"], ride["z"]) if kind == "s" else (-9, 4)
        if me["seat"] and me["seat"][0] == kind:
            me["x"], me["z"] = cx + (2 if kind == "b" else 1.8), cz
            await put(me, None)
        elif free(me) and math.hypot(me["x"] - cx, me["z"] - cz) <= 4:
            seat = next((kind + str(i) for i in (0, 1) if kind + str(i) not in taken), None)
            if seat:
                await put(me, seat)
    elif what in ("cuddle", "roll") and {"b0", "b1"} <= taken and (me["seat"] or "")[:1] == "b":
        ids = [p["id"] for p in players.values() if (p["seat"] or "")[:1] == "b"]
        await cast(players, {"type": "emote", "ids": ids, "name": what, "dur": 2600 if what == "roll" else 0})
    elif what in ("wave", "cheer", "bow") and free(me):
        await cast(players, {"type": "emote", "ids": [me["id"]], "name": what, "dur": 3000})

async def act(players, me, what, ride):
    now = time.time()
    if what in ("sleigh", "bed", "cuddle", "roll", "wave", "cheer", "bow"):
        return await seats(players, me, what, ride)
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
        if what not in ("carry", "throw"):
            return
        dist = 6 if what == "throw" else 0.8
        x, z = me["x"] + math.sin(me["r"]) * dist, me["z"] + math.cos(me["r"]) * dist
        lava = math.hypot(x - LAVA[0], z - LAVA[1]) < LAVA[2] + 0.6
        o["x"], o["y"], o["z"] = (0, 0, SPAWN_Z) if lava else (x, 0, z)
        o["held"] = me["holds"] = None
        o["flying"] = now + (1.6 if what == "throw" else 0)
        await cast(players, {"type": what if what == "throw" else "drop", "by": me["id"], "who": o["id"],
                             "x": x, "z": z, "lava": lava})
        return
    near = [p for p in players.values() if p is not me and free(p) and p["y"] < 0.1
            and math.hypot(p["x"] - me["x"], p["z"] - me["z"]) <= 2.5]
    if not near or not free(me) or me["y"] >= 0.1:
        return
    o = min(near, key=lambda p: math.hypot(p["x"] - me["x"], p["z"] - me["z"]))
    if what == "carry":
        me["holds"], o["held"] = o["id"], me["id"]
        await cast(players, {"type": "carry", "by": me["id"], "who": o["id"]})
    elif what in DURATION:
        x, z = (me["x"] + o["x"]) / 2, (me["z"] + o["z"]) / 2
        for cx, cz, r in ((0, 0, 3.2), (LAVA[0], LAVA[1], LAVA[2] + 1)):  # stay out of tree and lava
            d = math.hypot(x - cx, z - cz)
            if d < r:
                x, z = (cx + (x - cx) / d * r, cz + (z - cz) / d * r) if d > 0.01 else (cx, cz + r)
        me["pair"], o["pair"] = o["id"], me["id"]
        me["until"] = o["until"] = now + 0.3 + DURATION[what] / 1000
        await cast(players, {"type": "pair", "act": what, "a": me["id"], "b": o["id"], "x": x, "z": z,
                             "angle": math.atan2(o["x"] - me["x"], o["z"] - me["z"]), "dur": DURATION[what]})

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
                              "x": (slot % 4) * 1.2 - 1.8, "y": 0, "z": SPAWN_Z + slot // 4, "r": math.pi,
                              "a": "idle", "holds": None, "held": None, "seat": None, "pair": None, "until": 0, "flying": 0}
        owner = secrets.compare_digest(str(join.get("key", "")).encode(), rooms[code]["key"].encode())
        await ws.send_json({"type": "welcome", "code": code, "owner": owner, "you": public(me),
                            "others": [public(p) for p in players.values() if p is not me],
                            "ride": rides.setdefault(code, {"x": 7, "z": -3, "r": 0})})
        await ws.send_json(letters(code))
        await cast(players, {"type": "join", "player": public(me)}, slot)
        while True:
            m = json.loads(await ws.receive_text())
            kind = m.get("type")
            if me["pair"] is not None and time.time() > me["until"]:
                await unpair(players, me)
            if kind == "ride" and me["seat"] == "s0":
                for k in ("x", "z", "r"):
                    v = float(m[k])
                    if math.isfinite(v):
                        rides[code][k] = v if k == "r" else max(-90, min(90, v))
                me["x"], me["z"] = rides[code]["x"], rides[code]["z"]
                await cast(players, {"type": "ride", **rides[code]}, slot)
            elif kind == "state" and me["seat"] is None and me["pair"] is None and me["held"] is None and time.time() > me["flying"]:
                for k in ("x", "y", "z", "r"):
                    v = float(m[k])
                    if math.isfinite(v):
                        me[k] = max(-95, min(95, v))
                me["a"] = m["a"] if m.get("a") in ("idle", "walk", "run", "jump") else "idle"
                await cast(players, {"type": "state", "player": public(me)}, slot)
            elif kind == "act":
                await act(players, me, m.get("act"), rides[code])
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
            for p in players.values():
                if p["holds"] == me["id"]:
                    p["holds"] = None
                if p["held"] == me["id"]:
                    p["held"] = None
            del players[me["id"]]
            await cast(players, {"type": "left", "id": me["id"]})

app.mount("/", StaticFiles(directory=Path(__file__).parent.parent / "frontend", html=True))
