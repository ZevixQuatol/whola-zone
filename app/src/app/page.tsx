import { CommunityFeed, HomeRail, HomeSearch, HomeToolbar, PublishAction } from "@/components/site/community-feed";
import { CommunityShell } from "@/components/site/community-shell";

export default async function Home({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const query = (await searchParams).q ?? "";
  return (
    <CommunityShell authAction={<PublishAction />} feedScroll sidebarContent={<HomeRail />} toolbar={<HomeToolbar />} toolbarTail={<HomeSearch query={query} />}>
      <CommunityFeed key={query} query={query} />
    </CommunityShell>
  );
}
