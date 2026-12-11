'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function Tabs({ base, tabs }: { base: string; tabs: [string, string][] }) {
  const path = usePathname();
  return (
    <nav className="tabs">
      {tabs.map(([slug, label]) => {
        const href = `${base}/${slug}`;
        return (
          <Link key={slug} href={href} aria-current={path.startsWith(href) ? 'page' : undefined}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
