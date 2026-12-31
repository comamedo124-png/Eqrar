import pg from "pg";
const { Client, Pool } = pg;

let runtimeEnv = null;
let pool = null;
let hyperdriveDb = null;

export function setDatabaseRuntime(env) {
  runtimeEnv = env || null;
}

export function getPool() {
  const hyperdriveUrl = runtimeEnv?.HYPERDRIVE?.connectionString;
  if (hyperdriveUrl) {
    if (!hyperdriveDb) {
      hyperdriveDb = {
        async query(...args) {
          const client = new Client({ connectionString: hyperdriveUrl });
          try {
            await client.connect();
            return await client.query(...args);
          } finally {
            await client.end().catch(() => {});
          }
        }
      };
    }
    return hyperdriveDb;
  }

  const databaseUrl = runtimeEnv?.DATABASE_URL ||
    (typeof process !== "undefined" ? process.env?.DATABASE_URL : "");
  if (!databaseUrl) throw new Error("DATABASE_URL or HYPERDRIVE binding is not configured");
  if (!pool) {
    pool = new Pool({
      connectionString: databaseUrl,
      ssl: { rejectUnauthorized: true },
      max: 5,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 10000
    });
  }
  return pool;
}
