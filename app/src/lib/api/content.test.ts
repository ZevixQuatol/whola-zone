import { afterEach, describe, expect, it, vi } from "vitest";
import { contentApi } from "./content";

describe("Content API", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("normalizes an encoded Chinese route parameter before requesting content", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({}), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetch);

    await contentApi.detail("%E5%86%85%E5%AE%B9%E6%B5%8B%E8%AF%95-d20978ea");

    expect(fetch).toHaveBeenCalledWith(
      "/api/v1/contents/%E5%86%85%E5%AE%B9%E6%B5%8B%E8%AF%95-d20978ea",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("deletes an encoded Chinese slug with the immutable content endpoint", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);

    await contentApi.delete("%E5%86%85%E5%AE%B9%E6%B5%8B%E8%AF%95-d20978ea");

    expect(fetch).toHaveBeenCalledWith(
      "/api/v1/contents/%E5%86%85%E5%AE%B9%E6%B5%8B%E8%AF%95-d20978ea",
      expect.objectContaining({ method: "DELETE" }),
    );
  });
});
