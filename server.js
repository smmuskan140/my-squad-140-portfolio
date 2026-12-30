require("dotenv").config();

const http = require("node:http");
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const { createDatabaseStore } = require("./database-store");
const { createUserStore } = require("./user-store");

const ROOT = __dirname;
const DATA_DIRECTORY = process.env.DATA_DIRECTORY
  ? path.resolve(process.env.DATA_DIRECTORY)
  : path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIRECTORY, "students.json");
const OWNERS_FILE = path.join(DATA_DIRECTORY, "profile-owners.json");
const USERS_FILE = path.join(DATA_DIRECTORY, "users.json");
const MAX_BODY_BYTES = 3 * 1024 * 1024;
const MAX_PHOTO_CHARS = 2 * 1024 * 1024;
const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === "production"
  || process.env.VERCEL_ENV === "production";
const HOST = process.env.HOST || (IS_PRODUCTION ? "0.0.0.0" : "127.0.0.1");
const VERCEL_HOST = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
const BASE_URL = new URL(
  process.env.BASE_URL
    || process.env.RENDER_EXTERNAL_URL
    || (VERCEL_HOST ? `https://${VERCEL_HOST}` : `http://127.0.0.1:${PORT}`)
);
const SESSION_COOKIE = "squad140_session";
const SESSION_LIFETIME = 60 * 60 * 24 * 7;
const COOKIE_SECURE = BASE_URL.protocol === "https:";
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("base64url");
const databaseStore = process.env.DATABASE_URL
  ? createDatabaseStore(process.env.DATABASE_URL, loadInitialState)
  : null;
const userStore = databaseStore || createUserStore(USERS_FILE);
const PROVIDERS = {
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET
  },
  github: {
    clientId: process.env.GITHUB_CLIENT_ID,
    clientSecret: process.env.GITHUB_CLIENT_SECRET
  }
};
const STATIC_FILES = {
  "/": { name: "squad.html", type: "text/html; charset=utf-8" },
  "/squad.html": { name: "squad.html", type: "text/html; charset=utf-8" },
  "/squad.css": { name: "squad.css", type: "text/css; charset=utf-8" },
  "/squad.js": { name: "squad.js", type: "text/javascript; charset=utf-8" },
  "/assets/red-poppies.jpg": { name: "assets/red-poppies.jpg", type: "image/jpeg" }
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

let storeQueue = Promise.resolve();
let storeInitialization;
let arcticPromise;

function sendJson(response, status, value) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin"
  });
  response.end(JSON.stringify(value));
}

function sendRedirect(response, location) {
  response.writeHead(302, {
    location,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin"
  });
  response.end();
}

function appendCookie(response, cookie) {
  const current = response.getHeader("set-cookie");
  const cookies = Array.isArray(current) ? current : current ? [current] : [];
  response.setHeader("set-cookie", [...cookies, cookie]);
}

function setCookie(response, name, value, maxAge) {
  const secure = COOKIE_SECURE ? "; Secure" : "";
  appendCookie(
    response,
    `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`
  );
}

function clearCookie(response, name) {
  const secure = COOKIE_SECURE ? "; Secure" : "";
  appendCookie(
    response,
    `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`
  );
}

function readCookies(request) {
  const cookies = new Map();
  for (const part of (request.headers.cookie || "").split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    const name = part.slice(0, separator).trim();
    const rawValue = part.slice(separator + 1).trim();
    try {
      cookies.set(name, decodeURIComponent(rawValue));
    } catch {
      continue;
    }
  }
  return cookies;
}

function encodeSession(user) {
  const key = crypto.createHash("sha256").update(SESSION_SECRET).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(SESSION_COOKIE));
  const payload = Buffer.from(JSON.stringify({
    id: user.id,
    provider: user.provider,
    name: user.name,
    email: user.email,
    expiresAt: Math.floor(Date.now() / 1000) + SESSION_LIFETIME
  }));
  const encrypted = Buffer.concat([cipher.update(payload), cipher.final()]);
  return [
    "v1",
    iv.toString("base64url"),
    encrypted.toString("base64url"),
    cipher.getAuthTag().toString("base64url")
  ].join(".");
}

