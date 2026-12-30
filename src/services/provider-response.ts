/** Network and JSON parser errors may contain request or patient details. */
export async function fetchProvider(fetchImpl: typeof fetch, url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetchImpl(url, { ...init, redirect: "error" });
  } catch {
    throw new Error("CGM provider request failed. Check the configured region, network and timeout.");
  }
}

export async function providerJson(response: Response): Promise<Record<string, unknown>> {
  try {
    const value: unknown = await response.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch {
    throw new Error("CGM provider returned an invalid response.");
  }
}
