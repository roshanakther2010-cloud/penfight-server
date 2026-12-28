const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
app.get("/", (_req, res) => res.send("Pen Fight multiplayer server v3 is running."));
app.get("/health", (_req, res) => res.json({ ok: true, game: "Pen Fight", modes: ["1v1", "2v2", "4x1"] }));

const httpServer = http.createServer(app);
const io = new Server(httpServer, { cors: { origin: "*" }, transports: ["websocket", "polling"] });
const rooms = new Map();
const PORT = process.env.PORT || 3000;

const MODES = {
  "1v1": { players: 2, teams: 2 },
  "2v2": { players: 4, teams: 2 },
  "4x1": { players: 4, teams: 4 }
};

function makeCode() {
  let code;
  do { code = String(crypto.randomInt(1000, 10000)); } while (rooms.has(code));
  return code;
}
function roomInfo(room) {
  const cfg = MODES[room.mode];
  const counts = Array(cfg.teams).fill(0);
  room.players.forEach((id, i) => { counts[room.mode === "2v2" ? Math.floor(i / 2) : i]++; });
  return { code: room.code, mode: room.mode, players: room.players.length,
    maxPlayers: cfg.players, teams: counts,
    status: room.players.length === cfg.players ? "ready" : "waiting" };
}
function identity(room, socketId) {
  const player = room.players.indexOf(socketId);
  const team = room.mode === "2v2" ? Math.floor(player / 2) : player;
  return { player, team, mode: room.mode };
}
function leaveRoom(socket) {
  const code = socket.data.roomCode;
  if (!code) return;
  const room = rooms.get(code);
  socket.data.roomCode = null;
  if (room) {
    room.players = room.players.filter(id => id !== socket.id);
    if (!room.players.length) rooms.delete(code);
    else io.to(code).emit("room:status", roomInfo(room));
    socket.to(code).emit("player:left", { remaining: room.players.length });
  }
  socket.leave(code);
}
function validMode(mode) { return Object.prototype.hasOwnProperty.call(MODES, mode); }

io.on("connection", socket => {
  socket.on("room:create", (requestedMode, ack = () => {}) => {
    // Accept callback-only clients as 1v1.
    if (typeof requestedMode === "function") { ack = requestedMode; requestedMode = "1v1"; }
    const mode = validMode(requestedMode) ? requestedMode : "1v1";
    leaveRoom(socket);
    const code = makeCode();
    const room = { code, mode, players: [socket.id], createdAt: Date.now() };
    rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;
    ack({ ok: true, code, ...identity(room, socket.id), ...roomInfo(room) });
    io.to(code).emit("room:status", roomInfo(room));
  });

  socket.on("room:join", (rawCode, ack = () => {}) => {
    const code = String(rawCode || "").replace(/\D/g, "").slice(0, 4);
    const room = rooms.get(code);
    if (!room) return ack({ ok: false, error: "Room not found." });
    const cfg = MODES[room.mode];
    if (room.players.length >= cfg.players) return ack({ ok: false, error: "Room is full." });
    if (socket.data.roomCode) leaveRoom(socket);
    room.players.push(socket.id);
    socket.join(code);
    socket.data.roomCode = code;
    ack({ ok: true, code, ...identity(room, socket.id), ...roomInfo(room) });
    io.to(code).emit("room:status", roomInfo(room));
    if (room.players.length === cfg.players) {
      io.to(code).emit("match:ready", {
        ...roomInfo(room),
        roster: room.players.map(id => ({ ...identity(room, id) }))
      });
    }
  });

  socket.on("game:input", payload => {
    const code = socket.data.roomCode;
    const room = code && rooms.get(code);
    if (!room || room.players.length !== MODES[room.mode].players) return;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return;
    socket.to(code).emit("game:input", { ...payload, ...identity(room, socket.id) });
  });
  socket.on("game:restart", () => {
    const code = socket.data.roomCode, room = code && rooms.get(code);
    if (room) io.to(code).emit("game:restart");
  });
  socket.on("room:leave", () => leaveRoom(socket));
  socket.on("disconnect", () => leaveRoom(socket));
});

httpServer.listen(PORT, "0.0.0.0", () => console.log(`Pen Fight v3 listening on ${PORT}`));