function decodeSession(request) {
  const rawSession = readCookies(request).get(SESSION_COOKIE);
  if (!rawSession) return null;

  try {
    const parts = rawSession.split(".");
    if (parts.length !== 4 || parts[0] !== "v1") return null;
    const key = crypto.createHash("sha256").update(SESSION_SECRET).digest();
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(parts[1], "base64url")
    );
    decipher.setAAD(Buffer.from(SESSION_COOKIE));
    decipher.setAuthTag(Buffer.from(parts[3], "base64url"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(parts[2], "base64url")),
      decipher.final()
    ]);
    const user = JSON.parse(decrypted.toString("utf8"));
    if (
      typeof user.id !== "string"
      || typeof user.email !== "string"
      || typeof user.name !== "string"
      || !["google", "github"].includes(user.provider)
      || !Number.isInteger(user.expiresAt)
      || user.expiresAt <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return user;
  } catch {
    return null;
  }
}

function readJsonBody(request) {
  let parsedBody;
  try {
    parsedBody = request.body;
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.");
  }
  if (parsedBody !== undefined) {
    if (parsedBody === null) {
      throw new HttpError(400, "A JSON request body is required.");
    }
    if (Buffer.isBuffer(parsedBody)) {
      if (parsedBody.length > MAX_BODY_BYTES) {
        throw new HttpError(413, "Request body is too large.");
      }
      try {
        return Promise.resolve(JSON.parse(parsedBody.toString("utf8")));
      } catch {
        throw new HttpError(400, "Request body must be valid JSON.");
      }
    }
    if (typeof parsedBody === "string") {
      if (Buffer.byteLength(parsedBody) > MAX_BODY_BYTES) {
        throw new HttpError(413, "Request body is too large.");
      }
      try {
        return Promise.resolve(JSON.parse(parsedBody));
      } catch {
        throw new HttpError(400, "Request body must be valid JSON.");
      }
    }
    if (Buffer.byteLength(JSON.stringify(parsedBody)) > MAX_BODY_BYTES) {
      throw new HttpError(413, "Request body is too large.");
    }
    return Promise.resolve(parsedBody);
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;

    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      if (!tooLarge) chunks.push(chunk);
    });

    request.on("end", () => {
      if (tooLarge) {
        reject(new HttpError(413, "Request body is too large."));
        return;
      }
      if (size === 0) {
        reject(new HttpError(400, "A JSON request body is required."));
        return;
      }

      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new HttpError(400, "Request body must be valid JSON."));
      }
    });
    request.on("error", reject);
  });
}

function readString(source, field, maxLength, required = false) {
  const value = source[field] === undefined ? "" : source[field];
  if (typeof value !== "string") {
    throw new HttpError(400, `${field} must be a string.`);
  }
  const cleanValue = value.trim();
  if (required && !cleanValue) {
    throw new HttpError(400, `${field} is required.`);
  }
  if (cleanValue.length > maxLength) {
    throw new HttpError(400, `${field} must be ${maxLength} characters or fewer.`);
  }
  return cleanValue;
}

function validateWebUrl(value, field) {
  if (!value) return;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new Error("Unsupported protocol");
    }
  } catch {
    throw new HttpError(400, `${field} must be a valid HTTP or HTTPS URL.`);
  }
}

function validatePhoto(value) {
  if (!value) return "";
  const prefix = "data:image/jpeg;base64,";
  if (
    typeof value !== "string"
    || value.length > MAX_PHOTO_CHARS
    || !value.startsWith(prefix)
  ) {
    throw new HttpError(400, "Photo must be a resized JPEG image smaller than 1.5 MB.");
  }
  const encoded = value.slice(prefix.length);
  const bytes = Buffer.from(encoded, "base64");
  if (!bytes.length || bytes.toString("base64") !== encoded) {
    throw new HttpError(400, "Photo data is not valid base64.");
  }
  return value;
}

function validateStudent(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "Student details must be a JSON object.");
  }
  const student = {
    name: readString(value, "name", 60, true),
    tagline: readString(value, "tagline", 80),
    project: readString(value, "project", 80, true),
    description: readString(value, "description", 240),
    github: readString(value, "github", 200),
    projectUrl: readString(value, "projectUrl", 200),
    photo: validatePhoto(value.photo === undefined ? "" : value.photo)
  };
  validateWebUrl(student.github, "github");
  validateWebUrl(student.projectUrl, "projectUrl");
  return student;
}

