// Cloudflare Worker upload endpoint + GitHub OAuth login for the blog image bed.
// Required env/secrets:
//   MY_BUCKET              R2 bucket binding
//   R2_PUBLIC_URL          public base URL of the bucket (e.g. https://img.example.com)
//   GITHUB_USERNAME        GitHub Pages owner (used for default CORS origin and blog origin)
//   GITHUB_CLIENT_ID       GitHub OAuth App client ID
//   GITHUB_CLIENT_SECRET   GitHub OAuth App client secret
//   ALLOWED_GITHUB_USERS   comma-separated GitHub logins allowed to upload (e.g. LynPtl)
//   SESSION_SECRET         long random string used to sign OAuth state + sessions
// Optional:
//   BLOG_ORIGIN            blog origin, defaults to https://${GITHUB_USERNAME}.github.io
//   GITHUB_CALLBACK_URL    OAuth callback URL, defaults to <worker origin>/auth/callback
//   ALLOWED_ORIGIN         extra allowed browser origin (e.g. custom domain)

const ALLOWED_IMAGE_TYPES = new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/gif", "gif"],
  ["image/webp", "webp"],
  ["image/avif", "avif"],
]);
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const OAUTH_CALLBACK_PATH = "/auth/callback";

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
  const blogOrigin = getBlogOrigin(env);
  if (blogOrigin) {
    origins.add(blogOrigin.toLowerCase());
  }
  return origins;
}

function getBlogOrigin(env) {
  const origin = env.BLOG_ORIGIN ||
    (env.GITHUB_USERNAME ? `https://${env.GITHUB_USERNAME}.github.io` : "");
  return origin.replace(/\/+$/, "");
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


function base64UrlEncode(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlDecode(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function importHmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

async function signToken(payload, secret) {
  const data = base64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data)),
  );
  return `${data}.${base64UrlEncode(signature)}`;
}

async function verifyToken(token, secret, expectedType) {
  try {
    const [data, signature] = String(token || "").split(".");
    if (!data || !signature) return null;
    const key = await importHmacKey(secret);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      base64UrlDecode(signature),
      new TextEncoder().encode(data),
    );
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(data)));
    if (expectedType && payload.typ !== expectedType) return null;
    if (typeof payload.exp !== "number" || payload.exp <= Date.now()) return null;
    return payload;
  } catch (error) {
    console.error("Token verification failed", error);
    return null;
  }
}

function hasAllowedGithubConfig(env) {
  return Boolean(
    String(env.ALLOWED_GITHUB_USERS || "").trim() ||
      String(env.ALLOWED_GITHUB_IDS || "").trim(),
  );
}

