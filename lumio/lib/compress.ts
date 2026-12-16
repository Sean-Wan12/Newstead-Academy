// Shrinks a photo to max 1080px and under 300 KB before upload.
// Re-encoding also strips EXIF data (including GPS location) from phone photos.
export async function compressPhoto(file: File): Promise<File> {
  // Loaded only when a photo is picked, so the classroom page opens faster.
  const { default: imageCompression } = await import("browser-image-compression");
  return imageCompression(file, {
    maxWidthOrHeight: 1080,
    maxSizeMB: 0.3,
    fileType: "image/jpeg",
    initialQuality: 0.8,
    // The worker would fetch its code from an outside site; keep children's photos on our own code.
    useWebWorker: false,
    preserveExif: false,
  });
}
