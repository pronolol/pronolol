export const FRONTEND_URL =
  process.env.FRONTEND_URL || "https://pronolol.telunya.com"

export const COOKIE_DOMAIN = `.${new URL(FRONTEND_URL).hostname}`
