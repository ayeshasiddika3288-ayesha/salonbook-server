// Centralised list of browser origins allowed to talk to the API.
// CORS and Better Auth must agree on this list, otherwise the browser gets
// a CORS error while Better Auth answers "Invalid origin".

const LOCAL_CLIENT_ORIGIN = "http://localhost:3000";
const DEPLOYED_CLIENT_ORIGIN = "https://salonbook-client-six.vercel.app";

const DEFAULT_ORIGINS = [
  LOCAL_CLIENT_ORIGIN,
  "http://127.0.0.1:3000",
  DEPLOYED_CLIENT_ORIGIN,
];

export const normalizeOrigin = (value) => {
  if (typeof value !== "string") return null;

  const trimmed = value.trim().replace(/\/+$/, "");

  return trimmed || null;
};

export const getAllowedOrigins = () => {
  const fromEnv = (process.env.CLIENT_URL || "")
    .split(",")
    .map(normalizeOrigin)
    .filter(Boolean);

  // CLIENT_URL is the source of truth once configured. Development defaults
  // are only used when it is absent so an explicit deployment origin is not
  // silently widened to localhost or another project's domain.
  if (fromEnv.length) return fromEnv;

  return DEFAULT_ORIGINS;
};

// Better Auth must use the client origin: the browser reaches auth through the
// client domain, so OAuth callbacks, redirects and JWT issuers all point there.
export const getAuthBaseURL = () => {
  const configured = (process.env.CLIENT_URL || "")
    .split(",")
    .map(normalizeOrigin)
    .filter(Boolean)[0];

  if (configured) return configured;

  if (process.env.NODE_ENV === "production") {
    throw new Error("CLIENT_URL is missing.");
  }

  return LOCAL_CLIENT_ORIGIN;
};
