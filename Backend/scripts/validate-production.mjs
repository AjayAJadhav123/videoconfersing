import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(backendRoot, "..");

const args = process.argv.slice(2);
const hasFlag = (name) => args.includes(name);
const getArgValue = (prefix) => {
  const found = args.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length).trim() : "";
};

// Optionally load Backend/.env when --load-dotenv is passed; never prints loaded values
if (hasFlag("--load-dotenv")) {
  const dotenv = (await import("dotenv")).default;
  dotenv.config({ path: path.join(backendRoot, ".env"), quiet: true });
}

const results = [];
const record = (status, check, detail) => {
  results.push({ status, check, detail });
  console.log(`[${status}] ${check}: ${detail}`);
};

const maskUriHostOnly = (raw) => {
  if (!raw || typeof raw !== "string") return "(unset)";
  try {
    const normalized = raw.replace(/^mongodb\+srv:\/\//i, "https://").replace(/^mongodb:\/\//i, "http://");
    const u = new URL(normalized);
    const scheme = raw.split("://")[0];
    return `${scheme}://${u.host}${u.pathname || ""}`;
  } catch {
    return "(unparseable URI format)";
  }
};

const maskTurnUrl = (raw) => {
  return String(raw || "")
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean)
    .map((u) => {
      // Strip any accidental user:pass@ if present
      return u.replace(/^(turns?:\/\/|turns?:)([^@\/]+@)/i, "$1[REDACTED]@");
    });
};

