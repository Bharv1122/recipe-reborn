import { Amatic_SC } from 'next/font/google';
import Link from 'next/link';
import styles from './menu-hero.module.css';

const amatic = Amatic_SC({ subsets: ['latin'], weight: '700', variable: '--font-amatic' });
export type MenuChoice = 'scan' | 'pantry' | 'dish' | 'import';

/** The first thing people see after logging in. Matches the phone app's menu. */
export function MenuHero({ onChoose }: { onChoose: (choice: MenuChoice) => void }) {
  return (
    <div className={amatic.variable}>
      <section className={styles.hero} aria-labelledby="menu-title">
        <h1 id="menu-title" className={styles.title}>What <em>junk</em> are we chasing?</h1>
        <div className={styles.dogs} role="img" aria-label="Two dogs in chef hats" />
        <button type="button" className={styles.scan} onClick={() => onChoose('scan')}>Scan a package</button>
      </section>
      <div className={styles.tiles}>
        <button type="button" className={styles.tile} onClick={() => onChoose('pantry')}><span aria-hidden="true">🥕</span>Use my ingredients</button>
        <button type="button" className={styles.tile} onClick={() => onChoose('dish')}><span aria-hidden="true">🍲</span>Choose a dish</button>
        <Link href="/meal-planner" className={styles.tile}><span aria-hidden="true">📅</span>Plan my meals</Link>
        <button type="button" className={styles.tile} onClick={() => onChoose('import')}><span aria-hidden="true">📥</span>Import a recipe</button>
        <button type="button" className={`${styles.tile} ${styles.wide}`} onClick={() => window.dispatchEvent(new Event('open-ask-chef'))}><span aria-hidden="true">👨‍🍳</span>Ask AI Chef</button>
      </div>
    </div>
  );
}
