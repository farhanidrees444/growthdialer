'use client';

import { LogIn, ShieldAlert } from 'lucide-react';
import { PremiumEmptyState } from '@/components/ui/premium-empty-state';

/**
 * Sign-in / role gate for the coaching page. Lives in a client file because
 * icon components cannot be passed from a server page to a client component.
 */
export function CoachingGate({ reason }: { reason: 'signed-out' | 'no-access' }) {
  if (reason === 'signed-out') {
    return (
      <PremiumEmptyState
        icon={LogIn}
        scene="generic"
        accent="violet"
        title="Sign in to view coaching"
        description="Coaching dashboards are available to signed-in workspace members with a manager role or above."
        primaryAction={{ label: 'Sign in', href: '/login' }}
        secondaryAction={{ label: 'Back to dashboard', href: '/dashboard' }}
      />
    );
  }
  return (
    <PremiumEmptyState
      icon={ShieldAlert}
      scene="generic"
      accent="violet"
      title="Managers and above"
      description="Coaching dashboards are available to workspace members with a manager role or above. Ask your workspace owner to upgrade your role."
      primaryAction={{ label: 'Back to dashboard', href: '/dashboard' }}
      secondaryAction={{ label: 'View leaderboard', href: '/leaderboard' }}
    />
  );
}
