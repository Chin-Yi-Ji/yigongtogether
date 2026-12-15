/**
 * 在瀏覽器端把大頭照縮到最長邊 512px 並轉成 WebP（取代原本伺服器端的 sharp，
 * 因為 Cloudflare Workers 無法執行 sharp 這類原生套件）。
 * 處理失敗（例如瀏覽器不支援）時回傳原檔，由伺服器端照舊檢查格式與大小。
 */
const AVATAR_MAX_SIZE = 512
const WEBP_QUALITY = 0.82

export async function resizeAvatar(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
    const scale = Math.min(1, AVATAR_MAX_SIZE / Math.max(bitmap.width, bitmap.height))
    const w = Math.max(1, Math.round(bitmap.width * scale))
    const h = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement("canvas")
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext("2d")
    if (!ctx) return file
    ctx.drawImage(bitmap, 0, 0, w, h)
    bitmap.close?.()
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", WEBP_QUALITY)
    )
    if (!blob || blob.type !== "image/webp") return file
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" })
  } catch {
    return file
  }
}
