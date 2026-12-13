const BASE = (
  import.meta.env.VITE_INTELLIGENCE_API_URL || "http://localhost:8001"
).replace(/\/$/, "");
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(BASE + path, init);
  } catch {
    throw new Error(
      "Intelligence backend is unreachable. Check port 8001 and the API URL in Settings.",
    );
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = body?.detail;
    throw new Error(
      typeof detail === "string"
        ? detail
        : detail?.issues
          ? detail.issues.map((i: { message: string }) => i.message).join(" ")
          : Array.isArray(detail)
            ? detail.map((i: { msg: string }) => i.msg).join(" ")
            : `Request failed (${response.status}).`,
    );
  }
  return body as T;
}
export const post = <T>(path: string, data: unknown, signal?: AbortSignal) =>
  request<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal,
  });
export { BASE };
