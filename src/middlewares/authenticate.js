const mongoose = require("mongoose");
const {
  jwtVerify,
  createLocalJWKSet,
  createRemoteJWKSet,
} = require("jose-cjs");
const env = require("../config/env");
const { connectDB } = require("../config/db");
const { User } = require("../modules/users/user.model");
const ApiError = require("../utils/ApiError");

let cachedLocalJwkSet = null;
let cachedLocalJwkFetchedAt = 0;
let remoteJwkSet = null;

const getLocalJwkSet = async (forceRefresh = false) => {
  const now = Date.now();
  if (!forceRefresh && cachedLocalJwkSet && now - cachedLocalJwkFetchedAt < 60_000) {
    return cachedLocalJwkSet;
  }

  const db = mongoose.connection.db;
  if (!db) return null;

  const docs = await db.collection("jwks").find({}).toArray();
  if (!docs || docs.length === 0) return null;

  const keys = docs
    .filter((doc) => !doc.expiresAt || new Date(doc.expiresAt).getTime() + 2592000_000 > now)
    .map((doc) => {
      const publicKey =
        typeof doc.publicKey === "string"
          ? JSON.parse(doc.publicKey)
          : doc.publicKey;
      return {
        ...publicKey,
        kid: doc.id || String(doc._id),
      };
    });

  if (keys.length === 0) return null;

  cachedLocalJwkSet = createLocalJWKSet({ keys });
  cachedLocalJwkFetchedAt = now;
  return cachedLocalJwkSet;
};

const getRemoteJwkSet = () => {
  if (!remoteJwkSet) {
    const jwksUrl = new URL("/api/auth/jwks", env.betterAuthUrl);
    remoteJwkSet = createRemoteJWKSet(jwksUrl);
  }
  return remoteJwkSet;
};

const verifyBetterAuthJwt = async (token) => {
  const localSet = await getLocalJwkSet(false);
  if (localSet) {
    try {
      const { payload } = await jwtVerify(token, localSet);
      return payload;
    } catch (err) {
      if (err?.code === "ERR_JWKS_NO_MATCHING_KEY") {
        const refreshedSet = await getLocalJwkSet(true);
        if (refreshedSet) {
          const { payload } = await jwtVerify(token, refreshedSet);
          return payload;
        }
      } else {
        throw err;
      }
    }
  }

  const remote = getRemoteJwkSet();
  const { payload } = await jwtVerify(token, remote);
  return payload;
};

const verifySessionViaAuthEndpoint = async (cookieHeader) => {
  if (!cookieHeader) return null;
  try {
    const sessionUrl = new URL("/api/auth/get-session", env.betterAuthUrl);
    const response = await fetch(sessionUrl.toString(), {
      method: "GET",
      headers: { cookie: cookieHeader },
    });
    if (!response.ok) return null;
    const data = await response.json();
    return data?.user || null;
  } catch {
    return null;
  }
};

const syncUserProfile = async ({ authUserId, email, name, image }) => {
  if (!authUserId || !email) {
    throw new ApiError(401, "Invalid authentication identity payload.");
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  let userProfile = await User.findOne({
    $or: [{ authUserId: String(authUserId) }, { email: normalizedEmail }],
  });

  if (!userProfile) {
    userProfile = await User.create({
      authUserId: String(authUserId),
      name: String(name || normalizedEmail.split("@")[0]).trim(),
      email: normalizedEmail,
      role: "citizen",
      profileImage: image || "",
      isActive: true,
    });
    return userProfile;
  }

  // Keep authUserId linked and sync basic display attributes if unset
  let dirty = false;
  if (userProfile.authUserId !== String(authUserId)) {
    userProfile.authUserId = String(authUserId);
    dirty = true;
  }
  if (!userProfile.profileImage && image) {
    userProfile.profileImage = image;
    dirty = true;
  }
  if (dirty) {
    await userProfile.save();
  }

  return userProfile;
};

/**
 * Verifies the Better Auth JWT (or session cookie fallback), loads the
 * authoritative application User profile from MongoDB, and rejects inactive accounts.
 */
const authenticate = async (req, res, next) => {
  try {
    await connectDB();

    const authHeader = req.headers.authorization || "";
    const bearerToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";

    let authIdentity = null;

    if (bearerToken) {
      try {
        const payload = await verifyBetterAuthJwt(bearerToken);
        authIdentity = {
          authUserId: payload.sub || payload.id,
          email: payload.email,
          name: payload.name,
          image: payload.image || null,
        };
      } catch {
        throw new ApiError(401, "Invalid or expired authentication token.");
      }
    } else if (req.headers.cookie) {
      const sessionUser = await verifySessionViaAuthEndpoint(req.headers.cookie);
      if (sessionUser) {
        authIdentity = {
          authUserId: sessionUser.id,
          email: sessionUser.email,
          name: sessionUser.name,
          image: sessionUser.image || null,
        };
      }
    }

    if (!authIdentity?.authUserId) {
      throw new ApiError(401, "Authentication required. Please sign in.");
    }

    const userProfile = await syncUserProfile(authIdentity);

    if (!userProfile.isActive) {
      throw new ApiError(
        403,
        "Your account has been deactivated. Contact a system administrator."
      );
    }

    req.auth = authIdentity;
    req.user = userProfile;
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = {
  authenticate,
  syncUserProfile,
};
