let csrfToken: string | null = null;

export function setCsrfToken(token: string): void {
  if (!token.trim()) {
    throw new Error("Invalid CSRF token.");
  }

  csrfToken = token;
}

export function getCsrfToken(): string | null {
  return csrfToken;
}

export function clearCsrfToken(): void {
  csrfToken = null;
}
