import Link from 'next/link';
import type { Side } from '@/core/types';

/** Chips to switch between the sides a host works on (only shown when there's more than one). */
export function SidePicker({ sides, current, href }: { sides: Side[]; current: string; href: (sideId: string) => string }) {
  if (sides.length < 2) return null;
  return (
    <div className="bar">
      {sides.map((s) => (
        <Link key={s.id} className="chip" href={href(s.id)} aria-current={s.id === current ? 'true' : undefined}>
          {s.name}
        </Link>
      ))}
    </div>
  );
}

export function pickSide(sides: Side[], wanted?: string): Side | undefined {
  return sides.find((s) => s.id === wanted) ?? sides[0];
}
