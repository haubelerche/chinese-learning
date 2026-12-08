import { openDb } from "../src/server/db/sqlite";
import { migrate } from "../src/server/db/migrations";

const file = process.env.LEARNER_DB_PATH ?? "./data/learner.db";
const db = openDb(file);
const v = migrate(db);
db.close();
console.log(`learner.db (${file}) ở schema version ${v}.`);
