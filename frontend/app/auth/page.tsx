import type { Metadata } from 'next';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { SafetyHeroIllustration } from '@/components/ui/EditorialIllustration';
import { AuthForm } from '@/components/auth/AuthForm';

export const metadata: Metadata = {
  title: 'HERShield — Sign In',
};

export default function AuthPage() {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-paper-grid px-gutter-md py-gutter-xl sm:px-gutter-lg">
      {/* Top Brand Header */}
      <header className="w-full max-w-md mx-auto flex flex-col items-center text-center gap-3 pt-gutter-sm">
        <BrandLogo size="md" />
        <p className="font-serif font-bold text-xl text-[#1E1E1E] text-pretty">
          Your safety.{' '}
          <span className="inline-block bg-pastel-mint px-2 py-0.5 rounded-md border-2 border-[#1E1E1E] shadow-editorial-sm">
            Your voice.
          </span>{' '}
          Your shield.
        </p>
        <SafetyHeroIllustration className="w-40 h-28 mt-1" />
      </header>

      {/* Centered Authentication Card */}
      <main className="w-full max-w-md mx-auto my-gutter-lg">
        <AuthForm />
      </main>

      {/* Subtle Footer */}
      <footer className="w-full max-w-md mx-auto text-center pb-gutter-md">
        <p className="font-body text-label-sm text-light-on-surface-variant">
          HERShield · Calm, private safety protection
        </p>
      </footer>
    </div>
  );
}
