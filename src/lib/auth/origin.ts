export function configurePreviewAuthOrigin(environment: NodeJS.ProcessEnv = process.env): void {
  if (environment.E2B_SANDBOX !== "true") return;

  // NextAuth v4 uses forwarded host/protocol only when host trust is enabled.
  // Arena/E2B provides the preview host and TLS termination at its proxy.
  environment.AUTH_TRUST_HOST = "true";

  // A copied local .env commonly pins localhost, which would override the preview
  // host and produce cookies/callbacks for the wrong origin.
  const configuredUrl = environment.NEXTAUTH_URL?.trim();
  if (!configuredUrl) return;

  try {
    const hostname = new URL(configuredUrl).hostname.toLowerCase();
    if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || hostname === "::1") {
      delete environment.NEXTAUTH_URL;
    }
  } catch {
    // Leave malformed explicit values untouched so NextAuth can report the config error.
  }
}
