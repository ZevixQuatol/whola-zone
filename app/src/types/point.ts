export type PointOrigin = "USER_DEFINED" | "CONTENT_DERIVED" | "SYSTEM_PRESET" | "SYSTEM_IMPORTED";
export type PointAuthority = "COMMUNITY" | "PLATFORM" | "PUBLIC_STANDARD" | "EXTERNAL_AUTHORITY";
export type PointState = "ACTIVE" | "MERGED" | "DISABLED";
export type CardKind = "INTEREST" | "SKILL" | "PROFESSION" | "FIELD" | "OTHER";

export type Point = {
  id: string;
  slug: string;
  name: string;
  description: string;
  origin: PointOrigin;
  authority: PointAuthority;
  state: PointState;
  boundCount: number;
  createdAt: string;
};

export type PointAlias = {
  id: string;
  name: string;
  kind: "ALIAS" | "FORMER_NAME";
};

export type PointAuthorityRecord = {
  id: string;
  authority: Exclude<PointAuthority, "COMMUNITY">;
  org: string;
  sourceName: string;
  sourceUrl: string;
  externalId: string;
  validFrom?: string;
  validTo?: string;
  status: "CURRENT" | "REVOKED";
  reason: string;
  confirmedAt: string;
};

export type PointDetail = {
  point: Point;
  aliases: PointAlias[];
  authorities: PointAuthorityRecord[];
};

export type BoundPoint = {
  point: Point;
  kind: CardKind;
  weight: {
    participation: number;
    recognition: number;
    composite: number;
    state: "UNINITIALIZED" | "READY" | "PENDING";
  };
  boundAt: string;
};

export type AuthorityInput = {
  authority: PointAuthority;
  org?: string;
  sourceName?: string;
  sourceUrl?: string;
  externalId?: string;
  validFrom?: string;
  validTo?: string;
  reason?: string;
};

export type AdminPointInput = {
  name: string;
  description: string;
  aliases: string[];
  authority: AuthorityInput;
};

export type MergeSuggestion = {
  id: string;
  source: Point;
  target: Point;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
};
