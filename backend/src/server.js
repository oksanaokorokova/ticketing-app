// Minimal backend for Stage 0.
// Right now it does ONE thing: answer a health-check request so we can
// confirm the backend container is alive and reachable. Application
// features (auth, teams, tickets...) come in later stages.

import express from "express";
import cookieParser from "cookie-parser";
import { runMigrations } from "./migrate.js";
import authRouter from "./routes/auth.js";
import teamsRouter from "./routes/teams.js";
import epicsRouter from "./routes/epics.js";
import ticketsRouter from "./routes/tickets.js";

const app = express();
const PORT = process.env.PORT || 3000;

// Parse incoming JSON request bodies into req.body.
app.use(express.json());
// Parse cookies from incoming requests into req.cookies.
app.use(cookieParser());

// Health-check endpoint. Returns a small JSON object saying "ok".
// The frontend calls this to prove the front <-> back connection works.
app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "backend" });
});

// Authentication routes (registration, and later login/verification).
app.use("/auth", authRouter);

// Team management routes (signed-in users only).
app.use("/teams", teamsRouter);

// Epic management routes (signed-in users only).
app.use("/epics", epicsRouter);

// Ticket management routes (signed-in users only).
app.use("/tickets", ticketsRouter);

// Apply database migrations first, then start accepting requests.
async function start() {
  await runMigrations();
  app.listen(PORT, () => {
    console.log(`Backend listening on port ${PORT}`);
  });
}

// Auto-start only when run directly (node src/server.js), not when imported.
// Tests import `app` and control migrations/listening themselves.
if (process.argv[1] && process.argv[1].endsWith("server.js")) {
  start().catch((err) => {
    console.error("Startup failed:", err);
    process.exit(1);
  });
}

export { app };
