"use client";

import { FormEvent, useEffect, useState } from "react";
import { pointApi } from "@/lib/api/point";
import { ApiError } from "@/lib/api/client";
import type { AdminPointInput, MergeSuggestion, Point, PointAuthority, PointDetail } from "@/types/point";
import { PointBadges, PointName, authorityLabels } from "./point-meta";

const authorities = Object.entries(authorityLabels) as [PointAuthority, string][];

export function AdminPointPanel() {
  const [items, setItems] = useState<Point[]>([]);
  const [merges, setMerges] = useState<MergeSuggestion[]>([]);
  const [selected, setSelected] = useState<PointDetail>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    const [points, suggestions] = await Promise.all([pointApi.adminSearch(), pointApi.mergeSuggestions()]);
    setItems(points.items);
    setMerges(suggestions.items);
  }

  useEffect(() => {
    let active = true;
    Promise.all([pointApi.adminSearch(), pointApi.mergeSuggestions()])
      .then(([points, suggestions]) => {
        if (!active) return;
        setItems(points.items);
        setMerges(suggestions.items);
      })
      .catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : "寰点管理请求失败"); });
    return () => { active = false; };
  }, []);

  function showError(cause: unknown) {
    setError(cause instanceof ApiError ? cause.message : "寰点管理请求失败");
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    const form = event.currentTarget;
    try {
      const result = await pointApi.adminCreate(formInput(new FormData(form)));
      form.reset();
      setItems((current) => [result.point, ...current]);
      setMessage(`已录入“${result.point.name}”。`);
    } catch (cause) { showError(cause); }
  }

  async function importBatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    const raw = String(new FormData(event.currentTarget).get("payload"));
    try {
      const parsed = JSON.parse(raw) as AdminPointInput[];
      const result = await pointApi.adminImport(parsed);
      setItems((current) => [...result.items, ...current]);
      setMessage(`已批量导入 ${result.items.length} 个寰点。`);
    } catch (cause) {
      if (cause instanceof SyntaxError) setError("批量数据不是有效的 JSON 数组。");
      else showError(cause);
    }
  }

  async function select(point: Point) {
    setError("");
    try { setSelected(await pointApi.detail(point.slug)); }
    catch (cause) { showError(cause); }
  }

  async function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    try {
      const result = await pointApi.update(selected.point.id, { name: String(form.get("name")), description: String(form.get("description")) });
      setSelected({ ...selected, point: result.point });
      await load(); setMessage("规范名称和描述已更新。");
    } catch (cause) { showError(cause); }
  }

  async function addAlias(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const form = event.currentTarget;
    try {
      const result = await pointApi.addAlias(selected.point.id, String(new FormData(form).get("alias")));
      setSelected({ ...selected, aliases: [...selected.aliases, result.alias] });
      form.reset();
    } catch (cause) { showError(cause); }
  }

  async function deleteAlias(aliasId: string) {
    if (!selected) return;
    try {
      await pointApi.deleteAlias(selected.point.id, aliasId);
      setSelected({ ...selected, aliases: selected.aliases.filter((item) => item.id !== aliasId) });
    } catch (cause) { showError(cause); }
  }

  async function setAuthority(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    try {
      await pointApi.setAuthority(selected.point.id, authorityInput(new FormData(event.currentTarget)));
      setSelected(await pointApi.detail(selected.point.slug));
      await load(); setMessage("权威属性与依据历史已更新。");
    } catch (cause) { showError(cause); }
  }

  async function resolve(item: MergeSuggestion, approve: boolean) {
    try {
      await pointApi.resolveMerge(item.id, approve);
      await load(); setSelected(undefined);
      setMessage(approve ? "同义寰点已归一，用户绑定和别名已迁移。" : "合并建议已驳回。");
    } catch (cause) { showError(cause); }
  }

  return (
    <>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {message ? <p className="form-success" role="status">{message}</p> : null}
      <div className="admin-point-grid">
        <form className="panel" onSubmit={create}>
          <h2>单条录入</h2>
          <PointInputFields prefix="create" />
          <button className="button">录入寰点</button>
        </form>
        <form className="panel" onSubmit={importBatch}>
          <h2>批量导入</h2>
          <p className="page-lead">提交 JSON 数组，字段与单条录入一致；整批数据在同一事务中写入。</p>
          <div className="field"><label htmlFor="import-payload">JSON 数据</label><textarea id="import-payload" name="payload" rows={14} defaultValue={'[{\n  "name": "数学",\n  "description": "公共知识体系",\n  "aliases": [],\n  "authority": { "authority": "PUBLIC_STANDARD", "sourceName": "公共标准" }\n}]'} required /></div>
          <button className="button secondary">批量导入</button>
        </form>
      </div>

      <section className="panel">
        <div className="section-head"><div><h2>寰点目录</h2><p>产生方式创建后不可改写；权威属性通过独立依据历史调整。</p></div><span className="metric">{items.length} 个</span></div>
        <div className="admin-point-list">
          {items.map((item) => <button className="admin-point-row" key={item.id} onClick={() => select(item)}><span><strong><PointName point={item} /></strong><small>{item.description}</small></span><PointBadges origin={item.origin} authority={item.authority} /></button>)}
        </div>
      </section>

      {selected ? <section className="panel manage-point">
        <h2>管理：<PointName point={selected.point} /></h2>
        <div className="admin-point-grid">
          <form onSubmit={update}>
            <h3>规范信息</h3>
            <div className="field"><label htmlFor="manage-name">规范名称</label><input id="manage-name" name="name" defaultValue={selected.point.name} maxLength={80} required /></div>
            <div className="field"><label htmlFor="manage-description">描述</label><textarea id="manage-description" name="description" defaultValue={selected.point.description} rows={5} maxLength={1000} /></div>
            <button className="button secondary">保存</button>
          </form>
          <div>
            <h3>别名</h3>
            <div className="alias-list">{selected.aliases.map((alias) => <span className="alias-chip" key={alias.id}>{alias.name}<button aria-label={`删除别名 ${alias.name}`} onClick={() => deleteAlias(alias.id)}>×</button></span>)}</div>
            <form className="search-bar mini" onSubmit={addAlias}><input name="alias" aria-label="新增别名" maxLength={80} required /><button className="button secondary">添加</button></form>
          </div>
        </div>
        <form className="authority-form" onSubmit={setAuthority}>
          <h3>权威属性</h3>
          <AuthorityFields prefix="manage" current={selected.point.authority} />
          <button className="button secondary">更新权威依据</button>
        </form>
        {selected.authorities.length ? <div className="authority-history"><h3>依据历史</h3>{selected.authorities.map((item) => <div className="row" key={item.id}><span><strong>{authorityLabels[item.authority]}</strong><small>{item.org || item.sourceName || "寰官方"} · {item.reason || "无补充原因"}</small></span><span>{item.status === "CURRENT" ? "当前" : "已撤销"}</span></div>)}</div> : null}
      </section> : null}

      <section className="panel">
        <h2>同义合并建议</h2>
        {!merges.length ? <p className="page-lead">暂时没有合并建议。</p> : null}
        {merges.map((item) => <div className="merge-row" key={item.id}><div><strong><PointName point={item.source} /> → <PointName point={item.target} /></strong><p>{item.reason}</p></div><span className="badge">{item.status}</span>{item.status === "PENDING" ? <div><button className="button" onClick={() => resolve(item, true)}>确认归一</button><button className="button secondary" onClick={() => resolve(item, false)}>驳回</button></div> : null}</div>)}
      </section>
    </>
  );
}

