const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createUserStore } = require("../user-store");

test("initializes, inserts, and updates signed-in accounts", async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "squad140-users-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const usersFile = path.join(directory, "users.json");
  const store = createUserStore(usersFile);

  await store.initialize();
  assert.deepEqual(JSON.parse(await fs.readFile(usersFile, "utf8")), []);

  const user = {
    id: "google:student-1",
    provider: "google",
    name: "Student One",
    email: "student@example.com"
  };
  const firstLogin = await store.recordLogin(user);
  const updatedLogin = await store.recordLogin({ ...user, name: "Student Updated" });
  const records = JSON.parse(await fs.readFile(usersFile, "utf8"));

  assert.equal(records.length, 1);
  assert.equal(records[0].id, user.id);
  assert.equal(records[0].name, "Student Updated");
  assert.equal(records[0].email, user.email);
  assert.equal(records[0].createdAt, firstLogin.createdAt);
  assert.equal(records[0].lastLoginAt, updatedLogin.lastLoginAt);
  assert.ok(Number.isFinite(Date.parse(records[0].lastLoginAt)));
  assert.ok(
    Date.parse(updatedLogin.lastLoginAt) >= Date.parse(firstLogin.lastLoginAt)
  );
});

test("serializes concurrent sign-ins without dropping accounts", async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "squad140-users-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const usersFile = path.join(directory, "users.json");
  const store = createUserStore(usersFile);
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

  const records = JSON.parse(await fs.readFile(usersFile, "utf8"));
  assert.deepEqual(records.map((record) => record.id).sort(), [
    "github:student-2",
    "google:student-1"
  ]);
});
