import { PointDirectory } from "@/components/point/point-directory";
import { CommunityShell } from "@/components/site/community-shell";

export default async function PointsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  return (
    <CommunityShell wide>
      <header className="directory-header point-directory-header">
        <div>
          <p className="section-kicker">构成新时代名片的坐标</p>
          <h1>从一个寰点出发，找到同类与新的方向。</h1>
          <p>搜索规范名称和别名，了解它如何进入寰，以及当前具有什么依据。</p>
        </div>
      </header>
      <PointDirectory initialQuery={q} />
    </CommunityShell>
  );
}
