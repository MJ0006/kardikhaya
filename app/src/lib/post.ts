import en from "@/messages/en.json";

export const errorMessages: Record<string, string> = {
  signed_out: en.errorSignedOut,
  bad_input: en.errorBadInput,
  wrong_state: en.errorWrongState,
  user_cap: en.errorUserCap,
  app_cap: en.errorAppCap,
  out_of_credit: en.errorOutOfCredit,
  busy: en.errorBusy,
  failed: en.errorFailed,
};

export const blockedCodes = new Set(["user_cap", "app_cap", "out_of_credit"]);

export class PostError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.name = "PostError";
    this.code = code;
  }
}

const TIMEOUT_MS = 90_000;

export async function post<T = unknown>(
  url: string,
  body: unknown,
  method: "POST" | "PATCH" = "POST",
): Promise<T> {
  const isFormData = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: isFormData ? undefined : { "Content-Type": "application/json" },
      body: isFormData ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new PostError("failed");
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new PostError("failed");
  }

  if (!response.ok) {
    const code =
      typeof data === "object" &&
      data !== null &&
      "error" in data &&
      typeof (data as { error: unknown }).error === "string"
        ? (data as { error: string }).error
        : "failed";
    throw new PostError(code);
  }

  return data as T;
}
