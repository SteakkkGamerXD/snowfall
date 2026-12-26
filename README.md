# Snowfall

A two-player snowy forest. Needs Python 3.9+ and internet access (Three.js loads from jsDelivr).

```
cd snowfall/backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```

The server also serves the frontend. Open http://localhost:8000.
The second player on the same Wi-Fi opens http://YOUR-COMPUTER-IP:8000 (allow it through the firewall).
Create a private room, then share its code or link (open the game by IP address, not localhost, so the link works for others).
Rooms and notes are saved in backend/rooms.json; back that file up. The owner key is kept in the creator's browser.

To test alone, use two browser windows side by side.

Controls: WASD move, Shift sprint, Space jump, E dance, drag to turn the camera.
T or the Chat button opens chat (Enter sends, Esc closes). Hold hands is now the - key.
Chat is relayed live and never saved; the history stays until the page is reloaded.
