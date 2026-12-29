import { fileTypes, isPhoto, MAX_DOCUMENTS, MAX_FILE_BYTES, MAX_PHOTOS, type SentFile } from "./file-types";
import { post, PostError } from "./post";

// Enough to read handwriting. A photo from a phone has up to 12 MB and carries the place where it was made; this one has neither.
const WIDEST = 1600;

async function smaller(photo: File): Promise<Blob> {
  const url = URL.createObjectURL(photo);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, WIDEST / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext("2d")!;
    // Clear parts of a PNG would turn black.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No photo"))), fileTypes.jpg, 0.85),
    );
  } catch {
    throw new PostError("file_photo");
  } finally {
    URL.revokeObjectURL(url);
  }
}

// The files that are kept as a draft, until the work is handed in.
export const chosenFiles = (draft: string): SentFile[] => (draft ? JSON.parse(draft) : []);

function typeOf(file: File): string {
  // By the name, because Windows without Word does not know what a .docx is.
  const type = file.type.startsWith("image/")
    ? fileTypes.jpg
    : /\.pdf$/i.test(file.name)
      ? fileTypes.pdf
      : /\.docx$/i.test(file.name)
        ? fileTypes.docx
        : null;
  if (type === null) throw new PostError("file_kind");
  return type;
}

// Asks this address for a one-time link and puts the file into the storage.
async function upload(url: string, file: File): Promise<SentFile> {
  const type = typeOf(file);
  const bytes = type === fileTypes.jpg ? await smaller(file) : new Blob([file], { type });
  if (bytes.size === 0 || bytes.size > MAX_FILE_BYTES) throw new PostError("file_size");
  const { path, token } = await post<{ path: string; token: string }>(url, { type, size: bytes.size });
  // Only whoever sends a file needs this code.
  const { createClient } = await import("./supabase/browser");
  const { error } = await createClient().storage.from("work").uploadToSignedUrl(path, token, bytes);
  if (error) throw new PostError("failed");
  return { path, name: file.name.slice(0, 200) };
}

// One more file for the work of a day. Its own errors: file_kind, file_many, file_size, file_photo.
export async function sendFile(n: number, file: File, chosen: SentFile[]): Promise<SentFile> {
  const type = typeOf(file);
  const photos = chosen.filter(({ path }) => isPhoto(path)).length;
  const full =
    type === fileTypes.jpg ? photos >= MAX_PHOTOS : chosen.length - photos >= MAX_DOCUMENTS;
  if (full) throw new PostError("file_many");
  return upload(`/api/day/${n}/upload`, file);
}

// A file of their own for the interview. Its own errors: file_kind, file_size, file_photo, and wrong_state when there is no place left.
export const sendMaterial = (file: File): Promise<SentFile> => upload("/api/materials/upload", file);
