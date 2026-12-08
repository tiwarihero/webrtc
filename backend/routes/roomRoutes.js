const express = require("express");
const crypto = require("crypto");

const router = express.Router();

// POST /api/rooms — generate a new 1-on-1 room ID
router.post("/", (req, res) => {
  const roomId = crypto.randomBytes(4).toString("hex");
  res.status(201).json({ roomId });
});

module.exports = router;