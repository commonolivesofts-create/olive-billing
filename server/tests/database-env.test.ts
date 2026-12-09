
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  getDatabaseConfig,
  getMigrationDatabaseConfig,
} from "../src/config/env.js";

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");

  vi.stubEnv("DB_HOST", "127.0.0.1");

  vi.stubEnv("DB_PORT", "3307");

  vi.stubEnv("DB_NAME", "mock_development");

  vi.stubEnv("DB_USER", "mock_runtime");

  vi.stubEnv("DB_PASSWORD", "mock-runtime-value");

  vi.stubEnv("TEST_DB_NAME", "mock_testing");

  vi.stubEnv("TEST_DB_USER", "mock_test_runtime");

  vi.stubEnv("TEST_DB_PASSWORD", "mock-test-value");

  vi.stubEnv("MIGRATION_DB_USER", undefined);

  vi.stubEnv("MIGRATION_DB_PASSWORD", undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Runtime database configuration", () => {
  it("selects development runtime credentials", () => {
    expect(getDatabaseConfig()).toMatchObject({
      database: "mock_development",
      user: "mock_runtime",
    });
  });

  it("selects isolated test runtime credentials", () => {
    vi.stubEnv("NODE_ENV", "test");

    expect(getDatabaseConfig()).toMatchObject({
      database: "mock_testing",
      user: "mock_test_runtime",
    });
  });

  it("rejects root database accounts", () => {
    vi.stubEnv("DB_USER", " ROOT ");

    expect(() => getDatabaseConfig()).toThrow(
      "Root database access is not permitted.",
    );
  });

  it("rejects empty runtime passwords", () => {
    vi.stubEnv("DB_PASSWORD", "");

    expect(() => getDatabaseConfig()).toThrow();
  });

  it("preserves password whitespace", () => {
    vi.stubEnv("DB_PASSWORD", " mock-value ");

    expect(getDatabaseConfig().password).toBe(
      " mock-value ",
    );
  });

  it("rejects migration credentials in runtime configuration", () => {
    vi.stubEnv("MIGRATION_DB_USER", "mock_migrator");

    expect(() => getDatabaseConfig()).toThrow(
      "Migration credentials are not permitted",
    );
  });

  it("rejects migration password in runtime configuration", () => {
    vi.stubEnv("MIGRATION_DB_PASSWORD", "");

    expect(() => getDatabaseConfig()).toThrow(
      "Migration credentials are not permitted",
    );
  });

  it("rejects the development database as the test target", () => {
    vi.stubEnv("NODE_ENV", "test");

    vi.stubEnv("TEST_DB_NAME", "mock_development");

    expect(() => getDatabaseConfig()).toThrow(
      "Test database must be separate",
    );
  });

  it("rejects the development account as the test runtime account", () => {
    vi.stubEnv("NODE_ENV", "test");

    vi.stubEnv("TEST_DB_USER", "mock_runtime");

    expect(() => getDatabaseConfig()).toThrow(
      "Test database must use a separate runtime account.",
    );
  });

  it("rejects invalid database ports", () => {
    vi.stubEnv("DB_PORT", "65536");

    expect(() => getDatabaseConfig()).toThrow(
      "Invalid port configuration",
    );
  });
});

describe("Migration database configuration", () => {
  beforeEach(() => {
    vi.stubEnv(
      "MIGRATION_DB_USER",
      "mock_migrator",
    );

    vi.stubEnv(
      "MIGRATION_DB_PASSWORD",
      "mock-migration-value",
    );
  });

  it("selects separate development migration credentials", () => {
    expect(
      getMigrationDatabaseConfig("development"),
    ).toMatchObject({
      database: "mock_development",
      user: "mock_migrator",
    });
  });

  it("selects separate test migration credentials", () => {
    vi.stubEnv("NODE_ENV", "test");

    vi.stubEnv(
      "MIGRATION_DB_USER",
      "mock_test_migrator",
    );

    expect(
      getMigrationDatabaseConfig("test"),
    ).toMatchObject({
      database: "mock_testing",
      user: "mock_test_migrator",
    });
  });

  it("rejects an incorrect migration environment", () => {
    expect(() =>
      getMigrationDatabaseConfig("test"),
    ).toThrow("Migration environment mismatch.");
  });

  it("rejects non-local migration hosts", () => {
    vi.stubEnv("DB_HOST", "192.0.2.1");

    expect(() =>
      getMigrationDatabaseConfig("development"),
    ).toThrow("Migration database must be local.");
  });

  it("rejects root migration accounts", () => {
    vi.stubEnv("MIGRATION_DB_USER", "root");

    expect(() =>
      getMigrationDatabaseConfig("development"),
    ).toThrow("Root database access is not permitted.");
  });

  it("rejects runtime accounts for migrations", () => {
    vi.stubEnv("MIGRATION_DB_USER", "mock_runtime");

    expect(() =>
      getMigrationDatabaseConfig("development"),
    ).toThrow(
      "Migration and runtime accounts must be separate.",
    );
  });

  it("rejects the development runtime account for test migrations", () => {
    vi.stubEnv("NODE_ENV", "test");

    vi.stubEnv("MIGRATION_DB_USER", "mock_runtime");

    expect(() =>
      getMigrationDatabaseConfig("test"),
    ).toThrow(
      "Test migration cannot use the development runtime account.",
    );
  });

  it("rejects missing migration passwords", () => {
    vi.stubEnv("MIGRATION_DB_PASSWORD", undefined);

    expect(() =>
      getMigrationDatabaseConfig("development"),
    ).toThrow();
  });
});
