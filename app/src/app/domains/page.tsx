import { DomainDirectory } from "@/components/site/domain-directory";
import { CommunityShell } from "@/components/site/community-shell";

export default function DomainsPage() {
  return (
    <CommunityShell wide>
      <DomainDirectory />
    </CommunityShell>
  );
}
