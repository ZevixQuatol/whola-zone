import type { Content, ContentInput } from "@/types/content";
import { request } from "./client";

function slugPath(slug: string) {
  try {
    return encodeURIComponent(decodeURIComponent(slug));
  } catch {
    return encodeURIComponent(slug);
  }
}

export const contentApi = {
  list: (filter: { q?: string; domainId?: string; pointId?: string; limit?: number } = {}) => {
    const query = new URLSearchParams();
    if (filter.q) query.set("q", filter.q);
    if (filter.domainId) query.set("domainId", filter.domainId);
    if (filter.pointId) query.set("pointId", filter.pointId);
    query.set("limit", String(filter.limit ?? 100));
    return request<{ items: Content[] }>(`/contents?${query}`);
  },
  detail: (slug: string) => request<Content>(`/contents/${slugPath(slug)}`),
  create: (input: ContentInput) =>
    request<{ content: Content }>("/contents", { method: "POST", body: JSON.stringify(input) }),
  delete: (slug: string) =>
    request<void>(`/contents/${slugPath(slug)}`, { method: "DELETE" }),
  replies: (slug: string) =>
    request<{ items: Content[] }>(`/contents/${slugPath(slug)}/replies?limit=100`),
  reply: (slug: string, bodyMd: string) =>
    request<{ reply: Content }>(`/contents/${slugPath(slug)}/replies`, {
      method: "POST",
      body: JSON.stringify({ bodyMd }),
    }),
};
