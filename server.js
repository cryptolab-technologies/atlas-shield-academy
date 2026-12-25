const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 8096;
const ROOT = __dirname;
const NB="http://127.0.0.1:8098";

async function nb(pathname,method,body,token){const r=await fetch(NB+pathname,{method,headers:{"Content-Type":"application/json",...(token?{Authorization:token}:{})},body:body?JSON.stringify(body):undefined});const t=await r.text();let j={};try{j=JSON.parse(t)}catch{}return[r.status,j]}
async function adminToken(){const[,a]=await nb("/api/collections/_superusers/auth-with-password","POST",{identity:"archer-admin@atlas-shield.local",password:process.env.NOVABASE_ADMIN_PASSWORD});return a.token}
function safeStudent(u){return{matric:u.matric,fullName:u.fullName,email:u.email,country:u.country,faculty:u.faculty,department:u.department,programme:u.programme,studyLevel:u.studyLevel,validity:"NOV 2026 TO OCT 2028"}}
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
function newMatric(){return "ASA/26/"+String(1000+Math.floor(Math.random()*9000))}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");

  if (req.method === "POST" && url.pathname === "/api/register") {
    const b = await readBody(req);
    const required = ["fullName", "email", "password", "country", "faculty", "department", "programme", "studyLevel"];
    for (const f of required) if (!b[f]) return sendJson(res, 400, { error: "Missing field: " + f });
    const token = await adminToken();
    const matric = newMatric();
    const [code,u] = await nb("/api/collections/students/records","POST",{email:b.email,password:b.password,passwordConfirm:b.password,matric,fullName:b.fullName,country:b.country,faculty:b.faculty,department:b.department,programme:b.programme,studyLevel:b.studyLevel},token);
    if(code>=400) return sendJson(res,409,{error:"An account with this email already exists. Please log in."});
    return sendJson(res,201,{student:safeStudent(u)});
  }

  if (req.method === "POST" && url.pathname === "/api/login") {
    const b = await readBody(req);
    if (!b.identifier || !b.password) return sendJson(res,400,{error:"Enter your matric number or email and password."});
    let email=b.identifier;
    if(!String(email).includes("@")){const token=await adminToken();const[,list]=await nb("/api/collections/students/records?filter="+encodeURIComponent('matric="'+b.identifier+'"'),"GET",null,token);if(!list.items||!list.items[0])return sendJson(res,401,{error:"No student record found for that matric number or email."});email=list.items[0].email}
    const [code,a]=await nb("/api/collections/students/auth-with-password","POST",{identity:email,password:b.password});
    if(code>=400)return sendJson(res,401,{error:"Incorrect password."});
    return sendJson(res,200,{student:safeStudent(a.record)});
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
