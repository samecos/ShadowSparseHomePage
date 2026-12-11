import type { CSSProperties, ReactNode } from 'react';
import styles from './seal.module.css';

type SealProps = {
  children: ReactNode;
  /** 印章边长，单位 px */
  size?: number;
};

/** 朱砂小印：朱底纸色字，边缘用 SVG 滤镜做出印泥的毛边。只作装饰，不参与朗读。 */
export function Seal({ children, size = 26 }: SealProps) {
  return (
    <span
      aria-hidden="true"
      className={styles.seal}
      style={{ '--seal-size': `${size}px` } as CSSProperties}
    >
      {children}
    </span>
  );
}

/** 印章毛边滤镜的定义。整个页面只需挂载一次（见 layout.tsx）。 */
export function SealFilter() {
  return (
    <svg aria-hidden="true" className={styles.filterDef} focusable="false" height="0" width="0">
      <filter id="seal-edge" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence baseFrequency="0.14" numOctaves="3" result="noise" type="fractalNoise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.05" />
      </filter>
    </svg>
  );
}
