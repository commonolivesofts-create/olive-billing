import app from "./app.js";
import { getServerConfig } from "./config/env.js";

const config = getServerConfig();

app.listen(config.port, "127.0.0.1", () => {
  console.log(`Olive Billing API running on port ${config.port}`);

  console.log(`Environment: ${config.environment}`);
});
