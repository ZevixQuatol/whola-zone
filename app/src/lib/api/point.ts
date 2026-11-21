import type {
  AdminPointInput,
  AuthorityInput,
  BoundPoint,
  CardKind,
  MergeSuggestion,
  Point,
  PointAlias,
  PointDetail,
} from "@/types/point";
import { request } from "./client";

export const pointApi = {
  search: (query = "", limit = 30) =>
    request<{ items: Point[] }>(`/points?q=${encodeURIComponent(query)}&limit=${limit}`),
  detail: (slug: string) => request<PointDetail>(`/points/${encodeURIComponent(slug)}`),
  create: (input: { name: string; description: string; aliases: string[] }) =>
    request<{ point: Point }>("/points", { method: "POST", body: JSON.stringify(input) }),
  mine: () => request<{ items: BoundPoint[] }>("/account/points"),
  userPoints: (handle: string) =>
    request<{ items: BoundPoint[] }>(`/users/${encodeURIComponent(handle)}/points`),
  bind: (id: string, kind: CardKind) =>
    request<void>(`/account/points/${id}`, { method: "PUT", body: JSON.stringify({ kind }) }),
  unbind: (id: string) => request<void>(`/account/points/${id}`, { method: "DELETE" }),
  suggestMerge: (sourceId: string, targetId: string, reason: string) =>
    request<void>("/points/merge-suggestions", {
      method: "POST",
      body: JSON.stringify({ sourceId, targetId, reason }),
    }),
  adminSearch: (query = "", state = "ACTIVE") =>
    request<{ items: Point[] }>(`/admin/points?q=${encodeURIComponent(query)}&state=${state}&limit=100`),
  adminCreate: (input: AdminPointInput) =>
    request<{ point: Point }>("/admin/points", { method: "POST", body: JSON.stringify(input) }),
  adminImport: (items: AdminPointInput[]) =>
    request<{ items: Point[] }>("/admin/points/import", { method: "POST", body: JSON.stringify({ items }) }),
  update: (id: string, input: { name: string; description: string }) =>
    request<{ point: Point }>(`/admin/points/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  addAlias: (id: string, alias: string) =>
    request<{ alias: PointAlias }>(`/admin/points/${id}/aliases`, {
      method: "POST",
      body: JSON.stringify({ alias }),
    }),
  deleteAlias: (id: string, aliasId: string) =>
    request<void>(`/admin/points/${id}/aliases/${aliasId}`, { method: "DELETE" }),
  setAuthority: (id: string, input: AuthorityInput) =>
    request<void>(`/admin/points/${id}/authority`, { method: "PUT", body: JSON.stringify(input) }),
  mergeSuggestions: () => request<{ items: MergeSuggestion[] }>("/admin/point-merges"),
  resolveMerge: (id: string, approve: boolean) =>
    request<void>(`/admin/point-merges/${id}/${approve ? "approve" : "reject"}`, { method: "POST" }),
};
