import Link from 'next/link';
import { matchPublicRecipe } from '@/lib/public-recipe-match';

/** Limit messages always offer the free library; `onlyMatch` shows a link only for an exact page. */
export function FreeHomemadeLink({ texts, onlyMatch = false }: { texts: Array<string | null | undefined>; onlyMatch?: boolean }) {
  const match = matchPublicRecipe(...texts);
  if (!match && onlyMatch) return null;
  const linkClass = 'font-semibold text-emerald-800 underline hover:text-emerald-950';
  return (
    <p className="text-sm text-emerald-900">
      {match ? <>We also have a free, hand-checked version: <Link href={match.href} className={linkClass}>homemade {match.name}</Link>.</> : null}
      {match && !onlyMatch ? ' ' : null}
      {!onlyMatch ? <Link href="/homemade" className={linkClass}>Browse free homemade versions</Link> : null}
    </p>
  );
}