const runValidation = async () => {
  const env = process.env;
  const backendUrlArg = getArgValue("--backend-url=") || env.REACT_APP_BACKEND_URL || "";
  const frontendUrlArg = getArgValue("--frontend-url=") || "";

  // 1. Required Environment Variables Presence (never prints values)
  const requiredBackendVars = [
    "NODE_ENV",
    "PORT",
    "TRUST_PROXY_HOPS",
    "JWT_SECRET",
    "MONGODB_URI",
    "ALLOWED_ORIGINS",
    "GEMINI_API_KEY",
  ];
  const missingVars = requiredBackendVars.filter((k) => !String(env[k] || "").trim());
  if (missingVars.length === 0) {
    record("PASS", "Required Backend Env Vars Present", `all ${requiredBackendVars.length} required variables are non-empty`);
  } else {
    record("FAIL", "Required Backend Env Vars Present", `missing: ${missingVars.join(", ")}`);
  }

  // 2. Production Mode & Proxy Hop Configuration
  const isProdMode = env.NODE_ENV === "production";
  if (isProdMode) {
    record("PASS", "NODE_ENV Production Mode", "NODE_ENV=production");
  } else {
    record("FAIL", "NODE_ENV Production Mode", `NODE_ENV=${env.NODE_ENV || "(unset)"} (expected production)`);
  }

  const trustHops = Number.parseInt(String(env.TRUST_PROXY_HOPS ?? ""), 10);
  if (Number.isInteger(trustHops) && trustHops >= 1 && trustHops <= 3) {
    record("PASS", "Render Trust Proxy Hops", `TRUST_PROXY_HOPS=${trustHops} (bounded numeric hop count)`);
  } else {
    record(
      "FAIL",
      "Render Trust Proxy Hops",
      `TRUST_PROXY_HOPS=${env.TRUST_PROXY_HOPS ?? "(unset)"} (set TRUST_PROXY_HOPS=1 behind Render)`
    );
  }

  // 3. JWT Secret Strength (never prints secret characters)
  const jwtSecret = String(env.JWT_SECRET || "");
  const isDefaultJwt = !jwtSecret || jwtSecret === "your-secret-key-change-in-production";
  const uniqueChars = new Set(jwtSecret).size;
  if (!isDefaultJwt && jwtSecret.length >= 32 && uniqueChars >= 10) {
    record("PASS", "JWT_SECRET Strength", `configured cleanly (length=${jwtSecret.length}, distinctChars=${uniqueChars})`);
  } else {
    record(
      "FAIL",
      "JWT_SECRET Strength",
      `weak or default secret (length=${jwtSecret.length}, distinctChars=${uniqueChars}; require >= 32 chars non-default)`
    );
  }

  // 4. MongoDB Production URI (Atlas / TLS / Non-Localhost)
  const mongoUri = String(env.MONGODB_URI || "").trim();
  const isLocalMongo = /(127\.0\.0\.1|localhost)/i.test(mongoUri);
  const isAtlasSrv = /^mongodb\+srv:\/\//i.test(mongoUri);
  const hasRemoteTls = /^mongodb:\/\//i.test(mongoUri) && /(tls=true|ssl=true)/i.test(mongoUri);
  const maskedMongo = maskUriHostOnly(mongoUri);
  if (mongoUri && !isLocalMongo && (isAtlasSrv || hasRemoteTls)) {
    record("PASS", "MongoDB Production URI", `remote TLS URI validated (${maskedMongo})`);
  } else {
    record(
      "FAIL",
      "MongoDB Production URI",
      `intended Atlas SRV/TLS URI missing or points to localhost (${maskedMongo})`
    );
  }

  // 5. CORS Allowed Origins (Strict HTTPS, No Wildcard, No Trailing Slash)
  const rawCors = String(env.ALLOWED_ORIGINS || "").trim();
  const origins = rawCors.split(",").map((o) => o.trim()).filter(Boolean);
  const hasWildcard = origins.includes("*");
  const nonHttpsOrigins = origins.filter((o) => !/^https:\/\//i.test(o));
  const localOrigins = origins.filter((o) => /(localhost|127\.0\.0\.1)/i.test(o));
  const trailingSlashOrigins = origins.filter((o) => o.endsWith("/"));

  if (
    origins.length > 0 &&
    !hasWildcard &&
    nonHttpsOrigins.length === 0 &&
    localOrigins.length === 0 &&
    trailingSlashOrigins.length === 0
  ) {
    record("PASS", "CORS Origins Policy", `${origins.length} strict HTTPS origin(s): ${origins.join(", ")}`);
  } else {
    record(
      "FAIL",
      "CORS Origins Policy",
      `origins=[${origins.join(", ")}] issues: empty=${origins.length === 0}, wildcard=${hasWildcard}, nonHttps=${nonHttpsOrigins.length}, localhost=${localOrigins.length}, trailingSlash=${trailingSlashOrigins.length}`
    );
  }

  // 6. Frontend Production URL (HTTPS + WSS Socket.IO Upgrade Compatibility)
  if (!backendUrlArg) {
    record("WARN", "Frontend Backend URL (REACT_APP_BACKEND_URL)", "not provided (--backend-url=https://... or REACT_APP_BACKEND_URL unset)");
  } else {
    let parsedBackend = null;
    try {
      parsedBackend = new URL(backendUrlArg);
    } catch {}
    const isHttps = parsedBackend?.protocol === "https:";
    const isLocalHost = /(localhost|127\.0\.0\.1)/i.test(parsedBackend?.hostname || "");
    const hasTrailingSlash = backendUrlArg.endsWith("/");
    if (isHttps && !isLocalHost && !hasTrailingSlash) {
      const wssOrigin = `wss://${parsedBackend.host}`;
      record("PASS", "Frontend HTTPS & WSS Socket.IO Target", `origin=${parsedBackend.origin}, socketUpgrade=${wssOrigin}`);
    } else {
      record(
        "FAIL",
        "Frontend HTTPS & WSS Socket.IO Target",
        `url=${backendUrlArg} (requires https:// non-localhost origin with no trailing '/')`
      );
    }
  }

  if (frontendUrlArg) {
    const cleanFe = frontendUrlArg.replace(/\/$/, "");
    const corsMatchesFe = origins.some((o) => o.toLowerCase() === cleanFe.toLowerCase());
    if (/^https:\/\//i.test(frontendUrlArg) && !frontendUrlArg.endsWith("/") && corsMatchesFe) {
      record("PASS", "CORS Matches Target Frontend URL", `frontend=${cleanFe} allowed in ALLOWED_ORIGINS`);
    } else {
      record("FAIL", "CORS Matches Target Frontend URL", `frontend=${frontendUrlArg} not matched cleanly in ALLOWED_ORIGINS`);
    }
  }

  // 7. TURN Server Configuration Check (Presence & Scheme Only — Never Claims Relay Without Live ICE)
  const rawTurnUrl = String(env.TURN_URL || env.TURN_SERVER_URL || "").trim();
  const parsedTurnUrls = rawTurnUrl.split(",").map((u) => u.trim()).filter(Boolean);
  const validTurnUrls = parsedTurnUrls.filter((u) => /^turns?:/i.test(u));
  const invalidTurnUrls = parsedTurnUrls.filter((u) => !/^turns?:/i.test(u));
  const hasTurnHmac = Boolean(String(env.TURN_STATIC_AUTH_SECRET || "").trim());
  const hasTurnStatic = Boolean(
    String(env.TURN_USERNAME || env.TURN_SERVER_USERNAME || "").trim() &&
    String(env.TURN_CREDENTIAL || env.TURN_SERVER_CREDENTIAL || "").trim()
  );

  if (validTurnUrls.length > 0 && invalidTurnUrls.length === 0 && (hasTurnHmac || hasTurnStatic)) {
    const mode = hasTurnHmac ? "ephemeral-hmac" : "static";
    const hasTurns = validTurnUrls.some((u) => /^turns:/i.test(u));
    record(
      "PASS",
      "TURN Env Configuration Valid",
      `mode=${mode}, urls=${JSON.stringify(maskTurnUrl(rawTurnUrl))}, tlsTurns=${hasTurns} (live NAT relay requires runtime ICE check)`
    );
  } else {
    record(
      "FAIL",
      "TURN Env Configuration Valid",
      `validUrls=${validTurnUrls.length}, invalidUrls=${invalidTurnUrls.length}, hasAuth=${hasTurnHmac || hasTurnStatic}`
    );
  }

  // 8. Code Safeguard Checks (Error Redaction + Built Bundle Secret Scan)
  const appSource = fs.readFileSync(path.join(backendRoot, "src", "app.js"), "utf8");
  const hidesProd500 =
    appSource.includes("const safeMessage = (isProduction && statusCode >= 500)") &&
    appSource.includes('"Internal server error"');
  if (hidesProd500) {
    record("PASS", "Production 5xx Error Detail Redaction", "Backend error middleware suppresses internal messages when NODE_ENV=production");
  } else {
    record("FAIL", "Production 5xx Error Detail Redaction", "Could not verify production 5xx redaction guard in Backend/src/app.js");
  }

  const buildJsDir = path.join(repoRoot, "Frontend", "build", "static", "js");
  if (fs.existsSync(buildJsDir)) {
    const jsFiles = fs.readdirSync(buildJsDir).filter((f) => f.endsWith(".js"));
    const sensitiveLiterals = [jwtSecret, String(env.GEMINI_API_KEY || ""), String(env.TURN_STATIC_AUTH_SECRET || ""), String(env.TURN_CREDENTIAL || "")]
      .filter((s) => s.length >= 12);

    let leakHits = 0;
    let builtLocalhostUrl = false;
    for (const file of jsFiles) {
      const content = fs.readFileSync(path.join(buildJsDir, file), "utf8");
      if (/AIza[0-9A-Za-z_-]{20,}/.test(content) || /mongodb\+srv:\/\//i.test(content)) {
        leakHits++;
      }
      for (const literal of sensitiveLiterals) {
        if (content.includes(literal)) leakHits++;
      }
      if (file.startsWith("main.") && content.includes("http://localhost:8081")) {
        builtLocalhostUrl = true;
      }
    }

    if (leakHits === 0) {
      record("PASS", "Frontend Build Bundle Secret Scan", `scanned ${jsFiles.length} bundle file(s), 0 secret/URI patterns found`);
    } else {
      record("FAIL", "Frontend Build Bundle Secret Scan", `detected ${leakHits} potential secret/URI pattern(s) in Frontend/build`);
    }

    if (builtLocalhostUrl) {
      record("WARN", "Frontend Build Target URL", "Current local Frontend/build contains fallback http://localhost:8081 (Vercel must rebuild with REACT_APP_BACKEND_URL=https://...)");
    } else {
      record("PASS", "Frontend Build Target URL", "No localhost:8081 URL found in main bundle");
    }
  } else {
    record("WARN", "Frontend Build Bundle Secret Scan", "Frontend/build not present locally; run npm --prefix Frontend run build first");
  }

  // 9. Optional Live Endpoint Check (--live --backend-url=https://...)
  if (hasFlag("--live") && backendUrlArg) {
    try {
      const healthRes = await fetch(`${backendUrlArg.replace(/\/$/, "")}/health`);
      const iceUnauth = await fetch(`${backendUrlArg.replace(/\/$/, "")}/api/meetings/ice-servers`);
      const notFound = await fetch(`${backendUrlArg.replace(/\/$/, "")}/api/nonexistent-smoke-route`);
      const notFoundBody = await notFound.text();
      const noStack = !/at\s+\S+\s+\(|node_modules/i.test(notFoundBody);

      if (healthRes.status === 200 && iceUnauth.status === 401 && notFound.status === 404 && noStack) {
        record("PASS", "Live Target Smoke Probe", `health=200, unauthIce=401, 404clean=${noStack}`);
      } else {
        record("FAIL", "Live Target Smoke Probe", `health=${healthRes.status}, unauthIce=${iceUnauth.status}, 404=${notFound.status}, noStack=${noStack}`);
      }
    } catch (err) {
      record("FAIL", "Live Target Smoke Probe", `request error: ${err.message}`);
    }
  }

  // 10. Optional Live MongoDB Connectivity Test (--check-db)
  if (hasFlag("--check-db") && mongoUri) {
    try {
      const mongoose = (await import("mongoose")).default;
      await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000, socketTimeoutMS: 45000 });
      await mongoose.connection.db.admin().ping();
      await mongoose.connection.close();
      record("PASS", "Live MongoDB Connection & Ping", `connected and pinged ${maskedMongo}`);
    } catch (err) {
      record("FAIL", "Live MongoDB Connection & Ping", `connection failed for ${maskedMongo}: ${err.message}`);
    }
  }

  const fails = results.filter((r) => r.status === "FAIL").length;
  const warns = results.filter((r) => r.status === "WARN").length;
  console.log(`\nValidation complete: ${results.length - fails - warns} PASS, ${warns} WARN, ${fails} FAIL`);
  process.exit(fails > 0 ? 1 : 0);
};

runValidation().catch((err) => {
  console.error("Validation runner error:", err.message);
  process.exit(1);
});
