import type { NextRequest } from 'next/server';
import { fail, ok, parseBody } from '@/lib/api';
import { isAuthorizedWrite, unauthorized } from '@/lib/auth';
import { mapStoryPatchSchema } from '@/lib/schemas';
import { mutateCollection, nowIso } from '@/lib/storage';
import type { MapStory } from '@/lib/types';

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  if (isAuthorizedWrite(request) === false) return unauthorized();

  const { id } = await context.params;
  const parsed = await parseBody(request, mapStoryPatchSchema);
  if (parsed.valid === false) return fail(parsed.error);

  const updated = await mutateCollection<MapStory, MapStory | null>('map-stories', (current) => {
    const story = current.find((item) => item.id === id);
    if (!story) return null;

    if (parsed.data.title !== undefined) story.title = parsed.data.title;
    if (parsed.data.subtitle !== undefined) {
      story.subtitle = parsed.data.subtitle ? parsed.data.subtitle : undefined;
    }
    if (parsed.data.note !== undefined) story.note = parsed.data.note;
    if (parsed.data.date !== undefined) story.date = parsed.data.date;
    if (parsed.data.locationName !== undefined) story.locationName = parsed.data.locationName;
    if (parsed.data.lat !== undefined && parsed.data.lng !== undefined) {
      story.lat = parsed.data.lat;
      story.lng = parsed.data.lng;
      // Keep single-location guide photos synced when moving the stop pin
      if (story.collection && story.photos.length > 0) {
        story.photos = story.photos.map((item) => ({
          ...item,
          lat: parsed.data.lat as number,
          lng: parsed.data.lng as number
        }));
      }
    }
    if (parsed.data.tags !== undefined) story.tags = parsed.data.tags;
    if (parsed.data.collection !== undefined) {
      story.collection = parsed.data.collection ? parsed.data.collection : undefined;
    }
    if (parsed.data.order !== undefined) {
      story.order = parsed.data.order ?? undefined;
    }
    if (parsed.data.tier !== undefined) {
      story.tier = parsed.data.tier ?? undefined;
    }
    if (parsed.data.level !== undefined) {
      story.level = parsed.data.level ?? undefined;
    }
    if (parsed.data.view !== undefined) {
      story.view = parsed.data.view ?? undefined;
    }
    if (parsed.data.coordNote !== undefined) {
      story.coordNote = parsed.data.coordNote ? parsed.data.coordNote : undefined;
    }
    if (parsed.data.highlights !== undefined) {
      story.highlights = parsed.data.highlights && parsed.data.highlights.length > 0 ? parsed.data.highlights : undefined;
    }
    if (parsed.data.food !== undefined) {
      story.food = parsed.data.food && parsed.data.food.length > 0 ? parsed.data.food : undefined;
    }
    if (parsed.data.tips !== undefined) {
      story.tips = parsed.data.tips && parsed.data.tips.length > 0 ? parsed.data.tips : undefined;
    }
    if (parsed.data.crossBorder !== undefined) {
      story.crossBorder = parsed.data.crossBorder ?? undefined;
    }
    if (parsed.data.photos !== undefined) story.photos = parsed.data.photos;

    if (parsed.data.photo) {
      const photoIndex = story.photos.findIndex((item) => item.id === parsed.data.photo?.id);
      if (photoIndex === -1) return null;
      story.photos[photoIndex].lat = parsed.data.photo.lat;
      story.photos[photoIndex].lng = parsed.data.photo.lng;
      if (photoIndex === 0 && typeof story.lat === 'number' && typeof story.lng === 'number') {
        story.lat = parsed.data.photo.lat;
        story.lng = parsed.data.photo.lng;
      }
    }

    story.updatedAt = nowIso();
    return story;
  });

  if (updated === null) return fail('没有找到这段地图故事或照片。', 404);
  return ok(updated);
}

export async function DELETE(request: NextRequest, context: Context) {
  if (isAuthorizedWrite(request) === false) return unauthorized();

  const { id } = await context.params;
  const removed = await mutateCollection<MapStory, boolean>('map-stories', (current) => {
    const index = current.findIndex((story) => story.id === id);
    if (index === -1) return false;
    current.splice(index, 1);
    return true;
  });

  if (removed === false) return fail('没有找到这段地图故事。', 404);
  return ok({ id });
}
