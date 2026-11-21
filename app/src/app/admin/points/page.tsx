import { AccountShell } from "@/components/account/account-shell";
import { AdminPointPanel } from "@/components/point/admin-point-panel";

export default function AdminPointsPage() {
  return <AccountShell><p className="section-kicker">平台管理</p><h1 className="page-title">寰点管理</h1><p className="page-lead">录入规范寰点、维护别名与权威依据，并确认社区提交的同义归一建议。</p><AdminPointPanel /></AccountShell>;
}
