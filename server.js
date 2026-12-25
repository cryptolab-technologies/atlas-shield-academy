const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 8096;
const ROOT = __dirname;
const DB = path.join(ROOT, "students.json");

function readStudents() {
  try { return JSON.parse(fs.readFileSync(DB, "utf8")); } catch { return []; }
}
function writeStudents(list) { fs.writeFileSync(DB, JSON.stringify(list, null, 2)); }
function hash(pw, salt) { return crypto.scryptSync(pw, salt, 64).toString("hex"); }
function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => { data += c; if (data.length > 1e6) req.destroy(); });
    req.on("end", () => { try { resolve(JSON.parse(data || "{}")); } catch { resolve({}); } });
  });
}
function newMatric(students) {
  let m;
  do { m = "ASA/26/" + String(1000 + Math.floor(Math.random() * 9000)); }
  while (students.some((s) => s.matric === m));
  return m;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");

  if (req.method === "POST" && url.pathname === "/api/register") {
    const b = await readBody(req);
    const required = ["fullName", "email", "password", "country", "faculty", "department", "programme", "studyLevel"];
    for (const f of required) if (!b[f]) return sendJson(res, 400, { error: "Missing field: " + f });
    const students = readStudents();
    if (students.some((s) => s.email.toLowerCase() === String(b.email).toLowerCase()))
      return sendJson(res, 409, { error: "An account with this email already exists. Please log in." });
    const salt = crypto.randomBytes(16).toString("hex");
    const student = {
      matric: newMatric(students),
      fullName: b.fullName, email: b.email, country: b.country,
      faculty: b.faculty, department: b.department, programme: b.programme,
      studyLevel: b.studyLevel, salt, passwordHash: hash(b.password, salt),
      registeredAt: new Date().toISOString(),
      validity: "NOV 2026 TO OCT 2028"
    };
    students.push(student);
    writeStudents(students);
    const { salt: _s, passwordHash: _p, ...safe } = student;
    return sendJson(res, 201, { student: safe });
  }

  if (req.method === "POST" && url.pathname === "/api/login") {
    const b = await readBody(req);
    if (!b.identifier || !b.password) return sendJson(res, 400, { error: "Enter your matric number or email and password." });
    const students = readStudents();
    const id = String(b.identifier).toLowerCase();
    const student = students.find((s) => s.email.toLowerCase() === id || s.matric.toLowerCase() === id);
    if (!student) return sendJson(res, 401, { error: "No student record found for that matric number or email." });
    const attempt = hash(b.password, student.salt);
    const ok = crypto.timingSafeEqual(Buffer.from(attempt, "hex"), Buffer.from(student.passwordHash, "hex"));
    if (!ok) return sendJson(res, 401, { error: "Incorrect password." });
    const { salt: _s, passwordHash: _p, ...safe } = student;
    return sendJson(res, 200, { student: safe });
  }

  if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
    const file = path.join(ROOT, "index.html");
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return fs.createReadStream(file).pipe(res);
  }
  if (req.method === "GET" && url.pathname === "/logo.png") {
    res.writeHead(200, { "Content-Type": "image/png" });
    return fs.createReadStream(path.join(ROOT, "logo.png")).pipe(res);
  }
  if (url.pathname === "/health") return sendJson(res, 200, { ok: true, school: "Atlas Shield Academy" });
  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not found");
});

server.listen(PORT, "0.0.0.0", () => console.log("Atlas Shield Academy listening on port " + PORT));
