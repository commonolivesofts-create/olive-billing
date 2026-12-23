import app from "./app.js";
import { startRecurringDraftWorker } from "./modules/billing-plans/billing-plans.worker.js";
import { getServerConfig } from "./config/env.js";

const config = getServerConfig();

const server = app.listen(config.port, config.host, () => {
  console.log(
    `Olive Billing API running on ${config.host}:${config.port}`,
  );

  console.log(`Environment: ${config.environment}`);
  const stopWorker = startRecurringDraftWorker();
  server.once("close", stopWorker);
});
