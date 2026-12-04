// 테스트 · 로컬 렌더용 트윈 상태: 이번 주 부화 1건 · 부화 중 1건(검란 끝, 3일 남음) · 새 병아리 여러 마리
import { twinView } from '../lib/twin.js';
export const NOW = Date.parse('2026-12-03T03:00:00Z'); // KST 2026-12-03
export function state() {
  const birds = [
    { id: 'b1', public: true, name: 'Pepper', breed: 'Silkie', sex: 'hen', hatchDate: '2026-06-01', status: 'alive' },
    { id: 'b2', public: true, name: 'Rocky', breed: 'Barred Rock', sex: 'rooster', hatchDate: '2026-05-11', status: 'alive' },
  ];
  // 이번 주에 부화한 병아리 9마리 (특성은 해시로 정해진다)
  for (let i = 0; i < 9; i++) birds.push({ id: `c${i}`, public: true, breed: 'Silkie', sex: 'unknown', hatchDate: '2026-11-30', batchId: 'k1', status: 'alive' });
  return {
    birds,
    batches: [
      { id: 'k1', public: true, breed: 'Silkie', setDate: '2026-11-09', eggsSet: 12, fertile: 11, hatched: 9 },
      { id: 'k2', public: true, breed: 'Ameraucana', setDate: '2026-11-15', eggsSet: 10, fertile: 8 },
    ],
  };
}
export const view = () => twinView(state(), NOW);
