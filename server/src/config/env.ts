type Environment = "development" | "test" | "production";

type MigrationEnvironment = "development" | "test";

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

function validateDatabaseUser(user: string): void {
  if (user.trim().toLowerCase() === "root") {
    throw new Error("Root database access is not permitted.");
  }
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

function getBindHost(environment: Environment): string {
  const defaultHost = "127.0.0.1";

  // Non-test environments always stay on loopback.
  if (environment !== "test") {
    return defaultHost;
  }

  const configured = process.env.TEST_BIND_HOST?.trim();

  if (!configured) {
    return defaultHost;
  }

  const octets = configured.split(".");

  if (
    octets.length !== 4 ||
    octets.some(
      (octet) =>
        !/^(?:0|[1-9]\d{0,2})$/.test(octet) ||
        Number(octet) > 255,
    )
  ) {
    throw new Error("Invalid TEST_BIND_HOST configuration.");
  }

  const [first, second] = octets.map(Number);
  const isLoopback = first === 127;
  const isPrivate =
    first === 10 ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168);

  if (!isLoopback && !isPrivate) {
    throw new Error(
      "TEST_BIND_HOST must be a loopback or private IPv4 address.",
    );
  }

  return configured;
}

export function getServerConfig() {
  const environment = getEnvironment();

  return {
    environment,
    host: getBindHost(environment),
    port: readPort("PORT"),
  };
}

function getDatabaseTarget(environment: Environment) {
  const host = requireEnv("DB_HOST");
  const port = readPort("DB_PORT");
  const isTest = environment === "test";

  const database = requireEnv(
    isTest ? "TEST_DB_NAME" : "DB_NAME",
  );

  const runtimeUser = requireEnv(
    isTest ? "TEST_DB_USER" : "DB_USER",
  );

  validateDatabaseUser(runtimeUser);

  if (isTest) {
    const developmentDatabase = requireEnv("DB_NAME");
    const developmentUser = requireEnv("DB_USER");

    if (
      database.toLowerCase() ===
      developmentDatabase.toLowerCase()
    ) {
      throw new Error(
        "Test database must be separate from the application database.",
      );
    }

    if (
      runtimeUser.toLowerCase() ===
      developmentUser.toLowerCase()
    ) {
      throw new Error(
        "Test database must use a separate runtime account.",
      );
    }
  }

  return {
    host,
    port,
    database,
    runtimeUser,
  };
}

export function getDatabaseConfig() {
  const environment = getEnvironment();

  if (
    process.env.MIGRATION_DB_USER !== undefined ||
    process.env.MIGRATION_DB_PASSWORD !== undefined
  ) {
    throw new Error(
      "Migration credentials are not permitted in the runtime environment.",
    );
  }

  const target = getDatabaseTarget(environment);

  const password = requireEnv(
    environment === "test"
      ? "TEST_DB_PASSWORD"
      : "DB_PASSWORD",
  );

  return {
    host: target.host,
    port: target.port,
    database: target.database,
    user: target.runtimeUser,
    password,
  };
}

export function getMigrationDatabaseConfig(
  expectedEnvironment: MigrationEnvironment,
) {
  const environment = getEnvironment();

  if (environment !== expectedEnvironment) {
    throw new Error("Migration environment mismatch.");
  }

  const target = getDatabaseTarget(environment);

  if (target.host !== "127.0.0.1") {
    throw new Error("Migration database must be local.");
  }

  const user = requireEnv("MIGRATION_DB_USER");
  const password = requireEnv("MIGRATION_DB_PASSWORD");

  validateDatabaseUser(user);

  if (
    user.toLowerCase() ===
    target.runtimeUser.toLowerCase()
  ) {
    throw new Error(
      "Migration and runtime accounts must be separate.",
    );
  }

  if (
    environment === "test" &&
    user.toLowerCase() ===
      requireEnv("DB_USER").toLowerCase()
  ) {
    throw new Error(
      "Test migration cannot use the development runtime account.",
    );
  }

  return {
    host: target.host,
    port: target.port,
    database: target.database,
    user,
    password,
  };
}