//ensures safe authentication with spotify using PKCE flow

function base64UrlEncode(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function generateRandomState() {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return base64UrlEncode(a);
}

async function generatePkcePair() {
  const verifierArray = new Uint8Array(32);
  crypto.getRandomValues(verifierArray);
  const codeVerifier = base64UrlEncode(verifierArray);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier));
  const codeChallenge = base64UrlEncode(digest);
  return { codeVerifier, codeChallenge };
}

const SPOTIFY_SCOPES = [
  "user-read-playback-state",
  "user-modify-playback-state",
].join(" ");


function buildSpotifyAuthorizeUrl(clientId, redirectUri, codeChallenge, state) {
  const u = new URL("https://accounts.spotify.com/authorize");
  u.searchParams.set("client_id", clientId);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("scope", SPOTIFY_SCOPES);
  u.searchParams.set("code_challenge_method", "S256");
  u.searchParams.set("code_challenge", codeChallenge);
  u.searchParams.set("state", state);
  return u.toString();
}
