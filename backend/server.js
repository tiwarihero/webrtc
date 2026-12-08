require("dotenv").config();
const http = require("http");
const app = require("./app");
const initSignaling = require("./socket/signaling");

const PORT = process.env.PORT || 5000;

const server = http.createServer(app);
initSignaling(server);

server.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});