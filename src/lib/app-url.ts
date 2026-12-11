function isLocalhostUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(url);
}

function normalizeHostUrl(host: string): string {
  const clean = host.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  return `https://${clean}`;
}

/**
 * Resolves the canonical public URL for approval email links and metadata.
 * On Vercel, falls back to Vercel-injected production/deployment domains
 * whenever NEXT_PUBLIC_APP_URL is unset or accidentally set to localhost.
 */
export function getAppBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  const isOnVercel =
    process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV);

  if (configured && !(isOnVercel && isLocalhostUrl(configured))) {
    return configured;
  }

  if (isOnVercel) {
    const prodHost = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
    const deployHost = process.env.VERCEL_URL?.trim();

    if (process.env.VERCEL_ENV === "production" && prodHost) {
      return normalizeHostUrl(prodHost);
    }
    if (deployHost) {
      return normalizeHostUrl(deployHost);
    }
    if (prodHost) {
      return normalizeHostUrl(prodHost);
    }
    return "https://memo-gmm.vercel.app";
  }

  return configured || "http://localhost:3000";
}