function validateStudents(students) {
  if (!Array.isArray(students)) {
    throw new Error("data/students.json must contain a JSON array.");
  }

  const ids = new Set();
  return students.map((student) => {
    if (!student || typeof student.id !== "string" || ids.has(student.id)) {
      throw new Error("Every saved student must have a unique string id.");
    }
    ids.add(student.id);
    return { id: student.id, ...validateStudent(student) };
  });
}

async function readStudentsFile(file = DATA_FILE) {
  const contents = await fs.readFile(file, "utf8");
  return validateStudents(JSON.parse(contents));
}

function validateOwners(owners) {
  if (!owners || typeof owners !== "object" || Array.isArray(owners)) {
    throw new Error("data/profile-owners.json must contain a JSON object.");
  }
  for (const owner of Object.values(owners)) {
    if (
      !owner
      || typeof owner !== "object"
      || (owner.userId !== undefined && typeof owner.userId !== "string")
      || (owner.email !== undefined && typeof owner.email !== "string")
    ) {
      throw new Error("Student ownership entries contain invalid values.");
    }
  }
  return owners;
}

async function readOwnersFile(file = OWNERS_FILE) {
  let contents;
  try {
    contents = await fs.readFile(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }

  return validateOwners(JSON.parse(contents));
}

async function loadInitialState() {
  const [students, owners] = await Promise.all([
    readStudentsFile(path.join(ROOT, "data", "students.json")),
    readOwnersFile(path.join(ROOT, "data", "profile-owners.json"))
  ]);
  return { students, owners, users: [] };
}

async function readProfileState() {
  if (databaseStore) {
    const state = await databaseStore.read();
    return {
      students: validateStudents(state.students),
      owners: validateOwners(state.owners)
    };
  }
  const [students, owners] = await Promise.all([
    readStudentsFile(),
    readOwnersFile()
  ]);
  return { students, owners };
}

async function writeJsonAtomic(file, value) {
  const temporaryFile = path.join(DATA_DIRECTORY, `.data-${crypto.randomUUID()}.tmp`);
  try {
    await fs.writeFile(temporaryFile, `${JSON.stringify(value, null, 2)}\n`, "utf8");
    await fs.rename(temporaryFile, file);
  } finally {
    try {
      await fs.unlink(temporaryFile);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
}

function withStoreLock(operation) {
  const result = storeQueue.then(operation);
  storeQueue = result.then(() => undefined, () => undefined);
  return result;
}

async function updateProfileState(changeState) {
  if (databaseStore) {
    return databaseStore.update((payload) => {
      const current = {
        ...payload,
        students: validateStudents(payload.students),
        owners: validateOwners(payload.owners)
      };
      return changeState(current);
    });
  }

  return withStoreLock(async () => {
    const current = await readProfileState();
    const change = await changeState({ ...current, users: [] });
    await writeJsonAtomic(DATA_FILE, change.state.students);
    try {
      await writeJsonAtomic(OWNERS_FILE, change.state.owners);
    } catch (error) {
      await writeJsonAtomic(DATA_FILE, current.students);
      throw error;
    }
    return change.result;
  });
}

function canEditStudent(studentId, owners, user) {
  if (!user) return false;
  const owner = owners[studentId];
  return Boolean(
    owner
    && (
      owner.userId === user.id
      || (owner.email && owner.email.toLowerCase() === user.email.toLowerCase())
    )
  );
}

function publicStudent(student, owners, user) {
  return { ...student, canEdit: canEditStudent(student.id, owners, user) };
}

function requireUser(request) {
  const user = decodeSession(request);
  if (!user) throw new HttpError(401, "Sign in before editing a student profile.");
  return user;
}

function requireSameOrigin(request) {
  const origin = request.headers.origin;
  if (!origin) throw new HttpError(403, "A same-origin browser request is required.");
  let requestOrigin;
  try {
    requestOrigin = new URL(origin).origin;
  } catch {
    throw new HttpError(403, "Request origin is not valid.");
  }
  if (requestOrigin !== BASE_URL.origin) {
    throw new HttpError(403, "Cross-origin changes are not allowed.");
  }
}

async function loadArctic() {
  if (!arcticPromise) arcticPromise = import("arctic");
  return arcticPromise;
}

function providerIsConfigured(name) {
  const provider = PROVIDERS[name];
  return Boolean(provider.clientId && provider.clientSecret);
}

function providerCallbackUrl(name) {
  return new URL(`/auth/${name}/callback`, BASE_URL).toString();
}

function stateCookieName(name) {
  return `squad140_oauth_state_${name}`;
}

function verifierCookieName(name) {
  return `squad140_oauth_verifier_${name}`;
}

async function beginOAuth(name, response) {
  if (!providerIsConfigured(name)) {
    throw new HttpError(503, `${name} sign-in is not configured on this server.`);
  }
  const arctic = await loadArctic();
  const state = arctic.generateState();
  let verifier = "";
  let authorizationUrl;

  if (name === "google") {
    verifier = arctic.generateCodeVerifier();
    const provider = new arctic.Google(
      PROVIDERS.google.clientId,
      PROVIDERS.google.clientSecret,
      providerCallbackUrl(name)
    );
    authorizationUrl = provider.createAuthorizationURL(
      state,
      verifier,
      ["openid", "email", "profile"]
    );
  } else {
    const provider = new arctic.GitHub(
      PROVIDERS.github.clientId,
      PROVIDERS.github.clientSecret,
      providerCallbackUrl(name)
    );
    authorizationUrl = provider.createAuthorizationURL(
      state,
      ["read:user", "user:email"]
    );
  }

  setCookie(response, stateCookieName(name), state, 300);
  if (verifier) setCookie(response, verifierCookieName(name), verifier, 300);
  sendRedirect(response, authorizationUrl.toString());
}

async function providerJson(url, accessToken, providerName) {
  const result = await fetch(url, {
    headers: {
      accept: "application/json",
      authorization: `Bearer ${accessToken}`,
      "user-agent": "Squad140Yearbook"
    },
    signal: AbortSignal.timeout(10000)
  });
  if (!result.ok) {
    throw new Error(`${providerName} could not verify the account.`);
  }
  return result.json();
}

async function getGoogleIdentity(accessToken) {
  const profile = await providerJson(
    "https://openidconnect.googleapis.com/v1/userinfo",
    accessToken,
    "Google"
  );
  if (
    typeof profile.sub !== "string"
    || typeof profile.email !== "string"
    || profile.email_verified !== true
  ) {
    throw new Error("Google did not return a verified email address.");
  }
  return {
    id: `google:${profile.sub}`,
    provider: "google",
    name: typeof profile.name === "string" && profile.name.trim()
      ? profile.name.trim().slice(0, 100)
      : profile.email,
    email: profile.email.trim().toLowerCase()
  };
}

async function getGitHubIdentity(accessToken) {
  const profile = await providerJson(
    "https://api.github.com/user",
    accessToken,
    "GitHub"
  );
  if (typeof profile.id !== "number") {
    throw new Error("GitHub did not return a valid account id.");
  }
  const emailList = await providerJson(
    "https://api.github.com/user/emails",
    accessToken,
    "GitHub"
  );
  if (!Array.isArray(emailList)) {
    throw new Error("GitHub did not return its verified email list.");
  }
  const email = emailList.find((entry) => entry.primary && entry.verified)
    || emailList.find((entry) => entry.verified);
  if (!email || typeof email.email !== "string") {
    throw new Error("Add a verified email to your GitHub account before signing in.");
  }
  return {
    id: `github:${profile.id}`,
    provider: "github",
    name: typeof profile.name === "string" && profile.name.trim()
      ? profile.name.trim().slice(0, 100)
      : typeof profile.login === "string" && profile.login.trim()
        ? profile.login.trim().slice(0, 100)
        : email.email.trim(),
    email: email.email.trim().toLowerCase()
  };
}

async function finishOAuth(name, request, response, url) {
  let loginError = false;
  try {
    if (url.searchParams.has("error")) {
      throw new Error("The provider declined sign-in.");
    }
    const cookies = readCookies(request);
    const expectedState = cookies.get(stateCookieName(name));
    const receivedState = url.searchParams.get("state");
    const stateMatches = expectedState
      && receivedState
      && Buffer.byteLength(expectedState) === Buffer.byteLength(receivedState)
      && crypto.timingSafeEqual(Buffer.from(expectedState), Buffer.from(receivedState));
    if (!stateMatches) throw new Error("OAuth state validation failed.");

    const code = url.searchParams.get("code");
    if (!code) throw new Error("OAuth authorization code is missing.");

    const arctic = await loadArctic();
    const provider = name === "google"
      ? new arctic.Google(
        PROVIDERS.google.clientId,
        PROVIDERS.google.clientSecret,
        providerCallbackUrl(name)
      )
      : new arctic.GitHub(
        PROVIDERS.github.clientId,
        PROVIDERS.github.clientSecret,
        providerCallbackUrl(name)
      );
    const tokens = name === "google"
      ? await provider.validateAuthorizationCode(
        code,
        cookies.get(verifierCookieName(name)) || ""
      )
      : await provider.validateAuthorizationCode(code);
    const user = name === "google"
      ? await getGoogleIdentity(tokens.accessToken())
      : await getGitHubIdentity(tokens.accessToken());
    await userStore.recordLogin(user);
    setCookie(response, SESSION_COOKIE, encodeSession(user), SESSION_LIFETIME);
  } catch (error) {
    loginError = true;
    console.error(`OAuth sign-in failed for ${name}: ${error.message}`);
  }

  clearCookie(response, stateCookieName(name));
  clearCookie(response, verifierCookieName(name));
  const destination = new URL("/", BASE_URL);
  if (loginError) destination.searchParams.set("signin", "failed");
  sendRedirect(response, destination.toString());
}

async function handleApi(request, response, pathname) {
  if (pathname === "/api/session" && request.method === "GET") {
    const user = decodeSession(request);
    sendJson(response, 200, {
      user: user ? { id: user.id, provider: user.provider, name: user.name } : null,
      providers: {
        google: providerIsConfigured("google"),
        github: providerIsConfigured("github")
      }
    });
    return;
  }

  if (pathname === "/api/students" && request.method === "GET") {
    const { students, owners } = await readProfileState();
    const user = decodeSession(request);
    sendJson(response, 200, students.map((student) => publicStudent(student, owners, user)));
    return;
  }

  if (pathname === "/api/students" && request.method === "POST") {
    requireSameOrigin(request);
    const user = requireUser(request);
    const student = validateStudent(await readJsonBody(request));
    const savedStudent = await updateProfileState((state) => {
      const { students, owners } = state;
      const alreadyHasProfile = Object.values(owners).some((owner) => (
        owner.userId === user.id
        || (owner.email && owner.email.toLowerCase() === user.email.toLowerCase())
      ));
      if (alreadyHasProfile) {
        throw new HttpError(409, "Your verified account already has a profile in this yearbook.");
      }

      const record = { id: crypto.randomUUID(), ...student };
      const nextOwners = {
        ...owners,
        [record.id]: { userId: user.id, email: user.email }
      };
      return {
        state: {
          ...state,
          students: [...students, record],
          owners: nextOwners
        },
        result: publicStudent(record, nextOwners, user)
      };
    });
    sendJson(response, 201, { student: savedStudent });
    return;
  }

  const match = pathname.match(/^\/api\/students\/([^/]+)$/);
  if (match && (request.method === "PUT" || request.method === "DELETE")) {
    requireSameOrigin(request);
    const user = requireUser(request);
    let id;
    try {
      id = decodeURIComponent(match[1]);
    } catch {
      throw new HttpError(400, "Student id is not valid.");
    }

    const student = request.method === "PUT"
      ? validateStudent(await readJsonBody(request))
      : null;
    const result = await updateProfileState((state) => {
      const { students, owners } = state;
      const index = students.findIndex((entry) => entry.id === id);
      if (index === -1) throw new HttpError(404, "Student was not found.");
      if (!canEditStudent(id, owners, user)) {
        throw new HttpError(403, "Only the owner of this profile can change it.");
      }

      if (request.method === "PUT") {
        const record = { id, ...student };
        const nextStudents = [...students];
        nextStudents[index] = record;
        const owner = owners[id];
        const nextOwners = owner.userId
          ? owners
          : { ...owners, [id]: { ...owner, userId: user.id } };
        return {
          state: { ...state, students: nextStudents, owners: nextOwners },
          result: { student: publicStudent(record, nextOwners, user) }
        };
      }

      const deleted = students[index];
      const nextStudents = students.filter((entry) => entry.id !== id);
      const remainingOwners = { ...owners };
      delete remainingOwners[id];
      return {
        state: { ...state, students: nextStudents, owners: remainingOwners },
        result: { student: publicStudent(deleted, owners, user) }
      };
    });
    sendJson(response, 200, result);
    return;
  }

  sendJson(response, 404, { error: "API route was not found." });
}

async function serveStatic(pathname, request, response) {
  const file = STATIC_FILES[pathname];
  if (!file) return false;
  if (request.method !== "GET" && request.method !== "HEAD") {
    sendJson(response, 405, { error: "Method not allowed." });
    return true;
  }

  const contents = await fs.readFile(path.join(ROOT, file.name));
  response.writeHead(200, {
    "content-type": file.type,
    "content-length": contents.length,
    "cache-control": "no-cache",
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    "x-frame-options": "DENY"
  });
  response.end(request.method === "HEAD" ? undefined : contents);
  return true;
}

async function handleRequest(request, response) {
  try {
    await ensureStore();
    let url = new URL(request.url, BASE_URL);
    const rewrittenRoute = url.searchParams.get("__route");
    if (rewrittenRoute) {
      const originalUrl = new URL(rewrittenRoute, BASE_URL);
      for (const [key, value] of url.searchParams) {
        if (key !== "__route") originalUrl.searchParams.append(key, value);
      }
      url = originalUrl;
    }

    if (url.pathname.startsWith("/api/")) {
      await handleApi(request, response, url.pathname);
      return;
    }
    if (url.pathname === "/auth/google" && request.method === "GET") {
      await beginOAuth("google", response);
      return;
    }
    if (url.pathname === "/auth/github" && request.method === "GET") {
      await beginOAuth("github", response);
      return;
    }
    const callback = url.pathname.match(/^\/auth\/(google|github)\/callback$/);
    if (callback && request.method === "GET") {
      const name = callback[1];
      if (!providerIsConfigured(name)) {
        throw new HttpError(503, `${name} sign-in is not configured on this server.`);
      }
      await finishOAuth(name, request, response, url);
      return;
    }
    if (url.pathname === "/auth/logout" && request.method === "POST") {
      requireSameOrigin(request);
      clearCookie(response, SESSION_COOKIE);
      sendJson(response, 200, { ok: true });
      return;
    }
    if (await serveStatic(url.pathname, request, response)) return;
    sendJson(response, 404, { error: "Page was not found." });
  } catch (error) {
    if (response.headersSent) {
      response.destroy(error);
      return;
    }
    if (error instanceof HttpError) {
      sendJson(response, error.status, { error: error.message });
      return;
    }
    console.error(error);
    sendJson(response, 500, { error: "The server could not complete that request." });
  }
}

const server = http.createServer(handleRequest);

async function initializeStore() {
  if (process.env.VERCEL && !databaseStore) {
    throw new HttpError(503, "Configure DATABASE_URL to connect the Vercel deployment to Neon.");
  }
  if (IS_PRODUCTION) {
    if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
      throw new HttpError(503, "Set SESSION_SECRET to at least 32 characters in production.");
    }
    if (BASE_URL.protocol !== "https:") {
      throw new HttpError(503, "Set the production base URL to the public HTTPS address.");
    }
  }
  if (databaseStore) {
    await databaseStore.initialize();
    return;
  }

  await fs.mkdir(DATA_DIRECTORY, { recursive: true });
  try {
    await readStudentsFile();
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    await fs.writeFile(DATA_FILE, "[]\n", { encoding: "utf8", flag: "wx" });
  }
  try {
    await readOwnersFile();
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    await fs.writeFile(OWNERS_FILE, "{}\n", { encoding: "utf8", flag: "wx" });
  }
  await userStore.initialize();
}

async function ensureStore() {
  if (!storeInitialization) storeInitialization = initializeStore();
  try {
    await storeInitialization;
  } catch (error) {
    storeInitialization = null;
    throw error;
  }
}

async function start() {
  if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    throw new Error("PORT must be a whole number between 1 and 65535.");
  }
  await ensureStore();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(PORT, HOST, () => {
      server.removeListener("error", reject);
      resolve();
    });
  });
  console.log(`Squad 140 is running at ${BASE_URL.origin}`);
  if (databaseStore) {
    console.log("Profiles, ownership mappings, and accounts are saved in Neon Postgres.");
  } else {
    console.log(`Student profiles are saved in ${path.relative(ROOT, DATA_FILE)}.`);
    console.log(`Signed-in accounts are saved in ${path.relative(ROOT, USERS_FILE)}.`);
  }
  if (!providerIsConfigured("google") && !providerIsConfigured("github")) {
    console.log("OAuth is not configured yet; add provider credentials to .env before signing in.");
  }
}

if (require.main === module) {
  start().catch((error) => {
    console.error("Could not start the Squad 140 server:", error);
    process.exitCode = 1;
  });
}

module.exports = { handleRequest, start };
