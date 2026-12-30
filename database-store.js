const { neon } = require("@neondatabase/serverless");
const { recordLoginInArray } = require("./user-store");

const MAX_UPDATE_ATTEMPTS = 8;

function createDatabaseStore(connectionString, loadInitialState, createSqlClient = neon) {
  const sql = createSqlClient(connectionString);
  let initialization;

  async function initialize() {
    if (!initialization) {
      initialization = (async () => {
        await sql`
          CREATE TABLE IF NOT EXISTS squad140_app_state (
            id SMALLINT PRIMARY KEY CHECK (id = 1),
            revision BIGINT NOT NULL DEFAULT 0,
            payload JSONB NOT NULL
          )
        `;
        const payload = await loadInitialState();
        await sql`
          INSERT INTO squad140_app_state (id, revision, payload)
          VALUES (1, 0, ${JSON.stringify(payload)}::jsonb)
          ON CONFLICT (id) DO NOTHING
        `;
      })();
    }

    try {
      await initialization;
    } catch (error) {
      initialization = null;
      throw error;
    }
  }

  async function readRecord() {
    await initialize();
    const records = await sql`
      SELECT revision, payload
      FROM squad140_app_state
      WHERE id = 1
    `;
    if (records.length !== 1) {
      throw new Error("The application data row could not be loaded.");
    }
    const revision = Number(records[0].revision);
    if (!Number.isSafeInteger(revision)) {
      throw new Error("The application data revision is invalid.");
    }
    return { revision, payload: records[0].payload };
  }

  async function read() {
    const record = await readRecord();
    return record.payload;
  }

  async function update(changeState) {
    for (let attempt = 0; attempt < MAX_UPDATE_ATTEMPTS; attempt += 1) {
      const current = await readRecord();
      const change = await changeState(current.payload);
      if (!change || !change.state || typeof change.state !== "object") {
        throw new Error("The application data update is invalid.");
      }

      const updated = await sql`
        UPDATE squad140_app_state
        SET revision = revision + 1,
            payload = ${JSON.stringify(change.state)}::jsonb
        WHERE id = 1 AND revision = ${current.revision}
        RETURNING revision
      `;
      if (updated.length === 1) return change.result;
    }
    throw new Error("The application data changed too often. Retry the request.");
  }

  async function recordLogin(user) {
    return update((payload) => {
      const { users, record } = recordLoginInArray(payload.users, user);
      return {
        state: { ...payload, users },
        result: record
      };
    });
  }

  return { initialize, read, update, recordLogin };
}

module.exports = { createDatabaseStore };
