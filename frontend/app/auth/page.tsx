import type { Metadata } from 'next';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { AuthForm } from '@/components/auth/AuthForm';

export const metadata: Metadata = {
  title: 'HERShield — Sign In',
};

export default function AuthPage() {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-light-surface px-gutter-md py-gutter-xl sm:px-gutter-lg">
      {/* Top Brand Header */}
      <header className="w-full max-w-md mx-auto flex flex-col items-center text-center gap-gutter-sm pt-gutter-md">
        <BrandLogo size="md" />
        <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
          Your safety. Your voice. Your shield.
        </p>
      </header>

      {/* Centered Authentication Card */}
      <main className="w-full max-w-md mx-auto my-gutter-xl">
        <AuthForm />
      </main>

      {/* Subtle Footer */}
      <footer className="w-full max-w-md mx-auto text-center pb-gutter-md">
        <p className="font-body text-label-sm text-light-on-surface-variant">
          HERShield PWA Foundation · Mock Authentication Preview
        </p>
      </footer>
    </div>
  );
}
