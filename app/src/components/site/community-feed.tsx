"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  BookmarkSimple,
  ChatCircle,
  MagnifyingGlass,
  PencilSimpleLine,
  Star,
} from "@phosphor-icons/react";
import { pointSymbol, pointTagTone } from "@/components/point/point-meta";
import { ApiError } from "@/lib/api/client";
import { contentApi } from "@/lib/api/content";
import type { Content } from "@/types/content";
import { DevelopmentAction } from "./development-action";

const initialCount = 4;
const batchSize = 3;

function publishedAt(value: string) {
  return new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })
    .format(new Date(value));
}

export function CommunityFeed({ query = "" }: { query?: string }) {
  const [items, setItems] = useState<Content[]>([]);
  const [count, setCount] = useState(initialCount);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const feedRef = useRef<HTMLElement>(null);
  const loaderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    contentApi.list({ q: query, limit: 100 })
      .then((result) => {
        if (active) setItems(result.items);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof ApiError ? cause.message : "暂时无法读取内容");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [query]);

  useEffect(() => {
    if (count >= items.length || !("IntersectionObserver" in window)) return;
    const loader = loaderRef.current;
    if (!loader) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setCount((current) => Math.min(current + batchSize, items.length));
      },
      { root: feedRef.current, rootMargin: "0px 0px 160px" },
    );
    observer.observe(loader);
    return () => observer.disconnect();
  }, [count, items.length]);

  return (
    <section className="feed-list" aria-label="社区内容" ref={feedRef}>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {loading ? <div className="point-skeleton" aria-label="正在读取内容"><span /><span /><span /><span /></div> : null}
      {!loading && !items.length ? (
        <div className="empty-state">
          <h2>{query ? "没有找到匹配内容" : "寰中还没有内容"}</h2>
          <p>{query ? "换一个关键词继续搜索。" : "登录后发布第一篇 Markdown 内容。"}</p>
        </div>
      ) : null}
      {items.slice(0, count).map((post, index) => (
        <article className="post" key={post.id}>
          <header className="post-head">
            <div className="post-copy">
              <h2><Link href={`/posts/${post.slug}`}>{post.title}</Link></h2>
              <p>{post.summary}</p>
            </div>
            {post.domain
              ? <Link className="domain-tag" href={`/domains#${post.domain.slug}`}>{post.domain.name}</Link>
              : <span className="domain-tag">寰</span>}
          </header>
          <footer className="post-meta">
            <div className="post-publisher">
              <Link href={`/users/${post.author.handle}`}>
                <span className={`avatar avatar-small avatar-${["blue", "violet", "orange"][index % 3]}`} aria-hidden>{post.author.name.slice(0, 1)}</span>
                <span>{post.author.name} <small>@{post.author.handle}</small></span>
              </Link>
            </div>
            <div className="post-points" aria-label="相关寰点">
              {post.points.map((point) => (
                <Link className={`point-tag point-tag-${pointTagTone(point.origin, point.authority)}`} href={`/points/${point.slug}`} key={point.id}>
                  {pointSymbol(point.origin, point.authority)} {point.name}
                </Link>
              ))}
            </div>
            <div className="post-actions">
              <time dateTime={post.createdAt}>{publishedAt(post.createdAt)}</time>
              <Link href={`/posts/${post.slug}#discussion`}><ChatCircle aria-hidden size={17} />回复 {post.replyCount}</Link>
              <DevelopmentAction feature="评分"><Star aria-hidden size={17} />评分 0</DevelopmentAction>
              <DevelopmentAction feature="收藏"><BookmarkSimple aria-hidden size={17} />收藏</DevelopmentAction>
            </div>
          </footer>
        </article>
      ))}
      {!loading && items.length ? (
        <div className="feed-loader" ref={loaderRef} role="status">
          {count < items.length ? `已加载 ${count} / ${items.length}，继续滚动加载更多` : `已加载全部 ${items.length} 条内容`}
        </div>
      ) : null}
    </section>
  );
}

export function PublishAction() {
  return <Link className="toolbar-action" href="/contents/new" aria-label="发布内容"><PencilSimpleLine aria-hidden size={19} /></Link>;
}

export function HomeToolbar() {
  return (
    <div className="feed-tabs" aria-label="内容排序">
      <span aria-current="page">推荐</span>
      <DevelopmentAction feature="关注内容">关注</DevelopmentAction>
    </div>
  );
}

export function HomeSearch({ query = "" }: { query?: string }) {
  return (
    <form className="feed-search" action="/">
      <label htmlFor="feed-search"><MagnifyingGlass aria-hidden size={18} /></label>
      <input id="feed-search" aria-label="搜索内容" name="q" defaultValue={query} placeholder="搜索内容" />
    </form>
  );
}

export function HomeRail() {
  return (
    <>
      <section className="rail-section" aria-label="关注寰点">
        <div className="trend-tags">
          {[["★", "Go", "preset"], ["■", "数学", "official"], ["●", "推荐系统", "user"], ["▲", "内容创作", "community"]].map(([symbol, name, type]) => (
            <Link className={`point-tag point-tag-${type}`} href={`/points/${encodeURIComponent(name.toLowerCase())}`} key={name}>
              {symbol} {name}
            </Link>
          ))}
        </div>
      </section>
      <section className="rail-section rail-domains" aria-label="活跃的域">
        <div className="domain-nav-tags">
          <Link href="/domains#backend">后端工程</Link>
          <Link href="/domains#creator">创作者交流</Link>
        </div>
      </section>
    </>
  );
}
