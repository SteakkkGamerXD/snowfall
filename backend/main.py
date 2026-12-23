import json, math, os, secrets, time
from datetime import datetime
from pathlib import Path
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles

app = FastAPI()
STORE = Path(os.environ.get("ROOMS_FILE", Path(__file__).parent / "rooms.json"))
rooms = json.loads(STORE.read_text("utf-8")) if STORE.exists() else {}  # saved: code -> {key, notes}
live = {}  # code -> {"players": {slot: state}, "dance_until": ms}

def save():
    tmp = STORE.with_suffix(".tmp")
    tmp.write_text(json.dumps(rooms), "utf-8")
    tmp.replace(STORE)

def letters(code, owner=False):
    """Notes for the owner. The text is withheld until 26 December (server clock)."""
    out = []
    for n in rooms[code]["notes"]:
        opens = datetime(datetime.fromtimestamp(n["ts"]).year, 12, 26).timestamp()
        item = {"name": n["name"], "open": time.time() >= opens}
        if owner and item["open"]:
            item["text"] = n["text"]
        out.append(item)
    return {"type": "letters", "letters": out}

@app.post("/api/rooms")
def create_room():
    free = [c for c in map(str, range(1000, 10000)) if c not in rooms]
    if not free:
        return {"error": "No room codes left"}
    code, key = secrets.choice(free), secrets.token_urlsafe(24)
    rooms[code] = {"key": key, "notes": []}
    save()
    return {"code": code, "key": key}

async def send(p, msg):
    try:
        await p["ws"].send_json(msg)
    except Exception:
        pass

def public(players, pid):
    return {"id": pid, **{k: v for k, v in players[pid].items() if k not in ("ws", "owner")}}

@app.websocket("/ws")
async def socket(ws: WebSocket):
    await ws.accept()
    pid = room = code = None
    try:
        join = json.loads(await ws.receive_text())
        code = str(join.get("code"))
        if code not in rooms:
            await ws.send_json({"type": "error", "text": "No room with that code"})
            return await ws.close()
        room = live.setdefault(code, {"players": {}, "dance_until": 0})
        players = room["players"]
        free = [i for i in (0, 1) if i not in players]
        if not free:
            await ws.send_json({"type": "error", "text": "That room already has two players"})
            return await ws.close()
        pid = free[0]
        owner = secrets.compare_digest(str(join.get("key", "")).encode(), rooms[code]["key"].encode())
        players[pid] = me = {"ws": ws, "owner": owner, "name": str(join.get("name") or "Wanderer")[:16],
                             "char": "female" if join.get("char") == "female" else "male",
                             "x": -1.5 if pid == 0 else 1.5, "y": 0, "z": 7, "r": math.pi, "a": "idle"}
        await ws.send_json({"type": "welcome", "code": code, "owner": owner, "you": public(players, pid),
                            "others": [public(players, i) for i in players if i != pid]})
        await ws.send_json(letters(code, owner))

        async def others(msg):
            for i, p in list(players.items()):
                if i != pid:
                    await send(p, msg)

        await others({"type": "join", "player": public(players, pid)})
        while True:
            m = json.loads(await ws.receive_text())
            now = time.time() * 1000
            kind = m.get("type")
            if kind == "state" and now >= room["dance_until"] and room.get("carry") in (None, pid):
                for k in ("x", "y", "z", "r"):
                    v = float(m[k])
                    if math.isfinite(v):
                        me[k] = max(-60, min(60, v))
                me["a"] = m["a"] if m.get("a") in ("idle", "walk", "run", "jump") else "idle"
                await others({"type": "state", "player": public(players, pid)})
            elif kind == "dance":
                # Pressing E during a dance cancels it for both players.
                if now < room["dance_until"]:
                    room["dance_until"] = 0
                    for p in list(players.values()):
                        await send(p, {"type": "dance_cancel"})
                    continue
                if room.get("carry") is not None or len(players) != 2:
                    continue
                a, b = players[0], players[1]
                dx, dz = b["x"] - a["x"], b["z"] - a["z"]
                if math.hypot(dx, dz) <= 3 and a["y"] < 0.1 and b["y"] < 0.1:
                    x, z = (a["x"] + b["x"]) / 2, (a["z"] + b["z"]) / 2
                    d = math.hypot(x, z)
                    if d < 3.2:  # keep the dance out of the tree
                        x, z = (x / d * 3.2, z / d * 3.2) if d > 0.01 else (0, 3.2)
                    room["dance_until"] = now + 20300
                    for p in list(players.values()):
                        await send(p, {"type": "dance", "now": now, "start": now + 300,
                                       "x": x, "z": z, "angle": math.atan2(dx, dz)})
            elif kind == "carry" and now >= room["dance_until"] and len(players) == 2:
                o = players[1 - pid]
                if room.get("carry") is None and math.hypot(o["x"] - me["x"], o["z"] - me["z"]) <= 2.5 and o["y"] < 0.1 and me["y"] < 0.1:
                    room["carry"] = pid
                elif room.get("carry") == pid:
                    room["carry"] = None
                    o["x"], o["y"], o["z"] = me["x"] + math.sin(me["r"]) * 0.8, 0, me["z"] + math.cos(me["r"]) * 0.8
                else:
                    continue
                for p in list(players.values()):
                    await send(p, {"type": "carry", "by": room["carry"], "x": o["x"], "z": o["z"]})
            elif kind == "note":
                text = str(m.get("text", "")).strip()[:500]
                if text and len(rooms[code]["notes"]) < 100:
                    rooms[code]["notes"].append({"name": str(m.get("name") or me["name"])[:16],
                                                 "text": text, "ts": time.time()})
                    save()
                    await ws.send_json({"type": "noted"})
                    for p in list(players.values()):
                        await send(p, letters(code, p["owner"]))
                else:
                    await ws.send_json({"type": "noted", "error": "The note is empty or the tree is full"})
            elif kind == "letters" and me["owner"]:
                await ws.send_json(letters(code, True))
    except (WebSocketDisconnect, ValueError, KeyError, TypeError, AttributeError):
        pass
    finally:
        if pid is not None and room["players"].get(pid, {}).get("ws") is ws:
            del room["players"][pid]
            room["dance_until"] = 0
            room["carry"] = None
            for p in list(room["players"].values()):
                await send(p, {"type": "left"})

app.mount("/", StaticFiles(directory=Path(__file__).parent.parent / "frontend", html=True))
