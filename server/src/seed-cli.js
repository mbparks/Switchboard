// seed-cli.js — `npm run seed`. Re-initializes the database to factory content.
import { initDb, seed } from "./db.js";

initDb();
seed();
console.log("SWITCHBOARD database re-seeded to factory content.");
