// The kinds of files that a person can hand in. The storage takes the same ones and nothing above 10 MB.
export const fileTypes = {
  jpg: "image/jpeg",
  png: "image/png",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const;

export type FileKind = keyof typeof fileTypes;

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_PHOTOS = 3;
export const MAX_DOCUMENTS = 1;

// text: what was read in it. null when it cannot be read.
export type SentFile = { path: string; name: string; text?: string | null };

export const isPhoto = (path: string) => /\.(jpg|png)$/.test(path);
