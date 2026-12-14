const dotenv = require("dotenv");

dotenv.config();

const parseAllowedOrigins = () => {
  const origins = new Set();
  const candidates = [
    process.env.NEXT_PUBLIC_BETTER_AUTH_URL,
    process.env.CLIENT_URL,
    process.env.BETTER_AUTH_URL,
  ].filter(Boolean);

  for (const raw of candidates) {
    try {
      const parsed = new URL(raw);
      origins.add(parsed.origin);
      if (parsed.hostname === "localhost") {
        origins.add(`${parsed.protocol}//127.0.0.1${parsed.port ? `:${parsed.port}` : ""}`);
      } else if (parsed.hostname === "127.0.0.1") {
        origins.add(`${parsed.protocol}//localhost${parsed.port ? `:${parsed.port}` : ""}`);
      }
    } catch {
      // Ignore malformed URL entries
    }
  }

  return Array.from(origins);
};

const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || "development",
  mongoUri: process.env.MONGODB_URI || "",
  betterAuthUrl:
    process.env.BETTER_AUTH_URL ||
    process.env.NEXT_PUBLIC_BETTER_AUTH_URL ||
    "http://localhost:3000",
  allowedOrigins: parseAllowedOrigins(),
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || "",
    apiKey: process.env.CLOUDINARY_API_KEY || "",
    apiSecret: process.env.CLOUDINARY_API_SECRET || "",
  },
};

module.exports = env;
