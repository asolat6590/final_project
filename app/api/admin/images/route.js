import { adminRoute } from "../guard";
import { AdminError } from "@/lib/tools/admin";
import { ImageError, MAX_UPLOAD_BYTES, saveProductImage } from "@/lib/tools/images";

/** POST /api/admin/images (multipart: file, fit=cover|contain) → { url, bytes } — загрузить картинку товара. */
export const POST = adminRoute(async (request) => {
  let form;
  try {
    form = await request.formData();
  } catch {
    throw new AdminError("Ожидается файл (multipart/form-data)");
  }
  const file = form.get("file");
  if (!file || typeof file === "string") throw new AdminError("Выберите файл картинки");
  if (file.size > MAX_UPLOAD_BYTES) throw new AdminError("Файл больше 4 МБ");
  try {
    const fit = form.get("fit") === "contain" ? "contain" : "cover";
    const image = await saveProductImage(Buffer.from(await file.arrayBuffer()), { fit });
    return { url: image.url, bytes: image.bytes };
  } catch (error) {
    if (error instanceof ImageError) throw new AdminError(error.message);
    throw error;
  }
});
