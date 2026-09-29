const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const contentTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".gif", "image/gif"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".jpeg", "image/jpeg"],
  [".jpg", "image/jpeg"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml; charset=utf-8"],
  [".txt", "text/plain; charset=utf-8"],
  [".webp", "image/webp"],
  [".woff", "font/woff"],
  [".woff2", "font/woff2"],
]);

function resolveRendererFile(root, requestPath, options = {}) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(requestPath);
  } catch {
    return null;
  }

  const relativePath = decodedPath.replace(/^\/+/, "");
  const routePath = relativePath || "index";
  const candidates = options.rsc && !path.extname(routePath)
    ? [`${routePath}.txt`, path.join(routePath, "__next._full.txt")]
    : relativePath
      ? [relativePath, `${relativePath}.html`, path.join(relativePath, "index.html")]
      : ["index.html"];

  for (const candidate of candidates) {
    const absolutePath = path.resolve(root, candidate);
    const relativeToRoot = path.relative(root, absolutePath);
    if (relativeToRoot.startsWith("..") || path.isAbsolute(relativeToRoot)) continue;
    try {
      if (fs.statSync(absolutePath).isFile()) return absolutePath;
    } catch {
      // Try the next static-export filename.
    }
  }
  return null;
}

async function startPackagedRendererServer(rendererRoot) {
  const accessToken = crypto.randomBytes(32).toString("hex");
  const cookieName = "zeroclient_desktop";
  const server = http.createServer((request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { Allow: "GET, HEAD" });
      response.end();
      return;
    }

    const requestUrl = new URL(request.url || "/", "http://127.0.0.1");
    const queryToken = requestUrl.searchParams.get("__zc");
    const cookieToken = String(request.headers.cookie || "")
      .split(";")
      .map((entry) => entry.trim().split("="))
      .find(([name]) => name === cookieName)?.[1];
    const suppliedToken = queryToken || cookieToken || "";
    const authorized = suppliedToken.length === accessToken.length
      && crypto.timingSafeEqual(Buffer.from(suppliedToken), Buffer.from(accessToken));
    if (!authorized) {
      response.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("This renderer is available only inside ZeroClient.");
      return;
    }

    const wantsRsc = request.headers.rsc === "1"
      || request.headers["next-router-prefetch"] === "1"
      || requestUrl.searchParams.has("_rsc");
    const filePath = resolveRendererFile(rendererRoot, requestUrl.pathname, { rsc: wantsRsc });
    if (!filePath) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Not found");
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    response.writeHead(200, {
      "Content-Type": wantsRsc
        ? "text/x-component; charset=utf-8"
        : contentTypes.get(extension) || "application/octet-stream",
      "Cache-Control": requestUrl.pathname.startsWith("/_next/static/")
        ? "public, max-age=31536000, immutable"
        : "no-cache",
      Vary: "RSC, Next-Router-Prefetch, Next-Router-State-Tree",
      ...(queryToken ? {
        "Set-Cookie": `${cookieName}=${accessToken}; HttpOnly; SameSite=Strict; Path=/`,
      } : {}),
    });
    if (request.method === "HEAD") {
      response.end();
      return;
    }
    fs.createReadStream(filePath).pipe(response);
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  return {
    server,
    origin: `http://127.0.0.1:${address.port}/?__zc=${accessToken}`,
  };
}

module.exports = { resolveRendererFile, startPackagedRendererServer };
