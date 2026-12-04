// 디지털 트윈 공개 데이터. 게임 · 공개 페이지 · 외부 도구가 읽는 유일한 창구다.
// 공개 스위치를 켠 개체와 부화 배치만 내보내고, 내부 id · 메모 · 밴드 번호는 내보내지 않는다.
export const TWIN_VERSION = 1;
const FARM = 'coop-universe';
const DAY = 86400000;

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (text) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

// 키 순서를 고정한 JSON (같은 내용이면 언제나 같은 해시)
export const canonical = (v) => Array.isArray(v) ? `[${v.map(canonical).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`
  : JSON.stringify(v);

// 게임 속 특성: 출생 정보 해시에서 결정적으로 뽑는다 (같은 닭 = 언제나 같은 특성)
const PATTERNS = ['단색', '점박이', '줄무늬', '레이스', '얼룩', '그라데이션'];
const TEMPERS = ['느긋함', '호기심', '겁쟁이', '대장', '먹보', '수다쟁이', '잠꾸러기', '모험가'];
export function traitsFrom(fp) {
  const b = (i) => parseInt(fp.slice(i * 2, i * 2 + 2), 16);
  const r = b(4);
  return {
    hue: Math.round((b(0) / 255) * 360),
    pattern: PATTERNS[b(1) % PATTERNS.length],
    temper: TEMPERS[b(2) % TEMPERS.length],
    size: 80 + Math.round((b(3) / 255) * 40),
    rarity: r < 8 ? 'legendary' : r < 40 ? 'rare' : 'common',
  };
}

const kstToday = (now) => new Date(now + 9 * 3600000).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.floor((Date.parse(b) - Date.parse(a)) / DAY);
const addDays = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
export const stageOf = (age) => (age == null ? 'unknown' : age < 35 ? 'chick' : age < 140 ? 'grower' : 'adult');

export async function twinView(state, now = Date.now()) {
  const today = kstToday(now);
  const batches = state.batches.filter((b) => b.public && b.setDate);
  const batchPub = new Map(await Promise.all(batches.map(async (b) => [b.id, (await sha256(`${FARM}:batch:${b.id}`)).slice(0, 16)])));

  const birds = await Promise.all(state.birds.filter((b) => b.public).map(async (b) => {
    const id = (await sha256(`${FARM}:bird:${b.id}`)).slice(0, 16);
    // 출생 증명: 바뀌지 않는 출생 정보만 해시한다 (이름 · 상태가 바뀌어도 그대로)
    const birth = { v: TWIN_VERSION, farm: FARM, id, breed: b.breed, sex: b.sex, hatchDate: b.hatchDate || null, batch: batchPub.get(b.batchId) || null };
    const fingerprint = await sha256(canonical(birth));
    const age = b.hatchDate ? Math.max(0, daysBetween(b.hatchDate, today)) : null;
    return { id, name: b.name || null, breed: b.breed, sex: b.sex, hatchDate: b.hatchDate || null, ageDays: age,
      stage: stageOf(age), status: b.status, batch: birth.batch, traits: traitsFrom(fingerprint), fingerprint, birth };
  }));

  const incubating = batches.filter((b) => b.hatched == null).map((b) => {
    const day = Math.max(0, daysBetween(b.setDate, today));
    return { batch: batchPub.get(b.id), breed: b.breed, setDate: b.setDate, due: addDays(b.setDate, 21), day, of: 21,
      eggsSet: b.eggsSet, fertile: b.fertile };
  }).sort((a, b) => a.due.localeCompare(b.due));

  const done = batches.filter((b) => b.hatched != null && b.eggsSet);
  const eggsSet = done.reduce((a, b) => a + b.eggsSet, 0), hatched = done.reduce((a, b) => a + b.hatched, 0);
  const alive = birds.filter((b) => b.status === 'alive');
  const byBreed = {};
  for (const b of alive) byBreed[b.breed] = (byBreed[b.breed] || 0) + 1;

  const events = [
    ...batches.map((b) => ({ date: b.setDate, type: 'set', breed: b.breed, count: b.eggsSet, batch: batchPub.get(b.id) })),
    ...done.map((b) => ({ date: addDays(b.setDate, 21), type: 'hatch', breed: b.breed, count: b.hatched, batch: batchPub.get(b.id) })),
    ...birds.filter((b) => b.hatchDate).map((b) => ({ date: b.hatchDate, type: 'born', breed: b.breed, bird: b.id, name: b.name })),
  ].filter((e) => e.date && e.date <= today).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);

  return {
    version: TWIN_VERSION, farm: FARM, generatedAt: new Date(now).toISOString(), today,
    stats: { birdsAlive: alive.length, byBreed, batches: batches.length, eggsSet, hatched, hatchRate: eggsSet ? Math.round((hatched / eggsSet) * 1000) / 10 : null },
    incubating, birds, events,
  };
}
