
const BUCKET_NAME = "vendor-images";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const IMAGE_EXTENSIONS = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

export async function uploadVendorImage(client, vendorId, file) {
  // 1. Validate vendor ID.

  const id = Number(vendorId);

  if (
    !Number.isInteger(id) ||
    id < 1 ||
    id > 2147483647
  ) {
    throw new Error("Invalid vendor ID.");
  }

  // 2. Validate the selected file.

  if (!(file instanceof File)) {
    throw new Error("Please select a valid image.");
  }

  const extension = IMAGE_EXTENSIONS.get(file.type);

  if (!extension) {
    throw new Error(
      "Please select a JPG, PNG or WebP image.",
    );
  }

  if (file.size === 0 || file.size > MAX_IMAGE_SIZE) {
    throw new Error(
      "Image size must be between 1 byte and 5 MiB.",
    );
  }

  // 3. Generate a unique storage object path.

  const filename = `${crypto.randomUUID()}.${extension}`;
  const imagePath = `${id}/${filename}`;

  // 4. Upload without overwriting existing images.

  const { data, error } = await client.storage
    .from(BUCKET_NAME)
    .upload(imagePath, file, {
      contentType: file.type,
      cacheControl: "3600",
      upsert: false,
    });

  // 5. Confirm the upload result.

  if (error || data?.path !== imagePath) {
    throw new Error(
      "Could not confirm the image upload.",
    );
  }

  // 6. Return the confirmed storage path.

  return imagePath;
}
