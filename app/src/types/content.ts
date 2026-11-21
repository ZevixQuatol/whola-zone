import type { DomainPoint } from "./domain";

export type ContentAuthor = {
  id: string;
  handle: string;
  name: string;
};

export type ContentDomain = {
  id: string;
  slug: string;
  name: string;
};

export type Content = {
  id: string;
  slug: string;
  title: string;
  bodyMd: string;
  summary: string;
  author: ContentAuthor;
  domain?: ContentDomain;
  parentId?: string;
  reviewStatus: "PENDING" | "APPROVED" | "REJECTED";
  reviewedAt?: string;
  replyCount: number;
  points: DomainPoint[];
  createdAt: string;
  updatedAt: string;
};

export type ContentInput = {
  title: string;
  bodyMd: string;
  domainId?: string;
  pointIds: string[];
};
