// spotify playback and track selection, contains default tracks for some or domain specific overrides

// distraction playlist
const FOCUS_DISTRACTION_PLAYLIST = "spotify:playlist:1sGDihJGYFLHx53I9mqXIi"; // distraction
let lastStartedContextUri = null;

const DOMAIN_PLAYLIST_OVERRIDES = {
  "instagram.com": "spotify:playlist:6fOGYw6Im5nr8xyn4YO8Sg", // rally house (not mine)
  "chatgpt.com": "spotify:playlist:6fOGYw6Im5nr8xyn4YO8Sg", // rally house (not mine)
};

const DEFAULT_MODE_PLAYLISTS = {
  idle: "spotify:playlist:0NUtHPgeWm833NU14csQZi", // elevator music
  coding: "spotify:playlist:00FS1X4mt4LbwallClpoSr", // speedrun hw
  reading: "spotify:playlist:0vvXsWCC9xrXsKd4FyS8kM", // lofi girl
  studying: "spotify:playlist:72RSYjj7QWsaNMvgAgYvUV", // calm house
  horror: "spotify:playlist:1OA0au0fVXfHnD5l9ERASD", // scary horror eerie
};

async function getModePlaylistMap() {
  const data = await chrome.storage.local.get("spotifyPlaylistMap");
  const map = data.spotifyPlaylistMap;
  if (map && typeof map === "object") {
    return { ...DEFAULT_MODE_PLAYLISTS, ...map };
  }
  return { ...DEFAULT_MODE_PLAYLISTS };
}

async function getDomainPlaylistMap() {
  const data = await chrome.storage.local.get("spotifyDomainPlaylistMap");
  const map = data.spotifyDomainPlaylistMap;
  if (map && typeof map === "object") {
    return { ...DOMAIN_PLAYLIST_OVERRIDES, ...map };
  }
  return { ...DOMAIN_PLAYLIST_OVERRIDES };
}

