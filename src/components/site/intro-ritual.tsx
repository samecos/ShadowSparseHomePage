'use client';

import { useEffect, useState } from 'react';
import { site } from '@/lib/site';
import styles from './intro-ritual.module.css';

type Phase = 'playing' | 'exiting' | 'done';

const INTRO_SEEN_KEY = 'shuyingdu_intro_seen';

const POEM = ['争', '渡', '，', '争', '渡', '，', '惊', '起', '一', '滩', '鸥', '鹭'];
// 传统印章竖读：右列 疏、影，左列 渡、印（疏影渡印）
const SEAL = ['渡', '疏', '印', '影'];

// 水墨飞鸟两种展翅姿态，赋予远近层次与笔锋粗细变化
const EGRET_PATHS = [
  'M 4 21 C 14 20 24 20 34 21 C 39 13 48 6 60 3 C 54 10 50 15 48 20 C 61 14 78 10 102 9 C 87 14 73 19 61 23 C 70 24 78 26 84 28 C 72 27 60 26 48 26 C 36 26 24 24 14 23 C 10 22.5 6 22 4 21 Z',
  'M 4 22 C 15 20.5 26 20.5 36 21 C 44 15 56 11 71 9 C 61 14 55 18 52 21 C 66 18 84 16 106 16 C 90 19 75 22 61 24 C 68 25.5 75 27 81 29 C 69 27.5 57 26.5 45 26 C 33 25.5 20 24 4 22 Z'
];

// 一滩鸥鹭：远近大小、墨色浓淡、起飞先后各不相同
const EGRETS = [
  { top: 44, width: 88, delay: 0.55, duration: 1.95, rise: -28, peak: 0.72, variant: 0 },
  { top: 53, width: 62, delay: 0.64, duration: 2.0, rise: -24, peak: 0.56, variant: 1 },
  { top: 61, width: 44, delay: 0.72, duration: 2.05, rise: -19, peak: 0.44, variant: 0 },
  { top: 67, width: 32, delay: 0.8, duration: 2.1, rise: -15, peak: 0.34, variant: 1 }
];

const PLAY_MS = 2650;
const EXIT_MS = 780;

function formatToday() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())}`;
}

export function IntroRitual() {
  const [phase, setPhase] = useState<Phase>('done');
  const [today, setToday] = useState('');

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const forceReplay = params.get('intro') === '1';
    try {
      if (!forceReplay && window.sessionStorage.getItem(INTRO_SEEN_KEY) === '1') {
        return;
      }
      window.sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch {
      // sessionStorage 不可用时照常播放
    }

    setPhase('playing');
    document.body.style.overflow = 'hidden';
    setToday(formatToday());
    const playTimer = window.setTimeout(() => setPhase('exiting'), PLAY_MS);
    const skipByKey = () => setPhase('exiting');
    window.addEventListener('keydown', skipByKey);
    return () => {
      window.clearTimeout(playTimer);
      window.removeEventListener('keydown', skipByKey);
      document.body.style.overflow = '';
    };
  }, []);

  useEffect(() => {
    if (phase !== 'exiting') return;
    const exitTimer = window.setTimeout(() => {
      setPhase('done');
      document.body.style.overflow = '';
    }, EXIT_MS);
    return () => window.clearTimeout(exitTimer);
  }, [phase]);

  if (phase === 'done') return null;

  return (
    <div
      aria-label="跳过开场，进入首页"
      className={`${styles.overlay} ${phase === 'exiting' ? styles.exiting : ''}`}
      onClick={() => setPhase('exiting')}
      role="button"
      tabIndex={-1}
    >
      {EGRETS.map((egret, index) => (
        <svg
          aria-hidden="true"
          className={styles.egret}
          key={index}
          style={
            {
              top: `${egret.top}%`,
              width: egret.width,
              '--delay': `${egret.delay}s`,
              '--dur': `${egret.duration}s`,
              '--rise': `${egret.rise}vh`,
              '--peak': egret.peak
            } as React.CSSProperties
          }
          viewBox="0 0 110 38"
        >
          <path d={EGRET_PATHS[egret.variant]} fill="currentColor" />
        </svg>
      ))}

      <svg aria-hidden="true" className={styles.filterDef} focusable="false" height="0" width="0">
        <filter id="seal-rough">
          <feTurbulence baseFrequency="0.06" numOctaves="3" result="noise" type="fractalNoise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.5" />
        </filter>
      </svg>

      <div className={styles.stage} aria-hidden="true">
        <div className={styles.seal}>
          {SEAL.map((char) => (
            <span className={styles.sealChar} key={char}>
              {char}
            </span>
          ))}
        </div>
        <p className={styles.poem}>
          {POEM.map((char, index) => (
            <span
              className={`${styles.char} ${char === '，' ? styles.punct : ''}`}
              key={`${char}-${index}`}
              style={{ animationDelay: `${0.7 + index * 0.068}s` }}
            >
              {char}
            </span>
          ))}
        </p>
      </div>

      <p className={styles.meta}>
        {today ? `${today} · ` : ''}
        {site.coordinates}
      </p>
      <span className={styles.skip}>跳过</span>
    </div>
  );
}
