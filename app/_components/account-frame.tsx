import { Amatic_SC } from 'next/font/google';
import type { ReactNode } from 'react';
import styles from './account-frame.module.css';

const amatic = Amatic_SC({ subsets: ['latin'], weight: '700', variable: '--font-amatic' });

/** The opening screen's look for the log in, sign up and password pages. */
export function AccountFrame({ title, note, children, foot, small }: { title: string; note: string; children: ReactNode; foot?: ReactNode; small?: string }) {
  return (
    <section className={`${styles.stage} ${amatic.variable}`}>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.note}>{note}</p>
      <div className={styles.dogs} role="img" aria-label="Two chef dogs, one carrying a plate of food" />
      <div className={styles.body}>
        {children}
        {foot && <div className={styles.foot}>{foot}</div>}
        {small && <p className={styles.small}>{small}</p>}
      </div>
      <div className={styles.floor} />
    </section>
  );
}
