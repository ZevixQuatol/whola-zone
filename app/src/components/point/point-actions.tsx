"use client";

import { FormEvent, useState } from "react";
import { pointApi } from "@/lib/api/point";
import { ApiError } from "@/lib/api/client";
import type { CardKind, Point } from "@/types/point";
import { kindLabels, pointSymbol } from "./point-meta";

export function PointActions({ point }: { point: Point }) {
  const [kind, setKind] = useState<CardKind>("INTEREST");
  const [targets, setTargets] = useState<Point[]>([]);
  const [targetId, setTargetId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function bind() {
    setError("");
    try { await pointApi.bind(point.id, kind); setMessage("已加入我的寰点名片，初始权重为 0。"); }
    catch (cause) { setError(cause instanceof ApiError ? cause.message : "绑定失败"); }
  }

  async function findTarget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get("query"));
    try { setTargets((await pointApi.search(query, 10)).items.filter((item) => item.id !== point.id)); }
    catch (cause) { setError(cause instanceof ApiError ? cause.message : "搜索失败"); }
  }

  async function suggest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const element = event.currentTarget;
    const reason = String(new FormData(element).get("reason"));
    try { await pointApi.suggestMerge(point.id, targetId, reason); setMessage("同义合并建议已提交，由寰官方确认。"); element.reset(); }
    catch (cause) { setError(cause instanceof ApiError ? cause.message : "提交失败"); }
  }

  return (
    <aside className="context-panel point-actions">
      <h2>加入我的名片</h2>
      <div className="field"><label htmlFor="detail-kind">名片分类</label><select id="detail-kind" value={kind} onChange={(event) => setKind(event.target.value as CardKind)}>{Object.entries(kindLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></div>
      <button className="button" onClick={bind}>绑定寰点</button>
      <hr />
      <h2>发现同义寰点？</h2>
      <form className="search-bar mini" onSubmit={findTarget}><input name="query" aria-label="搜索合并目标" placeholder="搜索另一个寰点" required /><button className="button secondary">查找</button></form>
      {targets.length ? <form onSubmit={suggest}><div className="field"><label htmlFor="merge-target">合并目标</label><select id="merge-target" value={targetId} onChange={(event) => setTargetId(event.target.value)} required><option value="">请选择</option>{targets.map((item) => <option value={item.id} key={item.id}>{pointSymbol(item.origin, item.authority)} {item.name}</option>)}</select></div><div className="field"><label htmlFor="merge-reason">建议原因</label><textarea id="merge-reason" name="reason" minLength={5} maxLength={500} required /></div><button className="button secondary">提交建议</button></form> : null}
      {message ? <p className="form-success" role="status">{message}</p> : null}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </aside>
  );
}
