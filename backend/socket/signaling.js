const { Server } = require("socket.io");

function initSignaling(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || "http://localhost:5173",
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  // Map<roomId, Map<socketId, { name, role }>>
  const rooms = new Map();

  io.on("connection", (socket) => {
    console.log(`[Socket] Connected: ${socket.id}`);

    socket.on("join-room", ({ roomId, name, role }) => {
      if (!roomId || !name || !role) return;

      if (!rooms.has(roomId)) {
        rooms.set(roomId, new Map());
      }

      const roomUsers = rooms.get(roomId);

      // Enforce 1-on-1 limit
      if (roomUsers.size >= 2) {
        socket.emit("room-full");
        return;
      }

      const existingPeer = Array.from(roomUsers.values())[0] || null;

      roomUsers.set(socket.id, { name, role });
      socket.join(roomId);

      socket.emit("room-joined", { roomId, existingPeer });

      if (existingPeer) {
        socket.to(roomId).emit("peer-joined", {
          peer: { name, role },
        });
      }
    });

    socket.on("offer", ({ roomId, offer }) => {
      socket.to(roomId).emit("offer", { offer });
    });

    socket.on("answer", ({ roomId, answer }) => {
      socket.to(roomId).emit("answer", { answer });
    });

    socket.on("ice-candidate", ({ roomId, candidate }) => {
      socket.to(roomId).emit("ice-candidate", { candidate });
    });

    const handleLeave = (roomId) => {
      const roomUsers = rooms.get(roomId);
      if (!roomUsers) return;

      roomUsers.delete(socket.id);
      socket.to(roomId).emit("peer-left");
      socket.leave(roomId);

      if (roomUsers.size === 0) {
        rooms.delete(roomId);
      }
    };

    socket.on("leave-room", ({ roomId }) => handleLeave(roomId));

    socket.on("disconnecting", () => {
      for (const roomId of socket.rooms) {
        if (roomId !== socket.id) {
          handleLeave(roomId);
        }
      }
    });

    socket.on("disconnect", () => {
      console.log(`[Socket] Disconnected: ${socket.id}`);
    });
  });

  return io;
}

module.exports = initSignaling;