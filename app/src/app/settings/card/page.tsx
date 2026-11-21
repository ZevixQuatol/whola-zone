import { AccountShell } from "@/components/account/account-shell";
import { CardPointManager } from "@/components/point/card-point-manager";

export default function CardPage() {
  return <AccountShell><p className="section-kicker">新时代名片</p><h1 className="page-title">我的寰点名片</h1><p className="page-lead">用寰点表达爱好、特长、职业和专业；持续参与后才会形成可解释权重。</p><CardPointManager /></AccountShell>;
}
