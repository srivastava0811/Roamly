'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { PreferencesQuestionnaire } from '@/components/onboarding/preferences-questionnaire';

function OnboardingContent() {
  const searchParams = useSearchParams();
  const isEditMode = searchParams.get('edit') === '1';

  return <PreferencesQuestionnaire mode={isEditMode ? 'settings' : 'onboarding'} />;
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div className="container mx-auto px-4 sm:px-6 py-12 text-sm text-neutral-500">
          Loading onboarding questionnaire...
        </div>
      }
    >
      <OnboardingContent />
    </Suspense>
  );
}
