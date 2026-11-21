import { AuthLayout } from "@/components/account/auth-layout";
import { LoginForm } from "@/components/account/login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  const params = await searchParams;
  return <AuthLayout mode="login" open={params.open === "1"}><LoginForm /></AuthLayout>;
}
