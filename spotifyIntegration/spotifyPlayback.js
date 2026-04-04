//spotify playback and track selection, contains default tracts for some or domain specific overrides

//distraction playlist 
const FOCUS_DISTRACTION_PLAYLIST = "spotify:playlist:1sGDihJGYFLHx53I9mqXIi"; // distracrtion
let lastStartedContextUri = null;


const DOMAIN_PLAYLIST_OVERRIDES = {
  "instagram.com": "spotify:playlist:6fOGYw6Im5nr8xyn4YO8Sg", //rally house (not mine)
  "chatgpt.com": "spotify:playlist:6fOGYw6Im5nr8xyn4YO8Sg", // rally house (not mine)
};


const DEFAULT_MODE_PLAYLISTS = {
  idle: "spotify:playlist:0NUtHPgeWm833NU14csQZi", //eleveator music 
  coding: "spotify:playlist:00FS1X4mt4LbwallClpoSr", //speedrun hw
  reading: "spotify:playlist:0vvXsWCC9xrXsKd4FyS8kM", //lofi girl
  studying: "spotify:playlist:72RSYjj7QWsaNMvgAgYvUV", //calm house
  horror: "spotify:playlist:1OA0au0fVXfHnD5l9ERASD", // scary horror eerire 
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
  if (!token) {
    return;
  }

  const deviceId = await pickDeviceId();

  if (deviceId) {
    const transfer = await spotifyApi("/me/player", {
      method: "PUT",
      body: JSON.stringify({ device_ids: [deviceId] }),
    });

    if (!transfer.ok && transfer.status !== 404) {
      console.warn("[spotify] transfer:", transfer.status);
    }
  }

  const playPath = deviceId
    ? `/me/player/play?device_id=${encodeURIComponent(deviceId)}`
    : "/me/player/play";

  const res = await spotifyApi(playPath, {
    method: "PUT",
    body: JSON.stringify({ context_uri: contextUri }),
  });

  if (res.status === 404) {
    console.warn(
      "[spotify] No active Spotify device. Open Spotify (app or web) on this account and try again."
    );
    return;
  }

  if (!res.ok && res.status !== 204) {
    const errText = await res.text().catch(() => "");
    console.warn("[spotify] play failed:", res.status, errText);
  }
}


async function syncAudioWithMode(category, isDistraction, pageUrl) {
  const { focusMode, audioEnabled } = await chrome.storage.local.get([
    "focusMode",
    "audioEnabled",
  ]);

  const focusOn = focusMode === true;
  const soundOn = audioEnabled !== false;

  if (!soundOn) {
    await pauseSpotifyPlayback();
    lastStartedContextUri = null;
    return;
  }

  let targetUri = null;

  if (focusOn && isDistraction) {
    targetUri = FOCUS_DISTRACTION_PLAYLIST;
  } else {
    const resolved = await resolveContextUri(category, pageUrl);
    targetUri = resolved?.contextUri || null;
  }

  if (!targetUri) {
    return;
  }

  // Same playlist, do not restart
  if (targetUri === lastStartedContextUri) {
    return;
  }

  try {
    await startPlayback(targetUri);
    lastStartedContextUri = targetUri;
  } catch (e) {
    const msg = e && e.message ? e.message : String(e);
    if (/Not connected to Spotify/i.test(msg)) {
      return;
    }
    console.warn("[spotify] syncAudioWithMode:", msg);
  }
}