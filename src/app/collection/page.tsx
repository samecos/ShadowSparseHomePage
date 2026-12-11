import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight } from '@/components/icons';
import { readCollection } from '@/lib/storage';
import type { Collectible } from '@/lib/types';
import { PageBackdrop } from '@/components/site/page-backdrop';
import { CollectionGrid } from './collection-grid';
import styles from './collection.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '有趣的搜集',
  description: '由 HERMES 持续整理的链接、图像、句子、声音与文件。'
};

export default async function CollectionPage() {
  const items = await readCollection<Collectible>('collectibles');
  const visible = items
    .filter((item) => item.status !== 'archived')
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return (
    <main className="main">
      <div className="shell">
        <header className={`${styles.header} reveal`}>
          <PageBackdrop src="/photos/photo-04.png" position="center 40%" />
          <div>
            <p className="eyebrow">05 · Agent managed</p>
            <h1 className="page-title">有趣的搜集</h1>
            <p className="page-intro">
              一个不追求整齐、但持续被照看的收藏夹。日常丢进来的链接和灵感，会由 HERMES
              自动归位，再慢慢显露出它自己的秩序。
            </p>
          </div>

          <aside className={styles.agentPanel}>
            <div className={styles.agentPanelTop}>
              <span className={styles.agentPanelTitle}>HERMES · CURATOR</span>
              <Link className="btn btn--small" href="/collection/hermes">
                工作台
                <ArrowUpRight size={13} />
              </Link>
            </div>
            <p>所有内容先进入收件箱，由 HERMES 去重、摘要并归位，支持 API、MCP 与 SKILL 接入。</p>
          </aside>
        </header>

        <CollectionGrid items={visible} />
      </div>
    </main>
  );
}
