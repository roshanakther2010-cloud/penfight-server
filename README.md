# Pen Fight Multiplayer Server v3

Supports three private-room formats:
- `1v1`: 2 players, 2 individual sides
- `2v2`: 4 players, two teams (players 1–2 blue/team 0; players 3–4 red/team 1)
- `4x1`: 4 players, four individual sides

Install/run (Node.js 18+):
```sh
npm install
npm start
```
Health endpoint: `/health`

Socket.IO client events:
- `room:create`, mode string `"1v1"`, `"2v2"` or `"4x1"`, acknowledgement callback
- `room:join`, four-digit code, acknowledgement callback
- listen to `room:status`, `match:ready`, `player:left`
- `game:input` relay is available after the room is full
- `room:leave`

Important: this is the server room/lobby and input-relay foundation. The existing HTML client must be modified to connect to Socket.IO, select the mode, map player/team indices to its pen physics, and synchronize authoritative game state. Server-side physics, turn validation, collision and scoring are still required before competitive public release. Add authentication, rate limiting, room expiry and reconnect handling before production.
