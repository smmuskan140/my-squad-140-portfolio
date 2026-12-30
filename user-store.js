const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");

const PROVIDERS = new Set(["google", "github"]);

function recordLoginInArray(users, user) {
  if (
    !user
    || typeof user.id !== "string"
    || !user.id
    || !PROVIDERS.has(user.provider)
    || typeof user.name !== "string"
    || !user.name.trim()
    || typeof user.email !== "string"
    || !user.email.trim()
  ) {
    throw new Error("OAuth provider returned invalid account data.");
  }

  const validUsers = validateUsers(users);
  const existingIndex = validUsers.findIndex((entry) => entry.id === user.id);
  const existing = existingIndex === -1 ? null : validUsers[existingIndex];
  const timestamp = new Date().toISOString();
  const record = {
    id: user.id,
    provider: user.provider,
    name: user.name,
    email: user.email,
    createdAt: existing ? existing.createdAt : timestamp,
    lastLoginAt: timestamp
  };
  const updatedUsers = [...validUsers];
  if (existingIndex === -1) updatedUsers.push(record);
  else updatedUsers[existingIndex] = record;
  return { users: updatedUsers, record };
}

function validateUsers(users) {
  if (!Array.isArray(users)) {
    throw new Error("data/users.json must contain a JSON array.");
  }

  const ids = new Set();
  return users.map((user) => {
    if (
      !user
      || typeof user !== "object"
      || Array.isArray(user)
      || typeof user.id !== "string"
      || !user.id
      || !PROVIDERS.has(user.provider)
      || typeof user.name !== "string"
      || !user.name.trim()
      || typeof user.email !== "string"
      || !user.email.trim()
      || typeof user.createdAt !== "string"
      || Number.isNaN(Date.parse(user.createdAt))
      || typeof user.lastLoginAt !== "string"
      || Number.isNaN(Date.parse(user.lastLoginAt))
      || ids.has(user.id)
    ) {
      throw new Error("User account records contain invalid values.");
    }

    ids.add(user.id);
    return {
      id: user.id,
      provider: user.provider,
      name: user.name,
      email: user.email,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt
    };
  });
}

function createUserStore(usersFile) {
  const dataDirectory = path.dirname(usersFile);
  let queue = Promise.resolve();

  async function readUsers() {
    const contents = await fs.readFile(usersFile, "utf8");
    return validateUsers(JSON.parse(contents));
  }

  async function writeUsers(users) {
    const temporaryFile = path.join(dataDirectory, `.users-${crypto.randomUUID()}.tmp`);
    try {
      await fs.writeFile(temporaryFile, `${JSON.stringify(users, null, 2)}\n`, "utf8");
      await fs.rename(temporaryFile, usersFile);
    } finally {
      try {
        await fs.unlink(temporaryFile);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
  }

  async function initialize() {
    await fs.mkdir(dataDirectory, { recursive: true });
    try {
      await readUsers();
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      await fs.writeFile(usersFile, "[]\n", { encoding: "utf8", flag: "wx" });
    }
  }

  function recordLogin(user) {
    const result = queue.then(async () => {
      const users = await readUsers();
      const { users: updatedUsers, record } = recordLoginInArray(users, user);
      await writeUsers(updatedUsers);
      return record;
    });
    queue = result.then(() => undefined, () => undefined);
    return result;
  }

  return { initialize, recordLogin };
}

module.exports = { createUserStore, recordLoginInArray };
