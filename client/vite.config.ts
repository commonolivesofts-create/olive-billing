import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ command, mode, isPreview }) => {
  const publicEnv = loadEnv(mode, ".", "VITE_");

  const apiBaseUrl = publicEnv.VITE_API_BASE_URL ?? "/api/v1";

  if (apiBaseUrl !== "/api/v1") {
    throw new Error("VITE_API_BASE_URL must be /api/v1.");
  }

  const unexpectedVariables = Object.keys(publicEnv).filter(
    (key) => key !== "VITE_API_BASE_URL",
  );

  if (unexpectedVariables.length > 0) {
    throw new Error("Unapproved VITE_ environment variables detected.");
  }

  const isDevelopmentServer = command === "serve" && isPreview !== true;

  let proxyTarget: string | undefined;

  if (isDevelopmentServer) {
    const privateEnv = loadEnv(mode, ".", "DEV_API_PROXY_TARGET");

    const target = privateEnv.DEV_API_PROXY_TARGET?.trim();

    if (!target) {
      throw new Error(
        "DEV_API_PROXY_TARGET is required for local development.",
      );
    }

    let targetUrl: URL;

    try {
      targetUrl = new URL(target);
    } catch {
      throw new Error(
        "DEV_API_PROXY_TARGET must be a valid HTTP or HTTPS URL.",
      );
    }

    if (
      !["http:", "https:"].includes(targetUrl.protocol) ||
      targetUrl.username ||
      targetUrl.password ||
      targetUrl.pathname !== "/" ||
      targetUrl.search ||
      targetUrl.hash
    ) {
      throw new Error(
        "DEV_API_PROXY_TARGET must be an HTTP or HTTPS origin without credentials, paths, queries or fragments.",
      );
    }

    proxyTarget = targetUrl.origin;
  }

  return {
    plugins: [react(), tailwindcss()],

    server: {
      host: "localhost",
      port: 5173,
      strictPort: true,

      ...(proxyTarget
        ? {
            proxy: {
              "^/api/v1(?:/|\\?|$)": {
                target: proxyTarget,
                changeOrigin: true,
              },
            },
          }
        : {}),
    },

    preview: {
      proxy: {},
    },

    build: {
      outDir: "dist",
      sourcemap: false,
    },
  };
});