function isAllowedGithubUser(login, id, env) {
  const logins = String(env.ALLOWED_GITHUB_USERS || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  const ids = String(env.ALLOWED_GITHUB_IDS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (!logins.length && !ids.length) return false;
  return (Boolean(login) && logins.includes(login.toLowerCase())) ||
    (id !== undefined && id !== null && ids.includes(String(id)));
}

async function getSession(request, env) {
  if (!env.SESSION_SECRET) return null;
  const match = /^Bearer\s+(.+)$/i.exec(request.headers.get("Authorization") || "");
  if (!match) return null;
  const payload = await verifyToken(match[1], env.SESSION_SECRET, "session");
  if (!payload || !isAllowedGithubUser(payload.sub, payload.uid, env)) return null;
  return payload;
}

function getCallbackUrl(request, env) {
  if (env.GITHUB_CALLBACK_URL) return env.GITHUB_CALLBACK_URL;
  return new URL(OAUTH_CALLBACK_PATH, request.url).href;
}

function redirectAuthError(env, code) {
  const blogOrigin = getBlogOrigin(env);
  if (!blogOrigin) {
    return new Response(`OAuth configuration error: ${code}`, { status: 500 });
  }
  return Response.redirect(
    `${blogOrigin}/image-bed.html#auth_error=${encodeURIComponent(code)}`,
    302,
  );
}

async function handleLogin(request, env) {
  const blogOrigin = getBlogOrigin(env);
  if (
    !blogOrigin ||
    !env.GITHUB_CLIENT_ID ||
    !env.GITHUB_CLIENT_SECRET ||
    !env.SESSION_SECRET ||
    !hasAllowedGithubConfig(env)
  ) {
    return redirectAuthError(env, "not_configured");
  }

  const state = await signToken(
    {
      typ: "oauth_state",
      nonce: crypto.randomUUID(),
      exp: Date.now() + OAUTH_STATE_TTL_MS,
    },
    env.SESSION_SECRET,
  );
  const authorizeUrl = new URL("https://github.com/login/oauth/authorize");
  authorizeUrl.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
  authorizeUrl.searchParams.set("redirect_uri", getCallbackUrl(request, env));
  authorizeUrl.searchParams.set("scope", "read:user");
  authorizeUrl.searchParams.set("state", state);
  return Response.redirect(authorizeUrl.href, 302);
}

async function handleCallback(request, env) {
  const url = new URL(request.url);
  if (url.searchParams.get("error")) {
    return redirectAuthError(env, "access_denied");
  }
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const blogOrigin = getBlogOrigin(env);
  if (
    !code ||
    !state ||
    !blogOrigin ||
    !env.GITHUB_CLIENT_ID ||
    !env.GITHUB_CLIENT_SECRET ||
    !env.SESSION_SECRET
  ) {
    return redirectAuthError(env, "oauth_failed");
  }

  const statePayload = await verifyToken(state, env.SESSION_SECRET, "oauth_state");
  if (!statePayload) {
    return redirectAuthError(env, "invalid_state");
  }

  try {
    const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        "Accept": "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "lynptl-image-bed",
      },
      body: new URLSearchParams({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: getCallbackUrl(request, env),
      }),
    });
    if (!tokenResponse.ok) {
      console.error("GitHub token exchange failed", tokenResponse.status);
      return redirectAuthError(env, "oauth_failed");
    }
    const tokenData = await tokenResponse.json();
    if (!tokenData.access_token) {
      console.error("GitHub token exchange returned no access_token");
      return redirectAuthError(env, "oauth_failed");
    }

    const userResponse = await fetch("https://api.github.com/user", {
      headers: {
        "Authorization": `Bearer ${tokenData.access_token}`,
        "Accept": "application/vnd.github+json",
        "User-Agent": "lynptl-image-bed",
      },
    });
    if (!userResponse.ok) {
      console.error("GitHub user lookup failed", userResponse.status);
      return redirectAuthError(env, "oauth_failed");
    }
    const githubUser = await userResponse.json();
    if (!isAllowedGithubUser(githubUser.login, githubUser.id, env)) {
      return redirectAuthError(env, "not_allowed");
    }

    const session = await signToken(
      {
        typ: "session",
        sub: githubUser.login,
        uid: String(githubUser.id),
        exp: Date.now() + SESSION_TTL_MS,
      },
      env.SESSION_SECRET,
    );
    return Response.redirect(
      `${blogOrigin}/image-bed.html#auth=${encodeURIComponent(session)}`,
      302,
    );
  } catch (error) {
    console.error("OAuth callback failed", error);
    return redirectAuthError(env, "oauth_failed");
  }
}

function sanitizeAlt(name) {
  return String(name || "image")
    .replace(/[\[\]\r\n]/g, "_")
    .slice(0, 120);
}

async function handleGet(request, env, origin) {
  const session = await getSession(request, env);
  if (!session) {
    return jsonResponse({ error: "Unauthorized" }, 401, origin);
  }
  return jsonResponse({ ok: true, user: session.sub }, 200, origin);
}

async function handlePost(request, env, origin) {
  if (!env.SESSION_SECRET || !hasAllowedGithubConfig(env)) {
    console.error("OAuth/session environment is not configured");
    return jsonResponse({ error: "Upload service is not configured" }, 500, origin);
  }
  const session = await getSession(request, env);
  if (!session) {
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
    const url = new URL(request.url);

    if (url.pathname === "/auth/login") {
      if (request.method !== "GET") {
        return new Response("Method Not Allowed", { status: 405 });
      }
      return handleLogin(request, env);
    }
    if (url.pathname === OAUTH_CALLBACK_PATH) {
      if (request.method !== "GET") {
        return new Response("Method Not Allowed", { status: 405 });
      }
      return handleCallback(request, env);
    }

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
