import type { Me } from "@/types/account";
import { CommunityUserNav } from "@/components/site/community-nav";

export function AccountNav({ role }: { role: Me["role"] }) {
  return <div className="account-subnav"><CommunityUserNav role={role} /></div>;
}
