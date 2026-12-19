import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getServerConfig } from "../src/config/env.js";

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("PORT", "5000");
  vi.stubEnv("TEST_BIND_HOST", undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Server bind configuration", () => {
  it("defaults development to loopback", () => {
    expect(getServerConfig()).toMatchObject({
      environment: "development",
      host: "127.0.0.1",
      port: 5000,
    });
  });

  it("defaults production to loopback", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PORT", "5000");

    expect(getServerConfig().host).toBe("127.0.0.1");
  });

  it("ignores TEST_BIND_HOST outside test", () => {
    vi.stubEnv("TEST_BIND_HOST", "192.168.50.10");

    expect(getServerConfig().host).toBe("127.0.0.1");
  });

  it("defaults test to loopback when no host is configured", () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("PORT", "5001");

    expect(getServerConfig()).toMatchObject({
      environment: "test",
      host: "127.0.0.1",
      port: 5001,
    });
  });

  it("allows an explicit private IPv4 host in test", () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("PORT", "5001");
    vi.stubEnv("TEST_BIND_HOST", "192.168.50.10");

    expect(getServerConfig()).toMatchObject({
      environment: "test",
      host: "192.168.50.10",
      port: 5001,
    });
  });

  it.each(["0.0.0.0", "8.8.8.8", "127.0.0.1.5", "not-a-host", "192.168.01.9"])(
    "rejects unsafe or invalid test bind host %j",
    (host) => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("PORT", "5001");
      vi.stubEnv("TEST_BIND_HOST", host);

      expect(() => getServerConfig()).toThrow(/TEST_BIND_HOST/);
    },
  );
});
