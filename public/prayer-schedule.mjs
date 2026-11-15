const hour = 60 * 60 * 1000;
const day = 24 * hour;
const koreaOffset = 9 * hour;
const prayers = [{ hour: 5, name: '새벽 예불' }, { hour: 18, name: '저녁 예불' }];

// One communal playback of the licensed recording.
export const PRAYER_DURATION = 119_369.25;

export function prayerWindow(now = Date.now()) {
  if (!Number.isFinite(now)) throw new RangeError('A finite time is required.');

  const midnight = Math.floor((now + koreaOffset) / day) * day - koreaOffset;
  const today = prayers.map((prayer) => {
    const startsAt = midnight + prayer.hour * hour;
    return { name: prayer.name, startsAt, endsAt: startsAt + PRAYER_DURATION };
  });
  const active = today.find(({ startsAt, endsAt }) => now >= startsAt && now < endsAt);
  const next = today.find(({ startsAt }) => startsAt > now) ??
    { name: today[0].name, startsAt: today[0].startsAt + day };

  return {
    now,
    active: Boolean(active),
    startsAt: active?.startsAt ?? null,
    endsAt: active?.endsAt ?? null,
    name: active?.name ?? null,
    nextStartsAt: next.startsAt,
    nextName: next.name,
  };
}
