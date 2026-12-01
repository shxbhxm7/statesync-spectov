import "dotenv/config";
import pool from "./db.js";
import { createApp } from "./app.js";

const PORT = process.env.PORT || 5000;

createApp(pool).listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
