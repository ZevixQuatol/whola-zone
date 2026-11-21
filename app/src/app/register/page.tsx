import { AuthLayout } from "@/components/account/auth-layout";
import { RegisterForm } from "@/components/account/register-form";

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ closed?: string; invite?: string; open?: string }> }) {
  const params = await searchParams;
  const invite = params.invite?.trim();
  const inviteQuery = invite ? `invite=${encodeURIComponent(invite)}&` : "";
  return (
    <AuthLayout
      closeHref={invite ? `/register?invite=${encodeURIComponent(invite)}&closed=1` : "/register"}
      mode="register"
      open={params.closed !== "1" && (params.open === "1" || Boolean(invite))}
      registerHref={`/register?${inviteQuery}open=1`}
    >
      <RegisterForm initialInvite={invite} />
    </AuthLayout>
  );
}
