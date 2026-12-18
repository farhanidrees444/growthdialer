import { motion } from 'framer-motion';
import { MessageSquare, ShieldCheck, TrendingUp } from 'lucide-react';

interface BattleCard {
  title: string;
  response: string;
  variant: 'danger' | 'info' | 'strategy';
}

const battlecards: BattleCard[] = [
  {
    title: 'We already have a solution',
    response: 'Ask what they like about the current tool, then highlight GrowthDialer’s autonomous follow-up and speed.',
    variant: 'strategy',
  },
  {
    title: 'Send me an email',
    response: 'Confirm the email, then qualify urgency by asking when they need a decision.',
    variant: 'info',
  },
  {
    title: 'No budget',
    response: 'Position GrowthDialer as a revenue engine, not a cost, with fast ROI and reduced manual hours.',
    variant: 'danger',
  },
];

export default function BattleCards() {
  return (
    <div className="space-y-4">
      {battlecards.map((card) => (
        <motion.div key={card.title} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="rounded-3xl border border-gd-line-strong bg-gd-canvas p-5 shadow-gd-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-white">{card.title}</p>
              <p className="mt-1 text-xs uppercase tracking-[0.32em] text-gd-fg-subtle">Suggested response</p>
            </div>
            <div className="rounded-full bg-gd-panel px-2 py-1 text-xs text-gd-fg-muted">
              {card.variant}
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-gd-fg-muted">{card.response}</p>
        </motion.div>
      ))}
    </div>
  );
}
