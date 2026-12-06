/* ============================================================
   매장 데이터 — 다른 매장에 쓸 때는 이 파일만 고치면 됩니다.
   (매장 이름·소개·영업시간·테이블·메뉴·가격·옵션)
   실제 매장 정보로 바꾸는 방법은 README.md 참고.
   ※ 여기 "샘플카페 온기"는 데모용 가상 매장입니다. 실존 업체가 아닙니다.
   ============================================================ */

const STORE = {
  id: "ongi",
  name: "샘플카페 온기",
  tagline: "데모 매장 · 대구 동구",
  // 로고: 글자 로고를 쓰거나, 이미지 파일을 assets/에 넣고 logoImage에 경로를 적습니다.
  logoText: "온기",
  logoImage: "",
  hours: "매일 10:00 – 21:00 (라스트오더 20:30)",
  notice: "이 화면은 판매용 시제품(데모)입니다. 실제 매장이 아니며, 주문은 실제 결제로 이어지지 않습니다.",
  orderPrefix: "온기",          // 주문번호 앞자리  예: 온기-1206-01
  tables: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
  // 매장 사정에 맞게: 결제 안내 문구
  payNote: "직원이 주문을 확인한 뒤 결제해 드립니다. 카운터에서 결제해 주세요."
};

/* 옵션 그룹 종류
   - choice: 하나 고르기 (price = 추가금)
   - count : 0개부터 max개까지 (unitPrice = 1개당 추가금)
   옵션이 없는 메뉴는 options를 비우거나 넣지 않으면 됩니다. */
const OPTION_GROUPS = {
  size: {
    label: "사이즈",
    type: "choice",
    choices: [
      { label: "레귤러", price: 0 },
      { label: "라지", price: 500 }
    ]
  },
  ice: {
    label: "얼음",
    type: "choice",
    choices: [
      { label: "보통", price: 0 },
      { label: "얼음 적게", price: 0 },
      { label: "얼음 없이", price: 0 }
    ]
  },
  hotIce: {
    label: "온도",
    type: "choice",
    choices: [
      { label: "ICE", price: 0 },
      { label: "HOT", price: 0 }
    ]
  },
  shot: { label: "샷 추가", type: "count", unitPrice: 500, max: 2 },
  pearl: { label: "펄 추가", type: "count", unitPrice: 500, max: 1 }
};

const MENU = [
  /* ---------- 커피 ---------- */
  {
    id: "c1", cat: "coffee", name: "아메리카노", price: 3000,
    desc: "산미 낮은 데일리 원두로 내린 깔끔한 커피",
    badge: "대표",
    options: ["size", "ice", "shot"]
  },
  {
    id: "c2", cat: "coffee", name: "카페라떼", price: 3800,
    desc: "고소한 우유와 에스프레소의 기본 조합",
    options: ["size", "ice", "shot"]
  },
  {
    id: "c3", cat: "coffee", name: "바닐라라떼", price: 4300,
    desc: "바닐라 향이 은은하게 도는 달콤한 라떼",
    options: ["size", "ice", "shot"]
  },
  {
    id: "c4", cat: "coffee", name: "콜드브루", price: 4000,
    desc: "12시간 저온 추출, 묵직하고 깨끗한 맛",
    options: ["size", "ice"]
  },
  {
    id: "c5", cat: "coffee", name: "카푸치노", price: 4000,
    desc: "우유 거품을 두툼하게 올린 진한 커피",
    options: ["size", "hotIce", "shot"]
  },

  /* ---------- 음료 ---------- */
  {
    id: "d1", cat: "drink", name: "복숭아 아이스티", price: 3500,
    desc: "복숭아 향 가득한 시원한 아이스티",
    options: ["size", "ice"]
  },
  {
    id: "d2", cat: "drink", name: "자몽에이드", price: 4500,
    desc: "상큼한 자몽청에 탄산을 더한 에이드",
    options: ["size", "ice"]
  },
  {
    id: "d3", cat: "drink", name: "밀크티", price: 4500,
    desc: "홍차를 진하게 우려 만든 밀크티",
    options: ["size", "ice", "pearl"]
  },
  {
    id: "d4", cat: "drink", name: "유자차", price: 4000,
    desc: "유자청을 듬뿍 넣은 따뜻한 차",
    options: ["size"]
  },

  /* ---------- 디저트 ---------- */
  {
    id: "b1", cat: "dessert", name: "버터 스콘", price: 3500,
    desc: "겉은 바삭, 속은 촉촉한 플레인 스콘",
    options: []
  },
  {
    id: "b2", cat: "dessert", name: "바스크 치즈케이크", price: 5500,
    desc: "진한 치즈 풍미의 촉촉한 케이크",
    badge: "추천",
    options: []
  },
  {
    id: "b3", cat: "dessert", name: "크루아상", price: 4000,
    desc: "버터 향이 살아 있는 결이 고운 크루아상",
    options: []
  }
];

const CATEGORIES = [
  { key: "coffee", label: "커피" },
  { key: "drink", label: "음료" },
  { key: "dessert", label: "디저트" }
];

/* 사장님 화면·주문 저장 설정 */
const CONFIG = {
  // 사장님 화면 주소: 배포 주소 뒤에 ?admin=아래 코드
  // 예) https://wkddlsdn7777-sudo.github.io/qr-menu-order/?admin=ongi-1206
  // 주의: 화면을 가리는 용도일 뿐 진짜 보안 장치는 아닙니다. README 참고.
  adminCode: "ongi-1206",

  // 주문을 여러 기기에서 함께 보려면 Google Sheets 연결 주소(Apps Script /exec)를 넣습니다.
  // 비워 두면 이 기기의 브라우저에만 저장되는 데모 모드로 동작합니다.
  orderBridgeUrl: "",

  refreshSeconds: 30,
  storeNameForTitle: "샘플카페 온기"
};
