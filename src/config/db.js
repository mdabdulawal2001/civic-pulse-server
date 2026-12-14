const mongoose = require("mongoose");
const env = require("./env");

let connectionPromise = null;
let transactionsSupported = null;

/**
 * Connects Mongoose to CivicPulseDB once and reuses the pooled connection
 * across serverless invocations and Express requests.
 */
const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (connectionPromise) {
    return connectionPromise;
  }

  if (!env.mongoUri) {
    throw new Error("MONGODB_URI is missing in environment configuration.");
  }

  connectionPromise = mongoose
    .connect(env.mongoUri, {
      dbName: "CivicPulseDB",
      autoIndex: true,
      maxPoolSize: 10,
    })
    .then(async (conn) => {
      console.log("✅ Mongoose connected to CivicPulseDB");
      try {
        const admin = conn.connection.db.admin();
        const hello = await admin.command({ hello: 1 });
        transactionsSupported = Boolean(hello.setName || hello.msg === "isdbgrid");
      } catch {
        transactionsSupported = false;
      }
      return conn.connection;
    })
    .catch((err) => {
      connectionPromise = null;
      console.error("❌ Mongoose connection error:", err.message);
      throw err;
    });

  return connectionPromise;
};

const isTransactionSupported = () => Boolean(transactionsSupported);

module.exports = {
  connectDB,
  isTransactionSupported,
};
