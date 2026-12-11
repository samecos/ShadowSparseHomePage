import styles from './page-backdrop.module.css';

type PageBackdropProps = {
  src: string;
  position?: string;
  /** mist：默认的雾白衬底；ink：首页首屏用，衬底更淡、留白更集中 */
  wash?: 'mist' | 'ink';
};

export function PageBackdrop({ src, position = 'center 32%', wash = 'mist' }: PageBackdropProps) {
  return (
    <div
      aria-hidden="true"
      className={`${styles.backdrop} ${wash === 'ink' ? styles.ink : ''}`}
    >
      <img
        className={styles.image}
        src={src}
        alt=""
        decoding="async"
        style={{ objectPosition: position }}
      />
    </div>
  );
}
