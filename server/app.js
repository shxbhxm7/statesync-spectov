import express from "express";
import cors from "cors";

export function createApp(pool) {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get("/api/health", (req, res) => {
    res.json({ ok: true });
  });

  app.get("/api/db-health", async (req, res) => {
    try {
      await pool.query("SELECT 1");

      res.json({
        ok: true,
        message: "Database connected successfully",
      });
    } catch (error) {
      console.error(error);

      res.status(503).json({
        ok: false,
        message: "Database connection failed",
      });
    }
  });

  return app;
}
