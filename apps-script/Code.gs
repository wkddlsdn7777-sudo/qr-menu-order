/**
 * QR 메뉴·주문 — Google Sheets 연결용 Apps Script
 *
 * 하는 일
 *  - doPost: 손님 화면이 보낸 주문을 스프레드시트에 한 줄씩 추가
 *  - doGet : 최근 주문을 사장님 화면(JSONP)으로 돌려줌
 *
 * 설치 순서는 같은 폴더의 README.md 참고.
 * 스프레드시트에 붙여서(컨테이너 바인딩) 만들면 SPREADSHEET_ID는 비워 둡니다.
 */

var SHEET_NAME = '주문';
var SPREADSHEET_ID = ''; // 따로 만든 스크립트에서 다른 시트를 쓸 때만 ID를 넣습니다.

function getSheet_() {
  var ss = SPREADSHEET_ID
    ? SpreadsheetApp.openById(SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) sh = ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(['접수시각', '주문번호', '테이블', '주문내용', '합계(원)', '요청사항', '상세(JSON)']);
    sh.setFrozenRows(1);
    sh.getRange('A1:G1').setFontWeight('bold');
    sh.setColumnWidth(1, 170);
    sh.setColumnWidth(4, 260);
    sh.setColumnWidth(6, 220);
    sh.setColumnWidth(7, 320);
  }
  return sh;
}

/** 손님 화면 → 주문 저장 */
function doPost(e) {
  var p = (e && e.parameter) || {};
  if (!p.no) return ContentService.createTextOutput('missing order number');
  try {
    getSheet_().appendRow([
      p.ts || new Date().toISOString(),
      p.no,
      p.table || '',
      p.lines || '',
      Number(p.total) || 0,
      p.memo || '',
      p.detail || ''
    ]);
    return ContentService.createTextOutput('ok');
  } catch (err) {
    return ContentService.createTextOutput('error: ' + err);
  }
}

/** 사장님 화면 → 최근 주문 JSON(JSONP 지원) */
function doGet(e) {
  var cb = (e && e.parameter && e.parameter.cb) || '';
  var payload = JSON.stringify({ orders: readOrders_(80), ts: new Date().toISOString() });
  var body = cb ? cb + '(' + payload + ');' : payload;
  return ContentService
    .createTextOutput(body)
    .setMimeType(cb ? ContentService.MimeType.JAVASCRIPT : ContentService.MimeType.JSON);
}

function readOrders_(limit) {
  var sh = getSheet_();
  var last = sh.getLastRow();
  if (last < 2) return [];
  var start = Math.max(2, last - limit + 1);
  var rows = sh.getRange(start, 1, last - start + 1, 7).getValues();
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (!r[1]) continue;
    var lines = [];
    try { lines = JSON.parse(r[6] || '[]'); } catch (err) { lines = []; }
    if (!lines.length && r[3]) {
      lines = String(r[3]).split('\n').map(function (t) {
        return { name: t, qty: '', opt: '', total: '' };
      });
    }
    var d = new Date(r[0]);
    out.push({
      no: String(r[1]),
      ts: isNaN(d.getTime()) ? 0 : d.getTime(),
      table: String(r[2]),
      total: Number(r[4]) || 0,
      memo: String(r[5] || ''),
      lines: lines
    });
  }
  return out.reverse(); // 최신 주문이 앞
}

/** 편집기에서 한 번 실행해 시트에 테스트 줄이 들어가는지 확인 */
function testPost() {
  var res = doPost({ parameter: {
    ts: new Date().toISOString(),
    no: 'TEST-0000-00',
    table: '1',
    total: '4500',
    memo: '연결 테스트 (지워도 됩니다)',
    lines: '1 × 아메리카노 (라지 · 보통 · 샷 추가 1)',
    detail: JSON.stringify([{ name: '아메리카노', qty: 1, opt: '라지 · 보통 · 샷 추가 1', unit: 4000, total: 4000 }])
  } });
  Logger.log(res.getContent());
}
