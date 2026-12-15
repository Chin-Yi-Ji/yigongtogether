/**
 * 取得 Google OAuth 憑證（AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET）。
 * Cloudflare Workers 沒有本機檔案系統，因此不再支援從 yigongtogether_secret.json 讀取。
 */
export function getGoogleCredentials(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.AUTH_GOOGLE_ID
  const clientSecret = process.env.AUTH_GOOGLE_SECRET
  return clientId && clientSecret ? { clientId, clientSecret } : null
}
