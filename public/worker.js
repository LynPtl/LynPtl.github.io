// Cloudflare Worker upload endpoint for the blog image bed.
// Requires secrets/env:
//   MY_BUCKET         R2 bucket binding
//   R2_PUBLIC_URL     public base URL of the bucket (e.g. https://img.example.com)
//   GITHUB_USERNAME   GitHub Pages origin allowed by CORS
//   UPLOAD_TOKEN      secret bearer token required for upload/verify requests
// Optional:
//   ALLOWED_ORIGIN    extra allowed browser origin (e.g. custom domain)

const ALLOWED_IMAGE_TYPES = new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/gif", "gif"],
  ["image/webp", "webp"],
  ["image/avif", "avif"],
]);
const MAX_FILE_SIZE = 10 * 1024 * 1024;

function getCorsHeaders(origin) {
  const headers = {
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function getAllowedOrigins(env) {
  const origins = new Set();
  if (env.ALLOWED_ORIGIN) {
    origins.add(env.ALLOWED_ORIGIN.replace(/\/+$/, "").toLowerCase());
  }
  if (env.GITHUB_USERNAME) {
    origins.add(`https://${env.GITHUB_USERNAME}.github.io`.toLowerCase());
  }
  return origins;
}

function getRequestOrigin(request, env) {
  const origin = request.headers.get("Origin");
  if (!origin) return null;
  const normalized = origin.toLowerCase();
  return getAllowedOrigins(env).has(normalized) ? origin : "";
}

function jsonResponse(payload, status, origin) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...getCorsHeaders(origin),
    },
  });
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function sha256(value) {
  const data = new TextEncoder().encode(value);
  return new Uint8Array(await crypto.subtle.digest("SHA-256", data));
}

async function isAuthorized(request, env) {
  const expected = env.UPLOAD_TOKEN?.trim();
  if (!expected) return false;
  const header = request.headers.get("Authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) return false;
  const [actualHash, expectedHash] = await Promise.all([
    sha256(match[1]),
    sha256(expected),
  ]);
  return timingSafeEqual(actualHash, expectedHash);
}

function sanitizeAlt(name) {
  return String(name || "image")
    .replace(/[\[\]\r\n]/g, "_")
    .slice(0, 120);
}

async function handleGet(request, env, origin) {
  if (!(await isAuthorized(request, env))) {
    return jsonResponse({ error: "Unauthorized" }, 401, origin);
  }
  return jsonResponse({ ok: true }, 200, origin);
}

async function handlePost(request, env, origin) {
  if (!env.UPLOAD_TOKEN?.trim()) {
    console.error("UPLOAD_TOKEN is not configured");
    return jsonResponse({ error: "Upload service is not configured" }, 500, origin);
  }
  if (!(await isAuthorized(request, env))) {
    return jsonResponse({ error: "Unauthorized" }, 401, origin);
  }
  if (!env.MY_BUCKET) {
    console.error('R2 binding "MY_BUCKET" is not configured');
    return jsonResponse({ error: "Upload service is not configured" }, 500, origin);
  }
  if (!env.R2_PUBLIC_URL) {
    console.error("R2_PUBLIC_URL is not configured");
    return jsonResponse({ error: "Upload service is not configured" }, 500, origin);
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || typeof file === "string") {
      return jsonResponse({ error: "File not found" }, 400, origin);
    }
    if (file.size === 0) {
      return jsonResponse({ error: "File is empty" }, 400, origin);
    }
    if (file.size > MAX_FILE_SIZE) {
      return jsonResponse({ error: "File is too large (max 10MB)" }, 413, origin);
    }
    const ext = ALLOWED_IMAGE_TYPES.get(file.type);
    if (!ext) {
      return jsonResponse({ error: "Unsupported image type" }, 415, origin);
    }

    const now = new Date();
    const year = now.getUTCFullYear();
    const month = String(now.getUTCMonth() + 1).padStart(2, "0");
    const key = `uploads/${year}/${month}/${crypto.randomUUID()}.${ext}`;

    await env.MY_BUCKET.put(key, file.stream(), {
      httpMetadata: {
        contentType: file.type,
        cacheControl: "public, max-age=31536000, immutable",
      },
    });

    const publicUrl = env.R2_PUBLIC_URL.replace(/\/+$/, "");
    const finalUrl = `${publicUrl}/${key}`;
    return jsonResponse(
      {
        url: finalUrl,
        markdown: `![${sanitizeAlt(file.name)}](${finalUrl})`,
      },
      200,
      origin,
    );
  } catch (error) {
    console.error("Upload failed", error);
    return jsonResponse({ error: "Upload failed" }, 500, origin);
  }
}

export default {
  async fetch(request, env) {
    const origin = getRequestOrigin(request, env);

    if (request.method === "OPTIONS") {
      if (origin === "") {
        return new Response(null, { status: 403 });
      }
      return new Response(null, { status: 204, headers: getCorsHeaders(origin) });
    }

    if (origin === "") {
      return new Response("Forbidden", { status: 403 });
    }

    if (request.method === "GET") {
      return handleGet(request, env, origin);
    }
    if (request.method === "POST") {
      return handlePost(request, env, origin);
    }
    return jsonResponse({ error: "Method Not Allowed" }, 405, origin);
  },
};
