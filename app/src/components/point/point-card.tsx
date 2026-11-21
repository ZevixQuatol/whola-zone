import Link from "next/link";
import type { Point } from "@/types/point";
import { PointBadges, PointName } from "./point-meta";

export function PointCard({ point, action }: { point: Point; action?: React.ReactNode }) {
  return (
    <article className="point-card">
      <div>
        <PointBadges origin={point.origin} authority={point.authority} />
        <h3><Link href={`/points/${point.slug}`}><PointName point={point} /></Link></h3>
        <p>{point.description || "这个寰点还没有补充描述。"}</p>
      </div>
      <footer>
        <span>{point.boundCount} 人绑定</span>
        {action}
      </footer>
    </article>
  );
}
