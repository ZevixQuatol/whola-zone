"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import {
  ArrowLeft,
  BookmarkSimple,
  ChatCircle,
  Star,
} from "@phosphor-icons/react";
import { pointSymbol, pointTagTone } from "@/components/point/point-meta";
import { ApiError } from "@/lib/api/client";
import { contentApi } from "@/lib/api/content";
import type { Content } from "@/types/content";
import { DevelopmentAction } from "@/components/site/development-action";
import { OwnerDeleteAction } from "./owner-delete-action";
import { ReplyComposer } from "./reply-composer";

function date(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    dateStyle: "medium", timeStyle: "short",
  }).format(new Date(value));
}

export function ContentDetail({ slug }: { slug: string }) {
  const [content, setContent] = useState<Content>();
  const [replies, setReplies] = useState<Content[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([contentApi.detail(slug), contentApi.replies(slug)])
      .then(([item, discussion]) => {
        if (!active) return;
        setContent(item);
        setReplies(discussion.items);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof ApiError ? cause.message : "暂时无法读取内容");
      });
    return () => { active = false; };
  }, [slug]);

  if (error) return <p className="form-error" role="alert">{error}</p>;
  if (!content) return <div className="point-skeleton" aria-label="正在读取内容"><span /><span /><span /><span /></div>;

  return (
    <article className="post-detail">
      <header className="post-detail-head">
        <Link className="post-back" href="/"><ArrowLeft aria-hidden size={17} />返回寰</Link>
        <div className="post-detail-title">
          <div>
            {content.domain
              ? <Link className="domain-tag" href={`/domains#${content.domain.slug}`}>{content.domain.name}</Link>
              : <span className="domain-tag">寰</span>}
            <h1>{content.title}</h1>
            <p>{content.summary}</p>
          </div>
        </div>
        <div className="post-detail-meta">
          <Link className="post-detail-author" href={`/users/${content.author.handle}`}>
            <span className="avatar avatar-small avatar-violet" aria-hidden>{content.author.name.slice(0, 1)}</span>
            <span><strong>{content.author.name}</strong><small>@{content.author.handle}</small></span>
          </Link>
          <time dateTime={content.createdAt}>{date(content.createdAt)} · 审核通过</time>
          <div className="post-points" aria-label="相关寰点">
            {content.points.map((point) => (
              <Link className={`point-tag point-tag-${pointTagTone(point.origin, point.authority)}`} href={`/points/${point.slug}`} key={point.id}>
                {pointSymbol(point.origin, point.authority)} {point.name}
              </Link>
            ))}
          </div>
          <div className="post-actions">
            <a href="#discussion"><ChatCircle aria-hidden size={17} />回复 {replies.length}</a>
            <DevelopmentAction feature="评分"><Star aria-hidden size={17} />评分 0</DevelopmentAction>
            <DevelopmentAction feature="收藏"><BookmarkSimple aria-hidden size={17} />收藏</DevelopmentAction>
            <OwnerDeleteAction author={content.author.handle} slug={content.slug} />
          </div>
        </div>
      </header>

      <section className="post-body markdown-body" aria-label="帖子正文">
        <ReactMarkdown>{content.bodyMd}</ReactMarkdown>
      </section>

      <section className="post-discussion" id="discussion" aria-labelledby="discussion-title">
        <header>
          <div><h2 id="discussion-title">讨论</h2><p>{replies.length} 条回复</p></div>
        </header>
        <ReplyComposer
          slug={content.slug}
          onCreated={(reply) => {
            setReplies((current) => [...current, reply]);
            setContent((current) => current ? { ...current, replyCount: current.replyCount + 1 } : current);
          }}
        />
        <div className="reply-list">
          {replies.map((reply) => (
            <article className="reply" key={reply.id}>
              <Link className="reply-author" href={`/users/${reply.author.handle}`}>
                <span className="avatar avatar-small avatar-orange" aria-hidden>{reply.author.name.slice(0, 1)}</span>
                <span><strong>{reply.author.name}</strong><small>@{reply.author.handle}</small></span>
              </Link>
              <div className="reply-content">
                <div className="markdown-body"><ReactMarkdown>{reply.bodyMd}</ReactMarkdown></div>
                <footer>
                  <time dateTime={reply.createdAt}>{date(reply.createdAt)}</time>
                  <DevelopmentAction feature="回复评论"><ChatCircle aria-hidden size={16} />回复</DevelopmentAction>
                  <DevelopmentAction feature="评论评分"><Star aria-hidden size={16} />评分 0</DevelopmentAction>
                </footer>
              </div>
            </article>
          ))}
        </div>
      </section>
    </article>
  );
}
