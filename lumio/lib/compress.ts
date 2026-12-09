import imageCompression from "browser-image-compression";

// Shrinks a photo to max 1080px and under 300 KB before upload.
// Re-encoding also strips EXIF data (including GPS location) from phone photos.
export async function compressPhoto(file: File): Promise<File> {
  return imageCompression(file, {
    maxWidthOrHeight: 1080,
    maxSizeMB: 0.3,
    fileType: "image/jpeg",
    initialQuality: 0.8,
    useWebWorker: true,
    preserveExif: false,
  });
}
