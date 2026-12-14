const mongoose = require("mongoose");
const { isTransactionSupported } = require("../config/db");

/**
 * Executes multi-document writes inside a MongoDB transaction when the
 * connected deployment is a replica set or sharded cluster; falls back
 * to direct sequential execution on standalone MongoDB instances.
 */
const runInTransaction = async (work) => {
  if (!isTransactionSupported()) {
    return work(null);
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (error) {
    // Some Atlas / local configs report support yet reject transactions at runtime
    if (
      error?.code === 20 ||
      error?.message?.includes("Transaction numbers are only allowed on a replica set")
    ) {
      return work(null);
    }
    throw error;
  } finally {
    await session.endSession();
  }
};

module.exports = {
  runInTransaction,
};
