// 카르마 시스템의 원전 참고 자료 (내부 전용 — 사이트에 서빙하지 않음)
// 원칙: 게임 화면에는 인용 · 경전 이름 · 종교 용어를 쓰지 않는다. 이 구절들은 규칙 · 말투 · 순간 연출의
//       '공기'로만 녹인다 (기획서 5.6). 원문은 출처에서 그대로 옮겼고 한국어는 자체 번역이다.
// license.commercial === false 인 항목은 디지털 판본이 비상업 조건이다.
//   상용화 전에 퍼블릭 도메인 인쇄본으로 대조하거나 해당 기관 허락을 받는다.

const LIC = {
  sc: { name: 'CC0 (SuttaCentral 번역 · Mahāsaṅgīti 빠알리 판본)', commercial: true,
    url: 'https://github.com/suttacentral/bilara-data/blob/published/LICENSE.md' },
  gretil: { name: 'CC BY-NC-SA 4.0 (GRETIL 전자 텍스트)', commercial: false,
    url: 'https://gretil.sub.uni-goettingen.de/gretil.html' },
  cbeta: { name: 'CBETA 비상업 이용 (헤더 유지 조건)', commercial: false,
    url: 'https://github.com/cbeta-org/xml-p5' },
  own: { name: 'coop-universe 자체 번역', commercial: true, url: null },
};

export const SEEDS = [
  {
    id: 'an6.63-cetana', tradition: '초기 불교', lang: 'pli',
    ref: 'AN 6.63 꿰뚫음 경(Nibbedhika Sutta) 33.3–5',
    original: 'Cetanāhaṁ, bhikkhave, kammaṁ vadāmi. Cetayitvā kammaṁ karoti— kāyena vācāya manasā.',
    en: { text: 'It is intention that I call deeds. For after making a choice one acts by way of body, speech, and mind.', by: 'Bhikkhu Sujato' },
    ko: '비구들이여, 나는 의도를 업이라 말한다. 의도하고 나서 몸과 말과 마음으로 업을 짓기 때문이다.',
    url: 'https://suttacentral.net/an6.63/en/sujato#33.3', license: LIC.sc,
    branch: 'care', moment: '교배 · 돌봄을 제안할 때 (이유 적는 칸)',
    parallel: 'ma111-si',
  },
  {
    id: 'ma111-si', tradition: '한역 아함', lang: 'lzh',
    ref: '중아함경 111 달범행경(達梵行經), T26 p.600a23–24',
    original: '云何知業？謂有二業：思、已思業，是謂知業。',
    ko: '업을 안다는 것은 무엇인가? 업에는 두 가지가 있으니 의도(思)와, 의도하고 나서 짓는 업(已思業)이다. 이것을 업을 안다고 한다.',
    url: 'https://cbetaonline.dila.edu.tw/zh/T0026_027', license: LIC.cbeta,
    branch: 'care', moment: 'AN 6.63과 짝 (같은 가르침의 한역 전승)',
    parallel: 'an6.63-cetana',
  },
  {
    id: 'mn135-heir', tradition: '초기 불교', lang: 'pli',
    ref: 'MN 135 업 분석의 짧은 경(Cūḷakammavibhaṅga Sutta) 4.1–3',
    original: 'Kammassakā, māṇava, sattā kammadāyādā kammayonī kammabandhū kammappaṭisaraṇā. Kammaṁ satte vibhajati yadidaṁ—hīnappaṇītatāyā’ti.',
    en: { text: 'Student, sentient beings are the owners of their deeds and heir to their deeds. Deeds are their womb, their relative, and their refuge. It is deeds that divide beings into inferior and superior.', by: 'Bhikkhu Sujato' },
    ko: '젊은이여, 중생은 업의 주인이고 업의 상속자다. 업이 그들의 모태이고 친척이며 의지처다. 업이 중생을 낮고 높음으로 나눈다.',
    url: 'https://suttacentral.net/mn135/en/sujato#4.1', koUrl: 'https://suttacentral.net/mn135/ko', license: LIC.sc,
    branch: 'lineage', moment: '혈통도 · 근친 교배의 결과가 드러나는 부화일',
    parallel: 'ma170-heir',
  },
  {
    id: 'ma170-heir', tradition: '한역 아함', lang: 'lzh',
    ref: '중아함경 170 앵무경(鸚鵡經), T26 p.704c25–27',
    original: '彼眾生者，因自行業，因業得報，緣業、依業、業處，眾生隨其高下處妙不妙。',
    ko: '저 중생들은 스스로 지은 업으로 말미암아 업에 따라 과보를 받는다. 업을 인연으로 하고 업에 의지하며 업에 머무니, 중생은 그 높고 낮음에 따라 좋거나 좋지 않은 곳에 놓인다.',
    url: 'https://cbetaonline.dila.edu.tw/zh/T0026_044', license: LIC.cbeta,
    branch: 'lineage', moment: 'MN 135와 짝 (같은 경의 한역 전승)',
    parallel: 'mn135-heir',
  },
  {
    id: 'an5.57-reflect', tradition: '초기 불교', lang: 'pli',
    ref: 'AN 5.57 자주 살펴야 할 것 경(Upajjhatthana Sutta) 1.7–8',
    original: 'Kammassakomhi, kammadāyādo kammayoni kammabandhu kammapaṭisaraṇo. Yaṁ kammaṁ karissāmi—kalyāṇaṁ vā pāpakaṁ vā—tassa dāyādo bhavissāmī’ti.',
    en: { text: 'I am the owner of my deeds and heir to my deeds. Deeds are my womb, my relative, and my refuge. I shall be the heir of whatever deeds I do, whether good or bad.', by: 'Bhikkhu Sujato' },
    ko: '나는 업의 주인이고 업의 상속자다. 업이 나의 모태이고 친척이며 의지처다. 선하든 악하든, 내가 짓는 업을 내가 물려받을 것이다.',
    url: 'https://suttacentral.net/an5.57/en/sujato#1.7', license: LIC.sc,
    branch: 'season', moment: '시즌 회고 ("우리가 뿌린 것과 거둔 것")',
  },
  {
    id: 'sn11.10-seed', tradition: '초기 불교', lang: 'pli',
    ref: 'SN 11.10 바닷가 선인 경(Samuddaka Sutta) 5.1–6',
    original: 'Yādisaṁ vapate bījaṁ, tādisaṁ harate phalaṁ; Kalyāṇakārī kalyāṇaṁ, pāpakārī ca pāpakaṁ; Pavuttaṁ tāta te bījaṁ, phalaṁ paccanubhossasī’ti.',
    en: { text: 'Whatever kind of seed you sow, that is the fruit you reap. A doer of good gets good, a doer of bad gets bad. You, my dear, have sown your own seed, now you’ll experience the fruit.', by: 'Bhikkhu Sujato' },
    ko: '어떤 씨앗을 뿌리든 그런 열매를 거둔다. 선을 지은 이는 선을, 악을 지은 이는 악을. 그대여, 그대가 씨앗을 뿌렸으니 이제 그 열매를 맛보리라.',
    note: '원전 맥락: 바닷가 선인들이 아수라왕 삼바라에게 한 말.',
    url: 'https://suttacentral.net/sn11.10/en/sujato#5.1', license: LIC.sc,
    branch: 'share', moment: '종란 나눔 · 나눈 계통이 돌아오는 순간',
  },
  {
    id: 'bau4.4.5', tradition: '힌두 (우파니샤드)', lang: 'sa',
    ref: '브리하다란야카 우파니샤드 4.4.5 (Kāṇva 본)',
    original: 'yathākārī yathācārī tathā bhavati | sādhukārī sādhur bhavati | pāpakārī pāpo bhavati | puṇyaḥ puṇyena karmaṇā pāpaḥ pāpena | … sa yathākāmo bhavati tatkratur bhavati | yatkratur bhavati tat karma kurute | yat karma kurute tad abhisaṃpadyate ||',
    ko: '행하는 대로, 처신하는 대로 그렇게 된다. 선을 행하는 이는 선해지고, 악을 행하는 이는 악해진다. 복된 행위로 복되고 악한 행위로 악해진다. … 욕망하는 대로 뜻을 세우고, 뜻을 세운 대로 행위를 하며, 행위를 한 대로 그것을 이룬다.',
    url: 'https://gretil.sub.uni-goettingen.de/gretil/corpustei/transformations/html/sa_bRhadAraNyakopaniSadkANva-recension-comm.htm', license: LIC.gretil,
    branch: 'show', moment: '품평회 결과 · 닭의 성격이 돌봄 방식을 닮아 갈 때',
  },
  {
    id: 'bhg2.47', tradition: '힌두 (바가바드 기타)', lang: 'sa',
    ref: '바가바드 기타 2.47',
    original: "karmaṇy evādhikāras te mā phaleṣu kadācana | mā karma-phala-hetur bhūr mā te saṅgo 'stv akarmaṇi ||",
    ko: '너의 몫은 오직 행위에 있고, 결코 그 결과에 있지 않다. 행위의 결과를 동기로 삼지 말고, 행위하지 않음에도 매이지 말라.',
    url: 'https://gretil.sub.uni-goettingen.de/gretil/corpustei/transformations/html/sa_bhagavadgItA-comm.htm', license: LIC.gretil,
    branch: 'wait', moment: '입란 직후 · 21일 기다림 · 검란일',
  },
];

