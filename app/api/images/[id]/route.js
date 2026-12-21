import { getProductImage } from "@/lib/tools/images";

/** GET /api/images/:id — картинка товара, загруженная через админку (WebP 600×600). */
export async function GET(request, { params }) {
  const { id } = await params;
  const image = await getProductImage(id);
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(image.data, {
    headers: {
      "Content-Type": image.mime,
      "Content-Length": String(image.data.length),
      // У каждой новой картинки новый id, поэтому содержимое по адресу не меняется
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
