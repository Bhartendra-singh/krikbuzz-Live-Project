import "dotenv/config";
import http from "node:http";
import app from "./app.js";

// Port configuration
const PORT = process.env.PORT || 5000;

// Create HTTP server
const server = http.createServer(app);

// Start server
server.listen(PORT, () => {
  console.log("-------------------------------------");
  console.log("Krikbuzz Live Backend Started");
  console.log(`Server running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV}`);
  console.log(`Server URL: http://localhost:${PORT}`);
  console.log("-------------------------------------");
});

// Handle server errors
server.on("error", (error) => {
  console.error("Server Error:", error.message);
  process.exit(1);
});