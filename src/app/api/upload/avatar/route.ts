import { auth } from "@/auth"
import { NextResponse } from "next/server"
import { getCloudflareContext } from "@opennextjs/cloudflare"
import { rateLimitCheck, RATE_LIMIT_PRESETS } from "@/lib/rate-limit"

const MAX_SIZE = 3 * 1024 * 1024 // 3MB
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"]
const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
}

type R2Bucket = {
  put(key: string, value: ArrayBuffer, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>
}

/**
 * 上傳大頭照到 Cloudflare R2（透過 Worker 的 R2 binding，不需要 S3 金鑰）。
 * 縮圖與轉 WebP 已在瀏覽器端完成（見 src/lib/resize-avatar.ts）。
 */
export async function POST(req: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: "請先登入" }, { status: 401 })
    }

    const { allowed, resetAt } = rateLimitCheck(
      `avatar:${session.user.id}`,
      RATE_LIMIT_PRESETS.avatarPerUser
    )
    if (!allowed) {
      return NextResponse.json(
        { message: "上傳次數過於頻繁，請稍後再試" },
        { status: 429, headers: { "Retry-After": String(Math.ceil((resetAt - Date.now()) / 1000)) } }
      )
    }

    const formData = await req.formData()
    const file = formData.get("file") as File | null
    if (!file || !file.size) {
      return NextResponse.json({ message: "請選擇圖片檔案" }, { status: 400 })
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json({ message: "僅支援 JPG、PNG、WebP、GIF" }, { status: 400 })
    }
    if (file.size > MAX_SIZE) {
      return NextResponse.json({ message: "圖片不得超過 3MB" }, { status: 400 })
    }

    const { env } = getCloudflareContext()
    const bucket = (env as { AVATARS?: R2Bucket }).AVATARS
    const baseUrl = process.env.S3_PUBLIC_URL?.replace(/\/$/, "")
    if (!bucket || !baseUrl) {
      console.error("R2 binding AVATARS 或 S3_PUBLIC_URL 未設定")
      return NextResponse.json({ message: "上傳服務未設定" }, { status: 500 })
    }

    const key = `avatars/${crypto.randomUUID()}.${EXT_BY_TYPE[file.type]}`
    await bucket.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } })
    return NextResponse.json({ url: `${baseUrl}/${key}` })
  } catch (err) {
    console.error("Avatar upload error:", err)
    return NextResponse.json({ message: "上傳失敗" }, { status: 500 })
  }
}
