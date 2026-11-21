import { notFound } from "next/navigation";
import { PointActions } from "@/components/point/point-actions";
import { PointBadges, PointName, authorityLabels } from "@/components/point/point-meta";
import { CommunityShell } from "@/components/site/community-shell";
import type { PointDetail } from "@/types/point";

export const dynamic = "force-dynamic";

export default async function PointPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const apiUrl = process.env.API_URL ?? "http://localhost:10210";
  // Next.js 16 保留了动态路径参数中的百分号编码，直接透传可避免中文 slug 被二次编码。
  const response = await fetch(`${apiUrl}/api/v1/points/${slug}`, { cache: "no-store" });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("无法读取寰点");
  const detail = (await response.json()) as PointDetail;
  const currentAuthority = detail.authorities.find((item) => item.status === "CURRENT");

  return (
    <CommunityShell wide>
      <div className="point-detail-layout">
        <section>
          <PointBadges origin={detail.point.origin} authority={detail.point.authority} />
          <h1 className="point-title"><PointName point={detail.point} /></h1>
          <p className="page-lead">{detail.point.description || "这个寰点还没有补充描述。"}</p>
          <div className="metric-row"><div><strong>{detail.point.boundCount}</strong><span>绑定用户</span></div><div><strong>0</strong><span>初始全局热度</span></div></div>
          <section className="panel"><h2>身份与依据</h2><dl className="detail-list"><div><dt>产生方式</dt><dd>{detail.point.origin}</dd></div><div><dt>当前权威属性</dt><dd>{authorityLabels[detail.point.authority]}</dd></div><div><dt>当前依据</dt><dd>{currentAuthority ? `${currentAuthority.org || currentAuthority.sourceName || "寰官方"}${currentAuthority.sourceUrl ? " · 可追溯链接" : ""}` : "社区产生，没有额外权威背书"}</dd></div></dl><p className="notice">权威属性只说明寰点概念的依据，不证明某个绑定用户具备对应能力。</p></section>
          <section className="panel"><h2>别名</h2>{detail.aliases.length ? <div className="alias-list">{detail.aliases.map((alias) => <span className="alias-chip" key={alias.id}>{alias.name}</span>)}</div> : <p className="page-lead">暂无别名。</p>}</section>
          {detail.authorities.length ? <section className="panel"><h2>权威依据历史</h2>{detail.authorities.map((item) => <div className="row" key={item.id}><span><strong>{authorityLabels[item.authority]}</strong><small>{item.org || item.sourceName || "寰官方"} · {item.reason || "无补充原因"}</small></span><span>{item.status === "CURRENT" ? "当前" : "已撤销"}</span></div>)}</section> : null}
        </section>
        <PointActions point={detail.point} />
      </div>
    </CommunityShell>
  );
}
