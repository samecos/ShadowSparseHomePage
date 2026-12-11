'use client';

import { useEffect, useState } from 'react';
import type { ChangeEvent, CSSProperties, FormEvent } from 'react';
import {
  CameraViewIcon,
  CloseIcon,
  CopyIcon,
  EditIcon,
  EyeIcon,
  PlusIcon,
  TrashIcon,
  UploadIcon
} from '@/components/icons';
import { formatDate, formatTime } from '@/lib/format';
import { formatWgs84, MAP_LEVELS, MAP_TIERS, storyCoords } from '@/lib/map3d';
import type { MapStory, MapStoryTier, MapStoryView, Photo } from '@/lib/types';
import styles from './map.module.css';

export type GeotaggedPhoto = Photo & { lat: number; lng: number };

export interface DraftPlacement {
  lat: number;
  lng: number;
}

export interface DraftStoryForm {
  title: string;
  subtitle: string;
  note: string;
  date: string;
  locationName: string;
  collection: string;
  tier: '' | MapStoryTier;
  level: '' | '1' | '2' | '3';
}

interface EditDetailState {
  title: string;
  subtitle: string;
  note: string;
  date: string;
  locationName: string;
  tags: string;
  collection: string;
  order: string;
  tier: '' | MapStoryTier;
  level: '' | '1' | '2' | '3';
  coordNote: string;
  highlights: string;
  food: string;
  tips: string;
  view: MapStoryView | null;
}

