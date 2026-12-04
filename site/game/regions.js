// 게임 지역. 지역마다 지도 · 날씨 출처가 다르다 (한국: 브이월드 · 기상청, 미국: OpenStreetMap · 미국 국립기상청).
// 좌표는 주도 · 시도청 소재지 (지역 대표점). 위치 추적 없이 사용자가 직접 고른다.
// breed: 그 지역 이름이 붙었거나 그 지역에서 지켜 온 품종 (지역 대표 닭 후보)

const us = (id, name, lat, lon, tz, breed) => ({ id, name, lat, lon, tz, breed });
const kr = (id, name, en, lat, lon, breed) => ({ id, name, en, lat, lon, tz: 'Asia/Seoul', breed });

export const REGIONS = {
  us: {
    flag: '🇺🇸', map: 'osm', weather: 'nws', center: [39.5, -98.35], zoom: 4,
    areas: [
      us('AL', 'Alabama', 32.377, -86.300, 'America/Chicago'), us('AK', 'Alaska', 58.302, -134.420, 'America/Juneau'),
      us('AZ', 'Arizona', 33.448, -112.074, 'America/Phoenix'), us('AR', 'Arkansas', 34.746, -92.290, 'America/Chicago'),
      us('CA', 'California', 38.576, -121.494, 'America/Los_Angeles'), us('CO', 'Colorado', 39.739, -104.985, 'America/Denver'),
      us('CT', 'Connecticut', 41.764, -72.682, 'America/New_York'), us('DE', 'Delaware', 39.158, -75.524, 'America/New_York', 'Delaware'),
      us('DC', 'District of Columbia', 38.895, -77.037, 'America/New_York'), us('FL', 'Florida', 30.438, -84.281, 'America/New_York'),
      us('GA', 'Georgia', 33.749, -84.388, 'America/New_York'), us('HI', 'Hawaii', 21.307, -157.858, 'Pacific/Honolulu'),
      us('ID', 'Idaho', 43.615, -116.202, 'America/Boise'), us('IL', 'Illinois', 39.798, -89.654, 'America/Chicago'),
      us('IN', 'Indiana', 39.768, -86.158, 'America/Indiana/Indianapolis'), us('IA', 'Iowa', 41.591, -93.604, 'America/Chicago', 'Iowa Blue'),
      us('KS', 'Kansas', 39.048, -95.678, 'America/Chicago'), us('KY', 'Kentucky', 38.187, -84.875, 'America/New_York'),
      us('LA', 'Louisiana', 30.457, -91.187, 'America/Chicago'), us('ME', 'Maine', 44.307, -69.782, 'America/New_York'),
      us('MD', 'Maryland', 38.979, -76.491, 'America/New_York', 'Lamona'), us('MA', 'Massachusetts', 42.358, -71.064, 'America/New_York', 'Plymouth Rock'),
      us('MI', 'Michigan', 42.733, -84.555, 'America/Detroit'), us('MN', 'Minnesota', 44.955, -93.102, 'America/Chicago'),
      us('MS', 'Mississippi', 32.303, -90.182, 'America/Chicago'), us('MO', 'Missouri', 38.579, -92.173, 'America/Chicago'),
      us('MT', 'Montana', 46.586, -112.018, 'America/Denver'), us('NE', 'Nebraska', 40.808, -96.700, 'America/Chicago'),
      us('NV', 'Nevada', 39.164, -119.766, 'America/Los_Angeles'), us('NH', 'New Hampshire', 43.207, -71.538, 'America/New_York', 'New Hampshire'),
      us('NJ', 'New Jersey', 40.220, -74.770, 'America/New_York', 'Jersey Giant'), us('NM', 'New Mexico', 35.682, -105.940, 'America/Denver'),
      us('NY', 'New York', 42.653, -73.757, 'America/New_York', 'Wyandotte'), us('NC', 'North Carolina', 35.780, -78.639, 'America/New_York'),
      us('ND', 'North Dakota', 46.821, -100.783, 'America/Chicago'), us('OH', 'Ohio', 39.961, -82.999, 'America/New_York', 'Buckeye'),
      us('OK', 'Oklahoma', 35.492, -97.503, 'America/Chicago'), us('OR', 'Oregon', 44.938, -123.030, 'America/Los_Angeles'),
      us('PA', 'Pennsylvania', 40.264, -76.884, 'America/New_York'), us('RI', 'Rhode Island', 41.831, -71.415, 'America/New_York', 'Rhode Island Red'),
      us('SC', 'South Carolina', 34.000, -81.033, 'America/New_York'), us('SD', 'South Dakota', 44.367, -100.346, 'America/Chicago'),
      us('TN', 'Tennessee', 36.166, -86.784, 'America/Chicago'), us('TX', 'Texas', 30.275, -97.740, 'America/Chicago'),
      us('UT', 'Utah', 40.777, -111.888, 'America/Denver'), us('VT', 'Vermont', 44.262, -72.581, 'America/New_York'),
      us('VA', 'Virginia', 37.539, -77.434, 'America/New_York'), us('WA', 'Washington', 47.035, -122.905, 'America/Los_Angeles'),
      us('WV', 'West Virginia', 38.336, -81.612, 'America/New_York'), us('WI', 'Wisconsin', 43.075, -89.384, 'America/Chicago'),
      us('WY', 'Wyoming', 41.140, -104.820, 'America/Denver'),
    ],
  },
  kr: {
    flag: '🇰🇷', map: 'vworld', weather: 'kma', center: [36.3, 127.8], zoom: 7,
    areas: [
      kr('11', '서울', 'Seoul', 37.5665, 126.9780), kr('26', '부산', 'Busan', 35.1798, 129.0750),
      kr('27', '대구', 'Daegu', 35.8714, 128.6014), kr('28', '인천', 'Incheon', 37.4563, 126.7052),
      kr('29', '광주', 'Gwangju', 35.1601, 126.8514), kr('30', '대전', 'Daejeon', 36.3504, 127.3845),
      kr('31', '울산', 'Ulsan', 35.5384, 129.3114), kr('36', '세종', 'Sejong', 36.4800, 127.2890),
      kr('41', '경기', 'Gyeonggi', 37.2750, 127.0094), kr('51', '강원', 'Gangwon', 37.8853, 127.7298),
      kr('43', '충북', 'Chungbuk', 36.6357, 127.4917), kr('44', '충남', 'Chungnam', 36.6588, 126.6728, '연산 오계'),
      kr('52', '전북', 'Jeonbuk', 35.8203, 127.1088), kr('46', '전남', 'Jeonnam', 34.8161, 126.4629),
      kr('47', '경북', 'Gyeongbuk', 36.5760, 128.5056), kr('48', '경남', 'Gyeongnam', 35.2383, 128.6924),
      kr('50', '제주', 'Jeju', 33.4890, 126.4983, '제주 재래닭'),
    ],
  },
};

export const findArea = (region, id) => REGIONS[region]?.areas.find((a) => a.id === id) || null;
