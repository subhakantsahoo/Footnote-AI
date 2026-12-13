import { SignIn } from "@clerk/nextjs";
import { AuthShell } from "@/components/AuthShell";

export default function LoginPage() {
  return (
    <AuthShell
      title="Log in"
      subtitle="Ask questions about your documents and see where every answer came from."
      footer={null}
    >
      <SignIn routing="hash" signUpUrl="/signup" fallbackRedirectUrl="/dashboard" />
    </AuthShell>
  );
}
