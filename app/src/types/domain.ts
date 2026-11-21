import type { PointAuthority, PointOrigin } from "./point";

export type DomainPoint = {
  id: string;
  slug: string;
  name: string;
  origin: PointOrigin;
  authority: PointAuthority;
};

export type Domain = {
  id: string;
  slug: string;
  name: string;
  description: string;
  createdBy?: string;
  memberCount: number;
  seedPoints: DomainPoint[];
  createdAt: string;
};

export type PointCorrelation = {
  point: DomainPoint;
  sharedDomains: number;
};
