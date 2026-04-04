//authenticates spotify

const SPOTIFY_TOKEN_URL = "https://accounts.spotify.com/api/token";
const STORAGE_KEYS = {
  access: "spotifyAccessToken",
  refresh: "spotifyRefreshToken",
  expiresAt: "spotifyTokenExpiresAt",
};

async function getClientId() {
  return typeof SPOTIFY_CLIENT_ID === "string" && SPOTIFY_CLIENT_ID.trim()
    ? SPOTIFY_CLIENT_ID.trim()
    : "";
}


async function saveTokensFromResponse(json) {
  const patch = {
    [STORAGE_KEYS.access]: json.access_token,
    [STORAGE_KEYS.expiresAt]: Date.now() + (json.expires_in - 60) * 1000,
  };
  if (json.refresh_token) {
    patch[STORAGE_KEYS.refresh] = json.refresh_token;
  }
  await chrome.storage.local.set(patch);
}

async function clearSpotifyTokens() {
  await chrome.storage.local.remove([
    STORAGE_KEYS.access,
    STORAGE_KEYS.refresh,
    STORAGE_KEYS.expiresAt,
  ]);
}


async function exchangeCodeForTokens(code, codeVerifier, redirectUri) {
  const clientId = await getClientId();
  if (!clientId) {
    throw new Error("Spotify Client ID is missing in spotifyConfig.js.");
  }
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    code_verifier: codeVerifier,
  });
  const res = await fetch(SPOTIFY_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = json.error_description || json.error || res.statusText;
    throw new Error(msg || "Token exchange failed");
  }
  await saveTokensFromResponse(json);
  return { ok: true };
}


async function refreshAccessToken() {
  const data = await chrome.storage.local.get(STORAGE_KEYS.refresh);
  const refresh = data[STORAGE_KEYS.refresh];
  const clientId = await getClientId();
  if (!refresh || !clientId) {
    return null;
  }
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refresh,
    client_id: clientId,
  });
  const res = await fetch(SPOTIFY_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    await clearSpotifyTokens();
    return null;
  }
  await saveTokensFromResponse(json);
  return json.access_token;
}


async function getValidAccessToken() {
  const data = await chrome.storage.local.get([
    STORAGE_KEYS.access,
    STORAGE_KEYS.expiresAt,
    STORAGE_KEYS.refresh,
  ]);
  const access = data[STORAGE_KEYS.access];
  const expiresAt = data[STORAGE_KEYS.expiresAt];
  const refresh = data[STORAGE_KEYS.refresh];

  if (typeof access === "string" && access && typeof expiresAt === "number" && Date.now() < expiresAt) {
    return access;
  }
  if (typeof refresh === "string" && refresh) {
    return refreshAccessToken();
  }
  return null;
}


async function spotifyApi(path, init) {
  let token = await getValidAccessToken();
  if (!token) {
    throw new Error("Not connected to Spotify");
  }
  const url = path.startsWith("http") ? path : `https://api.spotify.com/v1${path}`;
  const headers = new Headers(init?.headers || {});
  headers.set("Authorization", `Bearer ${token}`);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  let res = await fetch(url, { ...init, headers });

  if (res.status === 401) {
    token = await refreshAccessToken();
    if (!token) {
      throw new Error("Spotify session expired; connect again.");
    }
    headers.set("Authorization", `Bearer ${token}`);
    res = await fetch(url, { ...init, headers });
  }
  return res;
}
