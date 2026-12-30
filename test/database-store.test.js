const assert = require("node:assert/strict");
const test = require("node:test");
const { createDatabaseStore } = require("../database-store");

function createFakeSqlClient() {
  let record = null;
  return async (strings, ...values) => {
    const query = strings.join(" ").replace(/\s+/g, " ").trim().toUpperCase();
    if (query.startsWith("CREATE TABLE")) return [];
    if (query.startsWith("INSERT INTO")) {
      if (!record) record = { revision: 0, payload: JSON.parse(values[0]) };
      return [];
    }
    if (query.startsWith("SELECT REVISION")) {
      return record ? [{ ...record }] : [];
    }
    if (query.startsWith("UPDATE")) {
      if (!record || record.revision !== Number(values[1])) return [];
      record = {
        revision: record.revision + 1,
        payload: JSON.parse(values[0])
      };
      return [{ revision: record.revision }];
    }
    throw new Error("Unexpected SQL query in database store test.");
  };
}

test("keeps concurrent sign-ins when database writes race", async () => {
  const store = createDatabaseStore(
    "postgresql://test",
    async () => ({
      students: [{ id: "student-1" }],
      owners: { "student-1": { email: "student@example.com" } },
      users: []
    }),
    () => createFakeSqlClient()
  );
  await store.initialize();

  await Promise.all([
    store.recordLogin({
      id: "google:student-1",
      provider: "google",
      name: "Student One",
      email: "one@example.com"
    }),
    store.recordLogin({
      id: "github:student-2",
      provider: "github",
      name: "Student Two",
      email: "two@example.com"
    })
  ]);

  const state = await store.read();
  assert.deepEqual(state.students, [{ id: "student-1" }]);
  assert.deepEqual(state.owners, {
    "student-1": { email: "student@example.com" }
  });
  assert.deepEqual(state.users.map((user) => user.id).sort(), [
    "github:student-2",
    "google:student-1"
  ]);
});
