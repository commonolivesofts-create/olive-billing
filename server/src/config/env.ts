type Environment = "development" | "test" | "production";

function requireEnv(name: string): string {
  const value = process.env[name];

  if (value === undefined || value.trim() === "") {
    throw new Error(`Missing environment variable: ${name}`);
  }

  return value;
}

function readPort(name: string): number {
  const port = Number(requireEnv(name));

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid port configuration: ${name}`);
  }

  return port;
}

export function getEnvironment(): Environment {
  const environment = requireEnv("NODE_ENV");

  if (
    environment !== "development" &&
    environment !== "test" &&
    environment !== "production"
  ) {
    throw new Error("Invalid NODE_ENV configuration.");
  }

  return environment;
}

export function getServerConfig() {
  return {
    environment: getEnvironment(),
    port: readPort("PORT"),
  };
}

export function getDatabaseConfig() {
  const environment = getEnvironment();
  const host = requireEnv("DB_HOST");
  const port = readPort("DB_PORT");

  const isTest = environment === "test";

  const database = requireEnv(isTest ? "TEST_DB_NAME" : "DB_NAME");

  const user = requireEnv(isTest ? "TEST_DB_USER" : "DB_USER");

  const passwordVariable = isTest ? "TEST_DB_PASSWORD" : "DB_PASSWORD";

  const password = process.env[passwordVariable];

  const isLocalDevelopment =
    environment === "development" && host === "127.0.0.1";

  if (user.toLowerCase() === "root" && !isLocalDevelopment) {
    throw new Error("Root database access is restricted to local development.");
  }

  if (password === undefined) {
    throw new Error(`Missing environment variable: ${passwordVariable}`);
  }

  if (password.trim() === "" && !isLocalDevelopment) {
    throw new Error("An empty database password is not permitted.");
  }

  if (
    isTest &&
    database.toLowerCase() === requireEnv("DB_NAME").toLowerCase()
  ) {
    throw new Error(
      "Test database must be separate from the application database.",
    );
  }

  return {
    host,
    port,
    database,
    user,
    password,
  };
}