function hostnameFromUrl(pageUrl) {
  try {
    return new URL(pageUrl).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function pickPlaylistForHostname(hostname, domainMap) {
  if (!hostname) {
    return null;
  }

  const h = hostname.toLowerCase();
  const entries = Object.entries(domainMap).filter(
    ([k, v]) => k && typeof v === "string" && v.startsWith("spotify:")
  );

  entries.sort((a, b) => b[0].length - a[0].length);

  for (const [frag, uri] of entries) {
    const f = frag.toLowerCase();
    if (h === f || (f.length > 0 && h.endsWith("." + f))) {
      return uri;
    }
  }

  return null;
}

async function resolveContextUri(category, pageUrl) {
  const host = pageUrl ? hostnameFromUrl(pageUrl) : "";

  if (host) {
    const domainMap = await getDomainPlaylistMap();
    const byDomain = pickPlaylistForHostname(host, domainMap);

    if (byDomain) {
      return {
        contextUri: byDomain,
        isOverride: true,
        overrideHost: host,
        category: category || "idle",
      };
    }
  }

  const normalizedCategory =
    !category || category === "unknown" ? "idle" : category;

  const modeMap = await getModePlaylistMap();
  const uri = modeMap[normalizedCategory];

  if (typeof uri === "string" && uri.startsWith("spotify:")) {
    return {
      contextUri: uri,
      isOverride: false,
      overrideHost: null,
      category: normalizedCategory,
    };
  }

  return null;
}

async function pauseSpotifyPlayback() {
  const token = await getValidAccessToken();

  if (!token) {
    return;
  }

  const res = await spotifyApi("/me/player/pause", { method: "PUT" });

  if (!res.ok && res.status !== 403 && res.status !== 404) {
    console.warn("[spotify] pause:", res.status);
  }
}

async function pickDeviceId() {
  const res = await spotifyApi("/me/player/devices", { method: "GET" });
  if (!res.ok) {
    return null;
  }

  const data = await res.json().catch(() => ({}));
  const devices = data.devices || [];
  const active = devices.find((d) => d.is_active);

  if (active) {
    return active.id;
  }

  return devices[0]?.id || null;
}

async function startPlayback(contextUri) {
  const token = await getValidAccessToken();
  console.log("[spotify] token exists:", !!token);

  if (!token) {
    console.log("[spotify] no token, returning");
    return;
  }

  const deviceId = await pickDeviceId();
  console.log("[spotify] picked device:", deviceId);
  console.log("[spotify] contextUri:", contextUri);

  if (deviceId) {
    const transfer = await spotifyApi("/me/player", {
      method: "PUT",
      body: JSON.stringify({ device_ids: [deviceId] }),
    });

    console.log("[spotify] transfer status:", transfer.status);

    if (!transfer.ok && transfer.status !== 404) {
      console.warn("[spotify] transfer:", transfer.status);
    }
  }

  const playPath = deviceId
    ? `/me/player/play?device_id=${encodeURIComponent(deviceId)}`
    : "/me/player/play";

  console.log("[spotify] playPath:", playPath);

  const res = await spotifyApi(playPath, {
    method: "PUT",
    body: JSON.stringify({ context_uri: contextUri }),
  });

  console.log("[spotify] play status:", res.status);

  if (res.status === 404) {
    console.warn(
      "[spotify] No active Spotify device. Open Spotify (app or web) on this account and try again."
    );
    return;
  }

  if (!res.ok && res.status !== 204) {
    const errText = await res.text().catch(() => "");
    console.warn("[spotify] play failed:", res.status, errText);
    return;
  }

  await enableShuffle(deviceId);
}

async function enableShuffle(deviceId) {
  const path = deviceId
    ? `/me/player/shuffle?state=true&device_id=${encodeURIComponent(deviceId)}`
    : "/me/player/shuffle?state=true";

  try {
    const res = await spotifyApi(path, { method: "PUT" });
    if (res.ok || res.status === 204) {
      console.log("[spotify] shuffle enabled");
    } else {
      console.warn("[spotify] shuffle:", res.status);
    }
  } catch (e) {
    console.warn("[spotify] shuffle error:", e?.message || e);
  }
}

async function skipToNextTrack() {
  const token = await getValidAccessToken();

  if (!token) {
    console.log("[spotify] no token for skip");
    return;
  }

  const deviceId = await pickDeviceId();

  const path = deviceId
    ? `/me/player/next?device_id=${encodeURIComponent(deviceId)}`
    : "/me/player/next";

  try {
    const res = await spotifyApi(path, { method: "POST" });

    if (res.ok || res.status === 204) {
      console.log("[spotify] skipped to next track");
    } else {
      const errText = await res.text().catch(() => "");
      console.warn("[spotify] next failed:", res.status, errText);
    }
  } catch (e) {
    console.warn("[spotify] next error:", e?.message || e);
  }
}

// distractionToDistraction: passed in from background.js session state,
// true when focus mode is on and we're navigating from one distraction tab to another.
async function syncAudioWithMode(category, isDistraction, pageUrl, distractionToDistraction = false) {
  const { focusMode, audioEnabled } = await chrome.storage.local.get([
    "focusMode",
    "audioEnabled",
  ]);

  const focusOn = focusMode === true;
  const soundOn = audioEnabled !== false;

  console.log("[spotify] syncAudioWithMode called with:", {
    category,
    isDistraction,
    pageUrl,
    focusOn,
    soundOn,
    distractionToDistraction,
    lastStartedContextUri,
  });

  if (!soundOn) {
    await pauseSpotifyPlayback();
    lastStartedContextUri = null;
    return;
  }

  // If we're hopping between distraction tabs in focus mode, just skip the track
  // in the distraction playlist — no need to switch context.
  if (focusOn && isDistraction && distractionToDistraction) {
    console.log("[spotify] distraction->distraction in focus mode, skipping track");
    await skipToNextTrack();
    return;
  }

  let targetUri = null;

  if (focusOn && isDistraction) {
    targetUri = FOCUS_DISTRACTION_PLAYLIST;
  } else {
    const resolved = await resolveContextUri(category, pageUrl);
    console.log("[spotify] resolved:", resolved);
    targetUri = resolved?.contextUri || null;
  }

  console.log("[spotify] targetUri:", targetUri);

  if (!targetUri) {
    console.log("[spotify] no targetUri, returning");
    return;
  }

  if (targetUri === lastStartedContextUri) {
    console.log("[spotify] same target as last time, returning");
    return;
  }

  try {
    await startPlayback(targetUri);
    lastStartedContextUri = targetUri;
    console.log("[spotify] updated lastStartedContextUri:", lastStartedContextUri);
  } catch (e) {
    const msg = e && e.message ? e.message : String(e);
    if (/Not connected to Spotify/i.test(msg)) {
      return;
    }
    console.warn("[spotify] syncAudioWithMode:", msg);
  }
}