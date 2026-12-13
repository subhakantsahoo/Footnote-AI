import { SignUp } from "@clerk/nextjs";
import { AuthShell } from "@/components/AuthShell";

export default function SignupPage() {
  return (
    <AuthShell
      title="Create your account"
      subtitle="Upload your documents and ask questions in plain language. Only you can see your files."
      footer={null}
    >
      <SignUp routing="hash" signInUrl="/login" fallbackRedirectUrl="/dashboard" />
    </AuthShell>
  );
}