function linesToList(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function commaToList(raw: string): string[] {
  return raw
    .split(/[,，、]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function toEditState(story: MapStory): EditDetailState {
  return {
    title: story.title,
    subtitle: story.subtitle ?? '',
    note: story.note,
    date: story.date,
    locationName: story.locationName,
    tags: story.tags.join(', '),
    collection: story.collection ?? '',
    order: typeof story.order === 'number' ? String(story.order) : '',
    tier: story.tier ?? '',
    level: story.level ? (String(story.level) as '1' | '2' | '3') : '',
    coordNote: story.coordNote ?? '',
    highlights: (story.highlights ?? []).join('\n'),
    food: (story.food ?? []).join('，'),
    tips: (story.tips ?? []).join('\n'),
    view: story.view ?? null
  };
}

export function MapDetailPanel({
  admin,
  draft,
  draftForm,
  draftImage,
  selectedStory,
  selectedPhoto,
  tourIndex,
  tourTotal,
  saving,
  uploading,
  error,
  onCloseDraft,
  onDraftFormChange,
  onDraftUpload,
  onClearDraftImage,
  onCreateStory,
  onCloseStory,
  onClosePhoto,
  onStepStory,
  onSaveStory,
  onDeleteStory,
  onAddPhoto,
  onCaptionChange,
  onRemovePhoto,
  onCaptureView
}: {
  admin: boolean;
  draft: DraftPlacement | null;
  draftForm: DraftStoryForm;
  draftImage: string | null;
  selectedStory: MapStory | null;
  selectedPhoto: GeotaggedPhoto | null;
  tourIndex: number;
  tourTotal: number;
  saving: boolean;
  uploading: boolean;
  error: string;
  onCloseDraft: () => void;
  onDraftFormChange: (next: DraftStoryForm) => void;
  onDraftUpload: (event: ChangeEvent<HTMLInputElement>) => void;
  onClearDraftImage: () => void;
  onCreateStory: (event: FormEvent<HTMLFormElement>) => void;
  onCloseStory: () => void;
  onClosePhoto: () => void;
  onStepStory: (delta: number) => void;
  onSaveStory: (storyId: string, patch: Record<string, unknown>) => Promise<boolean>;
  onDeleteStory: () => void;
  onAddPhoto: (event: ChangeEvent<HTMLInputElement>) => void;
  onCaptionChange: (photoId: string, caption: string) => void;
  onRemovePhoto: (photoId: string) => void;
  onCaptureView: () => MapStoryView | null;
}) {
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [detail, setDetail] = useState<EditDetailState | null>(null);

  useEffect(() => {
    if (selectedStory) {
      setDetail(toEditState(selectedStory));
      setEditing(false);
      setCopied(false);
    } else {
      setDetail(null);
      setEditing(false);
    }
  }, [selectedStory?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep synced if photo count or coordinates change externally while viewing
  useEffect(() => {
    if (selectedStory && !editing) {
      setDetail(toEditState(selectedStory));
    }
  }, [selectedStory, editing]);

  function copyCoords(text: string) {
    const done = () => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done, done);
    } else {
      done();
    }
  }

  async function handleSave() {
    if (!selectedStory || !detail) return;
    const parsedOrder = detail.order.trim() ? Number(detail.order.trim()) : null;
    const patch: Record<string, unknown> = {
      title: detail.title.trim() || selectedStory.title,
      subtitle: detail.subtitle.trim() || null,
      note: detail.note,
      date: detail.date,
      locationName: detail.locationName,
      tags: commaToList(detail.tags),
      collection: detail.collection.trim() || null,
      order: parsedOrder && Number.isInteger(parsedOrder) && parsedOrder > 0 ? parsedOrder : null,
      tier: detail.tier || null,
      level: detail.level ? (Number(detail.level) as 1 | 2 | 3) : null,
      view: detail.view,
      coordNote: detail.coordNote.trim() || null,
      highlights: linesToList(detail.highlights),
      food: commaToList(detail.food),
      tips: linesToList(detail.tips)
    };
    const ok = await onSaveStory(selectedStory.id, patch);
    if (ok) setEditing(false);
  }

  // 1. New story creation panel
  if (admin && draft) {
    return (
      <aside className={`${styles.panel} ${styles.panelRight}`}>
        <div className={styles.panelHeader}>
          <div className={styles.panelHeaderTop}>
            <div>
              <p className="eyebrow">New point</p>
              <h2 className={styles.panelTitle} style={{ marginTop: 10 }}>
                新建地图标记
              </h2>
            </div>
            <button className={styles.panelClose} type="button" onClick={onCloseDraft} aria-label="关闭">
              <CloseIcon size={14} />
            </button>
          </div>
          <p className={`${styles.panelSub} mono`}>{formatWgs84(draft.lat, draft.lng)}</p>
        </div>

        <form className={styles.detailBody} onSubmit={onCreateStory}>
          <div className={styles.detailFields}>
            <label className="field">
              <span className="field__label">标题</span>
              <input
                className="input"
                value={draftForm.title}
                onChange={(event) => onDraftFormChange({ ...draftForm, title: event.target.value })}
                placeholder="给这处地点或记忆一个名字"
                required
              />
            </label>
            <label className="field">
              <span className="field__label">副标题（可选）</span>
              <input
                className="input"
                value={draftForm.subtitle}
                onChange={(event) => onDraftFormChange({ ...draftForm, subtitle: event.target.value })}
                placeholder="英文名、街巷或别名"
              />
            </label>
            <label className="field">
              <span className="field__label">标注 / 简介</span>
              <textarea
                className={`textarea ${styles.detailNote}`}
                value={draftForm.note}
                onChange={(event) => onDraftFormChange({ ...draftForm, note: event.target.value })}
                placeholder="当时发生了什么，或这里值得停留的原因。"
              />
            </label>
            <div className={styles.detailGrid}>
              <label className="field">
                <span className="field__label">日期</span>
                <input
                  className="input"
                  type="date"
                  value={draftForm.date}
                  onChange={(event) => onDraftFormChange({ ...draftForm, date: event.target.value })}
                />
              </label>
              <label className="field">
                <span className="field__label">地点名称</span>
                <input
                  className="input"
                  value={draftForm.locationName}
                  onChange={(event) =>
                    onDraftFormChange({ ...draftForm, locationName: event.target.value })
                  }
                  placeholder="例如：杭州 · 西湖"
                />
              </label>
            </div>
            <div className={styles.detailGrid}>
              <label className="field">
                <span className="field__label">归入专题（可选）</span>
                <input
                  className="input"
                  value={draftForm.collection}
                  onChange={(event) =>
                    onDraftFormChange({ ...draftForm, collection: event.target.value })
                  }
                  placeholder="留空为日常记忆"
                />
              </label>
              <label className="field">
                <span className="field__label">图钉分区（可选）</span>
                <select
                  className="select"
                  value={draftForm.tier}
                  onChange={(event) =>
                    onDraftFormChange({ ...draftForm, tier: event.target.value as '' | MapStoryTier })
                  }
                >
                  <option value="">照片圆标（默认）</option>
                  <option value="gx">广西 · 钦北防</option>
                  <option value="border">中越边境口岸</option>
                  <option value="vn">越南跨境延伸</option>
                  <option value="default">日常 3D 图钉</option>
                </select>
              </label>
            </div>
          </div>

          <div className={styles.photoList}>
            <span className="field__label">照片（可选，支持 EXIF 自动定位）</span>
            {draftImage ? (
              <div className={styles.photoRow}>
                <img src={draftImage} alt="待上传照片预览" />
                <div className={styles.photoRowBody}>
                  <span className={styles.photoRowMeta}>已附上照片</span>
                  <label className={styles.uploadLabel}>
                    <UploadIcon size={13} />
                    {uploading ? '上传中…' : '更换照片'}
                    <input type="file" accept="image/*" onChange={onDraftUpload} disabled={uploading} />
                  </label>
                </div>
                <button
                  className={styles.photoRemoveBtn}
                  type="button"
                  onClick={onClearDraftImage}
                  aria-label="移除照片"
                >
                  <CloseIcon size={12} />
                </button>
              </div>
            ) : (
              <label className={styles.uploadLabel}>
                <UploadIcon size={13} />
                {uploading ? '上传中…' : '上传一张照片（也可暂不附照片）'}
                <input type="file" accept="image/*" onChange={onDraftUpload} disabled={uploading} />
              </label>
            )}
          </div>

          {error ? <p className={styles.error}>{error}</p> : null}

          <div className={styles.detailActions}>
            <span className={styles.autosaveHint}>自动记录当前 3D 视角</span>
            <div className={styles.detailActionsGroup}>
              <button className="btn btn--small" type="button" onClick={onCloseDraft}>
                取消
              </button>
              <button className="btn btn--primary btn--small" type="submit" disabled={saving}>
                {saving ? '保存中…' : '保存标记'}
              </button>
            </div>
          </div>
        </form>
      </aside>
    );
  }

  // 2. Selected Story (Read / Guide View OR Admin Edit View)
  if (selectedStory && draft === null) {
    const coords = storyCoords(selectedStory);
    const tierInfo = selectedStory.tier ? MAP_TIERS[selectedStory.tier] : null;
    const levelLabel = selectedStory.level ? MAP_LEVELS[selectedStory.level] : null;
    const isGuide = Boolean(selectedStory.collection || selectedStory.tier || selectedStory.highlights?.length);

    return (
      <aside className={`${styles.panel} ${styles.panelRight}`}>
        <div className={styles.panelHeader}>
          <div className={styles.panelHeaderTop}>
            <p className="eyebrow">
              {selectedStory.collection
                ? selectedStory.collection
                : 'Map story'}
            </p>
            <div className={styles.panelHeaderActions}>
              {admin ? (
                <button
                  className={`${styles.modeToggle} ${editing ? styles.modeToggleActive : ''}`}
                  type="button"
                  onClick={() => setEditing((current) => !current)}
                >
                  {editing ? <EyeIcon size={12} /> : <EditIcon size={12} />}
                  {editing ? '预览' : '编辑'}
                </button>
              ) : null}
              <button
                className={styles.panelClose}
                type="button"
                onClick={onCloseStory}
                aria-label="关闭"
              >
                <CloseIcon size={14} />
              </button>
            </div>
          </div>

          <h2 className={styles.panelTitle} style={{ marginTop: 10 }}>
            {selectedStory.title}
            {selectedStory.subtitle ? (
              <span className={styles.panelTitleSmall}>{selectedStory.subtitle}</span>
            ) : null}
          </h2>
          <p className={styles.panelSub}>
            {selectedStory.locationName || '未命名地点'} · {formatDate(selectedStory.date)}
          </p>
        </div>

        {admin && editing && detail ? (
          <div className={styles.detailBody}>
            <div className={styles.detailFields}>
              <label className="field">
                <span className="field__label">标题</span>
                <input
                  className="input"
                  value={detail.title}
                  onChange={(event) => setDetail({ ...detail, title: event.target.value })}
                />
              </label>
              <label className="field">
                <span className="field__label">副标题</span>
                <input
                  className="input"
                  value={detail.subtitle}
                  onChange={(event) => setDetail({ ...detail, subtitle: event.target.value })}
                  placeholder="可选"
                />
              </label>
              <label className="field">
                <span className="field__label">简介 / 文字标注</span>
                <textarea
                  className={`textarea ${styles.detailNote}`}
                  value={detail.note}
                  onChange={(event) => setDetail({ ...detail, note: event.target.value })}
                />
              </label>
              <div className={styles.detailGrid}>
                <label className="field">
                  <span className="field__label">日期</span>
                  <input
                    className="input"
                    type="date"
                    value={detail.date}
                    onChange={(event) => setDetail({ ...detail, date: event.target.value })}
                  />
                </label>
                <label className="field">
                  <span className="field__label">地点</span>
                  <input
                    className="input"
                    value={detail.locationName}
                    onChange={(event) => setDetail({ ...detail, locationName: event.target.value })}
                  />
                </label>
              </div>
              <label className="field">
                <span className="field__label">标签</span>
                <input
                  className="input"
                  value={detail.tags}
                  onChange={(event) => setDetail({ ...detail, tags: event.target.value })}
                  placeholder="多个标签用逗号分隔"
                />
              </label>
              <div className={styles.detailGrid}>
                <label className="field">
                  <span className="field__label">导览专题</span>
                  <input
                    className="input"
                    value={detail.collection}
                    onChange={(event) => setDetail({ ...detail, collection: event.target.value })}
                    placeholder="如：桂南山海 · 中越跨境"
                  />
                </label>
                <label className="field">
                  <span className="field__label">站序</span>
                  <input
                    className="input"
                    type="number"
                    min={1}
                    max={999}
                    value={detail.order}
                    onChange={(event) => setDetail({ ...detail, order: event.target.value })}
                    placeholder="1"
                  />
                </label>
              </div>
              <div className={styles.detailGrid}>
                <label className="field">
                  <span className="field__label">3D 图钉分区</span>
                  <select
                    className="select"
                    value={detail.tier}
                    onChange={(event) =>
                      setDetail({ ...detail, tier: event.target.value as '' | MapStoryTier })
                    }
                  >
                    <option value="">照片圆标</option>
                    <option value="gx">广西 · 钦北防</option>
                    <option value="border">中越边境口岸</option>
                    <option value="vn">越南跨境延伸</option>
                    <option value="default">日常 3D 图钉</option>
                  </select>
                </label>
                <label className="field">
                  <span className="field__label">核心度（图钉高度）</span>
                  <select
                    className="select"
                    value={detail.level}
                    onChange={(event) =>
                      setDetail({ ...detail, level: event.target.value as '' | '1' | '2' | '3' })
                    }
                  >
                    <option value="">默认</option>
                    <option value="3">★★★ 必游核心</option>
                    <option value="2">★★ 重要</option>
                    <option value="1">★ 小众顺路</option>
                  </select>
                </label>
              </div>
            </div>

            <div className={styles.cameraCapture}>
              <div>
                <div>3D 巡航镜头</div>
                <code>
                  {detail.view
                    ? `z ${detail.view.zoom.toFixed(1)} · 方位 ${Math.round(detail.view.bearing)}° · 俯仰 ${Math.round(detail.view.pitch)}°`
                    : '未单独设定'}
                </code>
              </div>
              <button
                className="btn btn--small"
                type="button"
                onClick={() => {
                  const captured = onCaptureView();
                  if (captured) setDetail({ ...detail, view: captured });
                }}
              >
                <CameraViewIcon size={13} />
                捕获当前视角
              </button>
            </div>

            <details className={styles.guideDetails} open={isGuide}>
              <summary>导览扩展字段（看点 · 美食 · Tips）</summary>
              <div className={styles.guideDetailsBody}>
                <label className="field">
                  <span className="field__label">核心看点（每行一条）</span>
                  <textarea
                    className={`textarea ${styles.detailNote}`}
                    value={detail.highlights}
                    onChange={(event) => setDetail({ ...detail, highlights: event.target.value })}
                    placeholder="每行写一条看点"
                  />
                </label>
                <label className="field">
                  <span className="field__label">特色美食（逗号分隔）</span>
                  <input
                    className="input"
                    value={detail.food}
                    onChange={(event) => setDetail({ ...detail, food: event.target.value })}
                    placeholder="猪脚粉，糖水，炒螺"
                  />
                </label>
                <label className="field">
                  <span className="field__label">实用 Tips（每行一条）</span>
                  <textarea
                    className={`textarea ${styles.detailNote}`}
                    value={detail.tips}
                    onChange={(event) => setDetail({ ...detail, tips: event.target.value })}
                    placeholder="每行写一条实用提示"
                  />
                </label>
                <label className="field">
                  <span className="field__label">坐标备注</span>
                  <input
                    className="input"
                    value={detail.coordNote}
                    onChange={(event) => setDetail({ ...detail, coordNote: event.target.value })}
                    placeholder="可选：说明取点位置"
                  />
                </label>
              </div>
            </details>

            <div className={styles.photoList}>
              <span className="field__label">照片 · 可直接拖动地图标记调整坐标</span>
              {selectedStory.photos.map((photo) => (
                <div className={styles.photoRow} key={photo.id}>
                  <img src={photo.url} alt="" />
                  <div className={styles.photoRowBody}>
                    <input
                      className={`input ${styles.photoRowInput}`}
                      defaultValue={photo.caption}
                      placeholder="给这张照片写一句说明"
                      onBlur={(event) => onCaptionChange(photo.id, event.target.value)}
                    />
                    <span className={styles.photoRowMeta}>
                      {photo.lat.toFixed(4)}, {photo.lng.toFixed(4)}
                    </span>
                  </div>
                  <button
                    className={styles.photoRemoveBtn}
                    type="button"
                    onClick={() => onRemovePhoto(photo.id)}
                    aria-label="删除照片"
                    title="移除这张照片"
                  >
                    <TrashIcon size={12} />
                  </button>
                </div>
              ))}
              <label className={styles.uploadLabel}>
                <PlusIcon size={13} />
                {uploading ? '上传中…' : '在这处地点添加照片'}
                <input type="file" accept="image/*" onChange={onAddPhoto} disabled={uploading} />
              </label>
            </div>

            {error ? <p className={styles.error}>{error}</p> : null}

            <div className={styles.detailActions}>
              <button className="btn btn--small btn--danger" type="button" onClick={onDeleteStory}>
                <TrashIcon size={13} />
                删除
              </button>
              <div className={styles.detailActionsGroup}>
                <span className={styles.autosaveHint}>坐标拖动即保存</span>
                <button
                  className="btn btn--primary btn--small"
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                >
                  {saving ? '保存中…' : '保存修改'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className={styles.detailBody}>
            {tierInfo || levelLabel || selectedStory.tags.length > 0 ? (
              <div className={styles.badges}>
                {tierInfo ? (
                  <span
                    className={`${styles.badge} ${styles.badgeTier}`}
                    style={
                      {
                        '--tier-color': tierInfo.color,
                        '--tier-tint': tierInfo.tint
                      } as CSSProperties
                    }
                  >
                    <i className={styles.tierDot} style={{ background: tierInfo.color }} />
                    {tierInfo.name}
                  </span>
                ) : null}
                {selectedStory.level && levelLabel ? (
                  <span className={`${styles.badge} ${styles.badgeStars}`}>
                    {'★'.repeat(selectedStory.level)} {levelLabel}
                  </span>
                ) : null}
                {!tierInfo
                  ? selectedStory.tags.map((tag) => (
                      <span className={styles.badge} key={tag}>
                        {tag}
                      </span>
                    ))
                  : null}
              </div>
            ) : null}

            {selectedStory.photos.length > 0 ? (
              <div className={styles.gallery}>
                {selectedStory.photos.map((photo) => (
                  <figure className={styles.galleryFigure} key={photo.id}>
                    <img src={photo.url} alt={photo.caption || selectedStory.title} loading="lazy" />
                    {photo.caption ? (
                      <figcaption className={styles.galleryCaption}>{photo.caption}</figcaption>
                    ) : null}
                    {photo.credit && (photo.credit.artist || photo.credit.source) ? (
                      <div className={styles.galleryCredit}>
                        {photo.credit.artist ? `摄影：${photo.credit.artist}` : ''}
                        {photo.credit.license ? (
                          <>
                            {' · '}
                            {photo.credit.licenseUrl ? (
                              <a href={photo.credit.licenseUrl} target="_blank" rel="noreferrer">
                                {photo.credit.license}
                              </a>
                            ) : (
                              photo.credit.license
                            )}
                          </>
                        ) : null}
                        {photo.credit.source ? (
                          <>
                            {' · '}
                            {photo.credit.page ? (
                              <a href={photo.credit.page} target="_blank" rel="noreferrer">
                                {photo.credit.source}
                              </a>
                            ) : (
                              photo.credit.source
                            )}
                          </>
                        ) : null}
                      </div>
                    ) : null}
                  </figure>
                ))}
              </div>
            ) : (
              <div className={styles.noPhotoBox}>
                <p className={styles.noPhotoTitle}>暂无实拍照片</p>
                <p>
                  当前站点暂未收录实拍图，保留空位以免借用其他地点照片产生误导。
                  {admin ? ' 可以点击右上角「编辑」或下方按钮上传你自己的照片。' : ''}
                </p>
                <div className={styles.noPhotoLinks}>
                  <a
                    href={`https://commons.wikimedia.org/w/index.php?search=${encodeURIComponent(selectedStory.title)}&ns6=1`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Wikimedia Commons
                  </a>
                  <a
                    href={`https://www.flickr.com/search/?text=${encodeURIComponent(selectedStory.title)}&license=4%2C5%2C9%2C10`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Flickr CC
                  </a>
                </div>
                {admin ? (
                  <label className={styles.uploadLabel} style={{ marginTop: 10 }}>
                    <PlusIcon size={13} />
                    {uploading ? '上传中…' : '上传一张实拍照片'}
                    <input type="file" accept="image/*" onChange={onAddPhoto} disabled={uploading} />
                  </label>
                ) : null}
              </div>
            )}

            <p className={styles.readonlyText}>
              {selectedStory.note || '这段记忆还没有留下文字。'}
            </p>

            {coords ? (
              <>
                <div className={styles.coordsBar}>
                  <span>{formatWgs84(coords.lat, coords.lng)}</span>
                  <button
                    className={styles.copyBtn}
                    type="button"
                    onClick={() => copyCoords(formatWgs84(coords.lat, coords.lng))}
                  >
                    <CopyIcon size={11} />
                    {copied ? '已复制' : '复制'}
                  </button>
                  <span style={{ fontSize: 9.5, opacity: 0.7 }}>WGS84</span>
                </div>
                {selectedStory.coordNote ? (
                  <p className={styles.coordNote}>{selectedStory.coordNote}</p>
                ) : null}
              </>
            ) : null}

            {selectedStory.highlights && selectedStory.highlights.length > 0 ? (
              <section className={styles.guideSection}>
                <h3>核心看点</h3>
                <ul>
                  {selectedStory.highlights.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </section>
            ) : null}

            {selectedStory.food && selectedStory.food.length > 0 ? (
              <section className={styles.guideSection}>
                <h3>特色美食</h3>
                <div className={styles.foodChips}>
                  {selectedStory.food.map((item) => (
                    <span className={styles.foodChip} key={item}>
                      {item}
                    </span>
                  ))}
                </div>
              </section>
            ) : null}

            {selectedStory.tips && selectedStory.tips.length > 0 ? (
              <section className={styles.guideSection}>
                <h3>实用 Tips</h3>
                <ul>
                  {selectedStory.tips.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </section>
            ) : null}

            {selectedStory.crossBorder ? (
              <section className={`${styles.guideSection} ${styles.crossBox}`}>
                <h3>{selectedStory.crossBorder.title}</h3>
                <ul>
                  {selectedStory.crossBorder.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                {selectedStory.crossBorder.sources && selectedStory.crossBorder.sources.length > 0 ? (
                  <div className={styles.crossSources}>
                    <span>来源</span>
                    {selectedStory.crossBorder.sources.map((src) => (
                      <a key={src.url} href={src.url} target="_blank" rel="noreferrer">
                        {src.label}
                      </a>
                    ))}
                  </div>
                ) : null}
              </section>
            ) : null}

            {tourTotal > 1 && tourIndex >= 0 ? (
              <div className={styles.cardNav}>
                <button className="btn btn--small" type="button" onClick={() => onStepStory(-1)}>
                  ← 上一站
                </button>
                <span>
                  {tourIndex + 1} / {tourTotal}
                </span>
                <button className="btn btn--small" type="button" onClick={() => onStepStory(1)}>
                  下一站 →
                </button>
              </div>
            ) : null}
          </div>
        )}
      </aside>
    );
  }

  // 3. Selected Library Photo
  if (selectedPhoto && selectedStory === null && draft === null) {
    return (
      <aside className={`${styles.panel} ${styles.panelRight}`}>
        <div className={styles.panelHeader}>
          <div className={styles.panelHeaderTop}>
            <div>
              <p className="eyebrow">Photo library</p>
              <h2 className={styles.panelTitle} style={{ marginTop: 10 }}>
                {selectedPhoto.title || '未命名照片'}
              </h2>
            </div>
            <button
              className={styles.panelClose}
              type="button"
              onClick={onClosePhoto}
              aria-label="关闭"
            >
              <CloseIcon size={14} />
            </button>
          </div>
          <p className={styles.panelSub}>
            {selectedPhoto.locationName || '来自照片库'} · {formatDate(selectedPhoto.date)}
          </p>
        </div>
        <div className={styles.detailBody}>
          <img
            className={styles.libraryPhoto}
            src={selectedPhoto.url}
            alt={selectedPhoto.title || '照片'}
          />
          <div className={styles.detailFields}>
            <div className="field">
              <span className="field__label">拍摄时间</span>
              <p className={styles.readonlyText}>
                {formatDate(selectedPhoto.date)} {formatTime(selectedPhoto.date)}
              </p>
            </div>
            <div className="field">
              <span className="field__label">GPS 坐标</span>
              <div className={styles.coordsBar}>
                <span>{formatWgs84(selectedPhoto.lat, selectedPhoto.lng)}</span>
                <button
                  className={styles.copyBtn}
                  type="button"
                  onClick={() => copyCoords(formatWgs84(selectedPhoto.lat, selectedPhoto.lng))}
                >
                  <CopyIcon size={11} />
                  {copied ? '已复制' : '复制'}
                </button>
              </div>
            </div>
          </div>
          {admin ? (
            <p className={styles.autosaveHint}>可直接拖动地图上的照片标记调整坐标。</p>
          ) : null}
        </div>
      </aside>
    );
  }

  return null;
}