// 어원 (사실 정보, 자체 서술). 참고: Wisdom Library 'Karma' · 'Cetana' 항목 (Cappeller 산스크리트-영어 사전, 테라와다 용어집 인용)
export const ETYMOLOGY = [
  { term: 'karman / kamma (업)', text: '동사 어근 √kṛ(하다 · 만들다)에 명사를 만드는 접미사 -man이 붙은 말. 본뜻은 "한 일 · 행위", 베다 문헌에서는 제사 의례, 불교에서는 의도가 담긴 행위를 가리킨다.',
    ref: 'https://www.wisdomlib.org/definition/karma' },
  { term: 'cetanā (의도 · 사)', text: '테라와다 아비담마에서 모든 마음에 함께 일어나는 마음부수(cetasika)의 하나로, 몸 · 말 · 마음의 행위를 일으키는 의지. 한역은 思(사).',
    ref: 'https://www.wisdomlib.org/definition/cetana' },
];

export const BRANCHES = { lineage: '혈통 업보', care: '돌봄 업보', share: '나눔 업보', show: '품평 업보', wait: '기다림', season: '시즌 회고' };

/** 순간(branch)에 맞는 씨앗 하나 — seed 값으로 고정 선택 (같은 상황엔 같은 구절) */
export function seedFor(branch, n = 0) {
  const list = SEEDS.filter((s) => s.branch === branch);
  return list.length ? list[Math.abs(n) % list.length] : null;
}
