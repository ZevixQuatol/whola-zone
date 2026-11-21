import type { CardKind, Point, PointAuthority, PointOrigin } from "@/types/point";

export const originLabels: Record<PointOrigin, string> = {
  USER_DEFINED: "用户创建",
  CONTENT_DERIVED: "内容提取",
  SYSTEM_PRESET: "系统预设",
  SYSTEM_IMPORTED: "系统录入",
};

export const authorityLabels: Record<PointAuthority, string> = {
  COMMUNITY: "社区属性",
  PLATFORM: "寰官方整理",
  PUBLIC_STANDARD: "公共标准",
  EXTERNAL_AUTHORITY: "外部权威",
};

export const kindLabels: Record<CardKind, string> = {
  INTEREST: "爱好兴趣",
  SKILL: "特长技能",
  PROFESSION: "职业身份",
  FIELD: "专业领域",
  OTHER: "其他属性",
};

export function pointSymbol(origin: PointOrigin, authority: PointAuthority) {
  if (origin === "SYSTEM_PRESET") return "★";
  if (authority !== "COMMUNITY" || origin === "SYSTEM_IMPORTED") return "■";
  if (origin === "USER_DEFINED") return "●";
  return "▲";
}

export function pointTagTone(origin: PointOrigin, authority: PointAuthority) {
  if (origin === "SYSTEM_PRESET") return "preset";
  if (authority !== "COMMUNITY" || origin === "SYSTEM_IMPORTED") return "official";
  if (origin === "USER_DEFINED") return "user";
  return "community";
}

export function PointName({ point }: { point: Pick<Point, "name" | "origin" | "authority"> }) {
  return (
    <span className="point-name">
      <span className="point-symbol" aria-hidden>{pointSymbol(point.origin, point.authority)}</span>
      <span>{point.name}</span>
    </span>
  );
}

export function PointBadges({ origin, authority }: { origin: PointOrigin; authority: PointAuthority }) {
  return (
    <span className="point-badges">
      <span className="badge">{originLabels[origin]}</span>
      <span className={`badge authority ${authority.toLowerCase()}`}>{authorityLabels[authority]}</span>
    </span>
  );
}
