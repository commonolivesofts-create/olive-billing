import app from "./app.js";
import { getServerConfig } from "./config/env.js";

const config = getServerConfig();

app.listen(config.port, config.host, () => {
  console.log(
    `Olive Billing API running on ${config.host}:${config.port}`,
  );

  console.log(`Environment: ${config.environment}`);
});
