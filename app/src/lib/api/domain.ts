import type { Domain, PointCorrelation } from "@/types/domain";
import { request } from "./client";

export const domainApi = {
  list: (query = "", limit = 30) =>
    request<{ items: Domain[] }>(`/domains?q=${encodeURIComponent(query)}&limit=${limit}`),
  detail: (slug: string) => request<Domain>(`/domains/${encodeURIComponent(slug)}`),
  mine: () => request<{ items: Domain[] }>("/account/domains"),
  create: (input: { name: string; description: string; seedPointIds: string[] }) =>
    request<{ domain: Domain }>("/domains", { method: "POST", body: JSON.stringify(input) }),
  join: (id: string) => request<void>(`/domains/${id}/members/me`, { method: "PUT" }),
  leave: (id: string) => request<void>(`/domains/${id}/members/me`, { method: "DELETE" }),
  related: (pointId: string, limit = 20) =>
    request<{ items: PointCorrelation[] }>(`/points/${pointId}/related?limit=${limit}`),
};
