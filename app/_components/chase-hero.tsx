'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { Amatic_SC } from 'next/font/google';
import styles from './chase-hero.module.css';

const amatic = Amatic_SC({ subsets: ['latin'], weight: '700', variable: '--font-amatic' });
const swaps = [['Yellow 5', 'Turmeric'], ['Cheese powder', 'Real cheddar'], ['Food starch', 'Butter & flour']];
const WAIT = 2, RUN = 3.2, END = WAIT + RUN + 0.8, FRAMES = 60;

// Two chef dogs run behind the words, knock the junk away and leave fresh food.
// It plays once. People who ask for less motion get the finished picture.
export function ChaseHero({ signedIn }: { signedIn: boolean }) {
  const stageRef = useRef<HTMLElement>(null);
  const againRef = useRef<() => void>(() => {});

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const part = <T extends HTMLElement>(name: string) => stage.querySelector<T>(`[data-part="${name}"]`)!;
    const dogs = part<HTMLCanvasElement>('dogs'), good = part('good'), bad = part('bad'), wash = part('wash'), swap = part('swap');
    const context = dogs.getContext('2d');
    const slots = [...part('slots').children].map((item) => ({ item: item as HTMLElement, junk: item.children[0] as HTMLElement, fresh: item.children[1] as HTMLElement, hit: null as number | null }));
    const sheet = new Image();
    let time = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? END : 0, last = 0, ready = false, frame = 0;

    const paint = () => {
      const q = Math.max(0, Math.min(1, (time - WAIT) / RUN)), w = stage.clientWidth, h = stage.clientHeight, d = dogs.clientWidth;
      const big = Math.max(1.5, 0.97 * h / dogs.clientHeight), k = Math.max(0, Math.min(1, (q - 0.5) / 0.5)), scale = 1 + (big - 1) * (1 - k * k * (3 - 2 * k));
      const from = -d * (0.5 + 0.5 * big), end = w - d, x = from + (1 - Math.pow(1 - q, 1.25)) * (end - from);
      const edge = x + d * (0.5 + 0.36 * scale) + q * q * q * (w - end - d * 0.86);
      dogs.style.transform = `translateX(${x}px) scale(${scale})`;
      const cut = q >= 1 ? w : Math.max(0, Math.min(w, edge)), base = stage.getBoundingClientRect().left;
      const left = swap.getBoundingClientRect().left - base, width = swap.clientWidth;
      wash.style.clipPath = `inset(0 ${w - cut}px 0 0)`;
      good.style.clipPath = `inset(-20px ${q >= 1 ? -20 : Math.max(0, width - (cut - left))}px -20px -20px)`;
      bad.style.clipPath = `inset(-20px -20px -20px ${Math.max(-20, cut - left)}px)`;
      slots.forEach((slot, index) => {
        const box = slot.item.getBoundingClientRect(), at = box.left - base + box.width * (w > h ? 0.35 : 0.12 + 0.16 * index);
        if (slot.hit === null && cut >= at) slot.hit = time >= END ? -9 : time;
        const gone = slot.hit === null ? 0 : time - slot.hit, n = Math.min(1, gone / 0.38);
        slot.junk.style.visibility = gone > 1.2 ? 'hidden' : 'visible';
        slot.junk.style.transform = gone ? `translate(${w * 1.25 * gone}px,${h * (0.9 * gone * gone - 0.42 * gone)}px) rotate(${gone * 260}deg)` : 'none';
        slot.fresh.style.transform = `scale(${n <= 0 ? 0 : 1 + 2.7 * Math.pow(n - 1, 3) + 1.7 * Math.pow(n - 1, 2)})`;
      });
      if (!ready || !context) return;
      const f = Math.floor(q * (FRAMES - 1)) % 36;
      context.clearRect(0, 0, 1280, 620);
      context.drawImage(sheet, f % 6 * 640 + 3, Math.floor(f / 6) * 310 + 4, 634, 302, 6, 8, 1268, 604);
    };
    const tick = (now: number) => {
      const step = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (ready) { time = Math.min(END, time + step); paint(); }
      frame = time < END || !ready ? requestAnimationFrame(tick) : 0;
    };
    const start = () => { cancelAnimationFrame(frame); last = performance.now(); frame = requestAnimationFrame(tick); };
    // If the picture cannot load, show the finished words instead of waiting.
    sheet.onload = () => { ready = true; paint(); };
    sheet.onerror = () => { time = END; paint(); cancelAnimationFrame(frame); };
    sheet.src = '/chase.webp';
    againRef.current = () => { time = 0; slots.forEach((slot) => { slot.hit = null; }); paint(); start(); };
    paint();
    start();
    window.addEventListener('resize', paint);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('resize', paint); sheet.onload = null; sheet.onerror = null; };
  }, []);

  return <>
    <section ref={stageRef} className={`${styles.stage} ${amatic.variable}`} aria-label="Recipe Reborn">
      <div data-part="wash" className={styles.wash} />
      {!signedIn && <Link href="/login" className={styles.login}>Log in</Link>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <p className={styles.brand}><img src="/chase-mark.png" alt="" /><span>Recipe <span>Reborn</span></span></p>
      <div className={styles.copy}>
        <div data-part="swap" className={styles.swap}>
          <div data-part="bad" className={styles.bad}><h1 className={styles.h}>Chase the junk<br /> out of dinner</h1><p className={styles.cap}>Ultra-processed</p></div>
          <div data-part="good" className={styles.good} aria-hidden="true"><div className={styles.h}>Chase the <em>junk</em><br /> out of dinner</div><p className={styles.cap}>Fresh</p></div>
        </div>
        <ul data-part="slots" className={styles.slots}>
          {swaps.map(([junk, fresh]) => <li key={junk}><span className={styles.junk}>{junk}</span><span className={styles.fresh}>{fresh}</span></li>)}
        </ul>
        <div className={styles.go}>
          <p>Snap a food label. Get a fresh, homemade recipe.</p>
          <div className={styles.btns}>{signedIn ? <Link href="/generator" className={styles.cta}>Start cooking</Link> : <a href="#try" className={styles.cta}>Try now</a>}</div>
          {!signedIn && <p className={styles.offer}>Your first full recipe is free. No signup.</p>}
        </div>
      </div>
      <div className={styles.floor} />
      <canvas data-part="dogs" className={styles.dogs} width={1280} height={620} role="img" aria-label="Two chef dogs, one carrying a plate of food" />
    </section>
    <div className={styles.again}><button type="button" onClick={() => againRef.current()}>Play again</button></div>
  </>;
}