function PointInputFields({ prefix }: { prefix: string }) {
  return <><div className="field"><label htmlFor={`${prefix}-name`}>规范名称</label><input id={`${prefix}-name`} name="name" maxLength={80} required /></div><div className="field"><label htmlFor={`${prefix}-description`}>描述</label><textarea id={`${prefix}-description`} name="description" rows={4} maxLength={1000} /></div><div className="field"><label htmlFor={`${prefix}-aliases`}>别名</label><input id={`${prefix}-aliases`} name="aliases" placeholder="多个别名用逗号分隔" /></div><AuthorityFields prefix={prefix} current="PLATFORM" /></>;
}

function AuthorityFields({ prefix, current }: { prefix: string; current: PointAuthority }) {
  return <div className="authority-grid"><div className="field"><label htmlFor={`${prefix}-authority`}>权威属性</label><select id={`${prefix}-authority`} name="authority" defaultValue={current}>{authorities.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></div><div className="field"><label htmlFor={`${prefix}-org`}>来源机构</label><input id={`${prefix}-org`} name="org" maxLength={160} /></div><div className="field"><label htmlFor={`${prefix}-source`}>来源名称</label><input id={`${prefix}-source`} name="sourceName" maxLength={200} /></div><div className="field"><label htmlFor={`${prefix}-url`}>来源链接</label><input id={`${prefix}-url`} name="sourceUrl" type="url" /></div><div className="field"><label htmlFor={`${prefix}-external`}>外部标识</label><input id={`${prefix}-external`} name="externalId" /></div><div className="field"><label htmlFor={`${prefix}-reason`}>变更原因</label><input id={`${prefix}-reason`} name="reason" maxLength={500} /></div></div>;
}

function formInput(form: FormData): AdminPointInput {
  return {
    name: String(form.get("name")), description: String(form.get("description")),
    aliases: String(form.get("aliases")).split(/[,，]/).map((value) => value.trim()).filter(Boolean),
    authority: authorityInput(form),
  };
}

function authorityInput(form: FormData) {
  return {
    authority: String(form.get("authority")) as PointAuthority,
    org: String(form.get("org")), sourceName: String(form.get("sourceName")),
    sourceUrl: String(form.get("sourceUrl")), externalId: String(form.get("externalId")),
    reason: String(form.get("reason")),
  };
}
