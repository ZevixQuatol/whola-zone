import { ContentDetail } from "@/components/content/content-detail";
import { CommunityShell } from "@/components/site/community-shell";

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <CommunityShell wide><ContentDetail slug={slug} /></CommunityShell>;
}
