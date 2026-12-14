const env = require("./src/config/env");
const { connectDB } = require("./src/config/db");
const app = require("./src/app");

if (require.main === module) {
  connectDB()
    .then(() => {
      app.listen(env.port, () => {
        console.log(`🚀 CivicPulse server listening on http://localhost:${env.port}`);
      });
    })
    .catch((err) => {
      console.error("❌ Failed to start CivicPulse server:", err.message);
      process.exit(1);
    });
}

module.exports = app;
