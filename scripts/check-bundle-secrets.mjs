import fs from "node:fs";
import path from "node:path";

const DIST_DIR = path.resolve("frontend/dist");

const FORBIDDEN_PATTERNS = [
  { name: "Gemini API Key literal (AIza...)", regex: /AIza[0-9A-Za-z_-]{35}/g },
  { name: "Private key block", regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { name: "GEMINI_API_KEY reference", regex: /GEMINI_API_KEY/g },
  { name: "firebase-admin import", regex: /firebase-admin/g },
  { name: "@google/genai import", regex: /@google\/genai/g },
];

// Note: Firebase Web SDK public apiKey in frontend .env is an intentional Firebase project identifier,
// whereas GEMINI_API_KEY and service account private keys must NEVER exist in frontend/dist.
// Read VITE_FIREBASE_API_KEY from env or frontend/.env* files so it is whitelisted without printing it.
function loadPublicFirebaseKey() {
  if (process.env.VITE_FIREBASE_API_KEY) return process.env.VITE_FIREBASE_API_KEY.trim();
  const envCandidates = ["frontend/.env.local", "frontend/.env.production", "frontend/.env"];
  for (const relPath of envCandidates) {
    const absPath = path.resolve(relPath);
    if (!fs.existsSync(absPath)) continue;
    const lines = fs.readFileSync(absPath, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const match = line.match(/^\s*VITE_FIREBASE_API_KEY\s*=\s*(.+?)\s*$/);
      if (match && match[1]) {
        return match[1].replace(/^['"]|['"]$/g, "").trim();
      }
    }
  }
  return "";
}

const publicFirebaseKey = loadPublicFirebaseKey();

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

if (!fs.existsSync(DIST_DIR)) {
  console.error(`Error: ${DIST_DIR} does not exist. Run frontend build first.`);
  process.exit(1);
}

const files = walk(DIST_DIR).filter((f) => /\.(js|mjs|html|css|json)$/i.test(f));
const findings = [];

for (const file of files) {
  const content = fs.readFileSync(file, "utf8");
  for (const { name, regex } of FORBIDDEN_PATTERNS) {
    const matches = content.match(regex) || [];
    for (const match of matches) {
      if (name.includes("AIza") && publicFirebaseKey && match === publicFirebaseKey) {
        continue;
      }
      findings.push({ file: path.relative(process.cwd(), file), rule: name, sample: match.slice(0, 24) });
    }
  }
}

if (findings.length > 0) {
  console.error("SECURITY AUDIT FAILED — Forbidden secrets or server SDK references found in frontend/dist:");
  console.table(findings);
  process.exit(1);
}

console.log(`Bundle security scan passed across ${files.length} built assets.`);
