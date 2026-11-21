import { notFound } from "next/navigation";
import type { PublicUser } from "@/types/account";
import type { BoundPoint } from "@/types/point";
import { PointBadges, PointName, kindLabels } from "@/components/point/point-meta";
import { CommunityShell } from "@/components/site/community-shell";

export const dynamic = "force-dynamic";

export default async function PublicProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const apiUrl = process.env.API_URL ?? "http://localhost:10210";
  const [response, pointResponse] = await Promise.all([
    fetch(`${apiUrl}/api/v1/users/${encodeURIComponent(handle)}`, { cache: "no-store" }),
    fetch(`${apiUrl}/api/v1/users/${encodeURIComponent(handle)}/points`, { cache: "no-store" }),
  ]);
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("无法读取公开资料");
  const result = (await response.json()) as { user: PublicUser };
  const pointResult = pointResponse.ok ? (await pointResponse.json()) as { items: BoundPoint[] } : { items: [] };
  return (
    <CommunityShell wide>
      <div className="profile-layout">
        <section className="profile-hero">
          <div className="profile-mark">{result.user.displayName.slice(0, 1)}</div>
          <div>
            <h1 className="page-title">{result.user.displayName}</h1>
            <p className="page-lead">@{result.user.handle}{result.user.location ? ` · ${result.user.location}` : ""}</p>
            <p>{result.user.bio || "这个用户还没有填写个人简介。"}</p>
          </div>
        </section>
        <section className="profile-section">
          <div className="section-head"><div><h2>寰点名片</h2><p>这个用户公开绑定的兴趣、特长、职业与专业。</p></div></div>
          {pointResult.items.length ? (
            <div className="public-card-points">
              {pointResult.items.map((item) => (
                <article key={item.point.id}>
                  <PointBadges origin={item.point.origin} authority={item.point.authority} />
                  <h3><PointName point={item.point} /></h3>
                  <p>{kindLabels[item.kind]} · 综合权重 {item.weight.composite.toFixed(1)}</p>
                </article>
              ))}
            </div>
          ) : <div className="empty-state"><p>这个用户还没有公开绑定寰点。</p></div>}
        </section>
      </div>
    </CommunityShell>
  );
}
