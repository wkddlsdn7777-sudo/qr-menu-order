/* 샘플카페 온기 — QR 메뉴·주문 시제품
   의존성 없음(바닐라 JS). 손님 화면 + 사장님 화면 + 주문 저장(기기 저장 / 구글시트 연결). */
(function () {
  'use strict';

  var LS_CART = 'qrm_cart_v1';
  var LS_ORDERS = 'qrm_orders_v1';
  var LS_SEQ = 'qrm_seq_v1';

  var MENU_BY_ID = Object.create(null);
  MENU.forEach(function (m) { MENU_BY_ID[m.id] = m; });

  /* ================= 순수 계산 ================= */
  function won(n) { return Number(n || 0).toLocaleString('ko-KR') + '원'; }

  function groupsOf(item) {
    return (item.options || []).map(function (k) {
      return Object.assign({ key: k }, OPTION_GROUPS[k]);
    });
  }

  function defaultOptions(item) {
    var o = {};
    groupsOf(item).forEach(function (g) { o[g.key] = 0; });
    return o;
  }

  function unitPrice(item, opts) {
    var p = item.price;
    groupsOf(item).forEach(function (g) {
      var v = opts && opts[g.key] !== undefined ? Number(opts[g.key]) : 0;
      if (g.type === 'choice') {
        var c = g.choices[v];
        p += c ? c.price : 0;
      } else {
        p += v * g.unitPrice;
      }
    });
    return p;
  }

  function optionsText(item, opts) {
    var parts = [];
    groupsOf(item).forEach(function (g) {
      var v = opts[g.key] || 0;
      if (g.type === 'choice') {
        var c = g.choices[v];
        if (c) parts.push(c.label);
      } else if (v > 0) {
        parts.push(g.label + ' ' + v);
      }
    });
    return parts.join(' · ');
  }

  function lineKey(item, opts) {
    return item.id + '|' + groupsOf(item).map(function (g) {
      return g.key + ':' + (opts[g.key] || 0);
    }).join(',');
  }

  function addToCart(cart, item, opts, qty) {
    var key = lineKey(item, opts);
    for (var i = 0; i < cart.length; i++) {
      if (cart[i].key === key) { cart[i].qty += qty; return cart; }
    }
    cart.push({ key: key, id: item.id, qty: qty, opts: Object.assign({}, opts) });
    return cart;
  }

  function lineUnit(line) { return unitPrice(MENU_BY_ID[line.id], line.opts); }
  function lineTotal(line) { return lineUnit(line) * line.qty; }
  function cartTotal(cart) { return cart.reduce(function (s, l) { return s + lineTotal(l); }, 0); }
  function cartCount(cart) { return cart.reduce(function (s, l) { return s + l.qty; }, 0); }

  function buildOrder(cart, table, memo, now) {
    var lines = cart.map(function (l) {
      var item = MENU_BY_ID[l.id];
      var unit = unitPrice(item, l.opts);
      return {
        id: item.id, name: item.name, qty: l.qty, unit: unit, total: unit * l.qty,
        opt: optionsText(item, l.opts)
      };
    });
    return {
      ts: now,
      table: String(table),
      lines: lines,
      total: lines.reduce(function (s, l) { return s + l.total; }, 0),
      memo: (memo || '').trim()
    };
  }

  function dateKey(now) {
    var d = new Date(now);
    return String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* ================= 저장소 ================= */
  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }

  function nextOrderNo(now) {
    var dk = dateKey(now);
    var map = read(LS_SEQ, {});
    var n = (Number(map[dk]) || 0) + 1;
    map[dk] = n;
    write(LS_SEQ, map);
    return STORE.orderPrefix + '-' + dk + '-' + String(n).padStart(2, '0');
  }

  function saveLocalOrder(order) {
    var list = read(LS_ORDERS, []);
    list.push(order);
    write(LS_ORDERS, list);
    return list;
  }

  function localOrders() {
    var list = read(LS_ORDERS, []);
    return Array.isArray(list) ? list : [];
  }

  /* ================= 구글시트 연결(선택) ================
     CONFIG.orderBridgeUrl 에 Apps Script 웹앱 /exec 주소를 넣으면 켜집니다.
     - 보내기: 숨은 iframe으로 폼 POST (응답을 읽지 않아 CORS 문제 없음)
     - 읽기  : JSONP(callback) 방식 스크립트 로드
     비워 두면 아무 요청도 하지 않습니다. */
  function postToBridge(order) {
    if (!CONFIG.orderBridgeUrl) return false;
    try {
      var frame = document.getElementById('qrm-post-frame');
      if (!frame) {
        frame = document.createElement('iframe');
        frame.id = 'qrm-post-frame';
        frame.name = 'qrm-post-frame';
        frame.title = '주문 전송';
        frame.style.display = 'none';
        document.body.appendChild(frame);
      }
      var f = document.createElement('form');
      f.method = 'POST';
      f.action = CONFIG.orderBridgeUrl;
      f.target = 'qrm-post-frame';
      f.style.display = 'none';
      var fields = {
        no: order.no,
        ts: new Date(order.ts).toISOString(),
        table: order.table,
        total: String(order.total),
        memo: order.memo || '',
        lines: order.lines.map(function (l) {
          return l.qty + ' × ' + l.name + (l.opt ? ' (' + l.opt + ')' : '');
        }).join('\n'),
        detail: JSON.stringify(order.lines)
      };
      Object.keys(fields).forEach(function (k) {
        var i = document.createElement('input');
        i.type = 'hidden'; i.name = k; i.value = fields[k];
        f.appendChild(i);
      });
      document.body.appendChild(f);
      f.submit();
      f.remove();
      return true;
    } catch (e) { return false; }
  }

  function parseOrdersPayload(payload) {
    if (!payload) return [];
    var list = Array.isArray(payload) ? payload : (payload.orders || payload.data || []);
    if (!Array.isArray(list)) return [];
    return list.filter(function (o) {
      return o && o.no && Array.isArray(o.lines);
    }).map(function (o) {
      o.ts = typeof o.ts === 'number' ? o.ts : Date.parse(o.ts) || 0;
      o.total = Number(o.total) || 0;
      return o;
    });
  }

  var jsonpSeq = 0;
  function loadRemoteOrders(cb) {
    if (!CONFIG.orderBridgeUrl) { cb(null); return; }
    var name = '__qrmRows_' + (++jsonpSeq);
    var done = false;
    var script = document.createElement('script');
    var timer = setTimeout(function () { finish(null); }, 8000);

    function finish(payload) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { delete window[name]; } catch (e) { window[name] = undefined; }
      if (script.parentNode) script.parentNode.removeChild(script);
      cb(payload === undefined ? null : payload);
    }
    window[name] = function (payload) { finish(payload || null); };
    script.onerror = function () { finish(null); };
    script.src = CONFIG.orderBridgeUrl + (CONFIG.orderBridgeUrl.indexOf('?') > -1 ? '&' : '?') +
      'cb=' + name + '&t=' + Date.now();
    document.head.appendChild(script);
  }

  /* ================= 공통 DOM ================= */
  var sheet = document.getElementById('sheet');
  var sheetTitle = document.getElementById('sheet-title');
  var sheetBody = document.getElementById('sheet-body');
  var sheetFoot = document.getElementById('sheet-foot');
  var toastEl = document.getElementById('toast');
  var toastTimer = null;

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 1800);
  }

  function openSheet(title, bodyHtml, footHtml) {
    sheetTitle.textContent = title;
    sheetBody.innerHTML = bodyHtml;
    sheetFoot.innerHTML = footHtml || '';
    document.body.classList.add('is-locked');
    if (!sheet.open) sheet.showModal();
    sheetBody.scrollTop = 0;
    var focusable = sheet.querySelector('button, [href], input, select, textarea');
    if (focusable) focusable.focus({ preventScroll: true });
  }

  function closeSheet() {
    if (sheet.open) sheet.close();
  }

  sheet.addEventListener('close', function () {
    document.body.classList.remove('is-locked');
  });
  document.getElementById('sheet-close').addEventListener('click', closeSheet);
  sheet.addEventListener('click', function (e) {
    if (e.target === sheet) closeSheet(); // 바깥(백드롭) 누르면 닫기
  });

  function timeText(ts) {
    var d = new Date(ts);
    return String(d.getHours()).padStart(2, '0') + ':' +
      String(d.getMinutes()).padStart(2, '0') + ':' +
      String(d.getSeconds()).padStart(2, '0');
  }

  /* ================= 손님 화면 ================= */
  var state = {
    cart: [],
    table: '',
    fixedTable: false,
    memo: '',
    draft: null
  };

  var PHOTO_SETS = [
    ['#c9a17a', '#8a5a3b'], ['#b98f6c', '#6f4632'], ['#d3b494', '#9a6b47'],
    ['#a9835f', '#766049'], ['#c7a06f', '#8a6a3f'], ['#bfa084', '#7d5b45']
  ];

  function photoBlock(item, index) {
    var pair = PHOTO_SETS[index % PHOTO_SETS.length];
    return '<div class="photo" style="background:linear-gradient(140deg,' + pair[0] + ' 0%,' + pair[1] + ' 100%)" role="img" aria-label="' +
      esc(item.name) + ' 사진 자리">' + esc(item.name.charAt(0)) + '<span class="ph-note">사진 자리</span></div>';
  }

  var sheetMode = '';

  function renderMenu() {
    var html = '';
    var idx = 0;
    CATEGORIES.forEach(function (cat) {
      var items = MENU.filter(function (m) { return m.cat === cat.key; });
      if (!items.length) return;
      html += '<section class="cat-section" id="cat-' + cat.key + '" data-cat="' + cat.key + '" aria-labelledby="title-' + cat.key + '">';
      html += '<h2 class="cat-title" id="title-' + cat.key + '">' + esc(cat.label) + '</h2>';
      items.forEach(function (item) {
        var hasOpts = (item.options || []).length > 0;
        html += '<article class="card">' + photoBlock(item, idx++) +
          '<div class="card-body">' +
            '<div class="card-top"><h3 class="item-name">' + esc(item.name) + '</h3>' +
              (item.badge ? '<span class="badge">' + esc(item.badge) + '</span>' : '') +
            '</div>' +
            '<p class="item-desc">' + esc(item.desc) + '</p>' +
            '<div class="card-bottom">' +
              '<span class="price">' + Number(item.price).toLocaleString('ko-KR') + '<span class="won">원</span></span>' +
              '<button class="add-btn" type="button" data-add="' + item.id + '" aria-label="' + esc(item.name) + ' ' +
                (hasOpts ? '옵션 고르기' : '장바구니에 담기') + '">' + (hasOpts ? '옵션' : '담기') + '</button>' +
            '</div>' +
          '</div></article>';
      });
      html += '</section>';
    });
    // 메뉴를 먼저, 준비 중 자리(리뷰·쿠폰)는 그 아래
    var holder = document.getElementById('menu');
    var placeholders = holder.querySelector('.placeholder-row');
    holder.innerHTML = html;
    if (placeholders) holder.appendChild(placeholders);
  }

  function renderTabs() {
    var nav = document.getElementById('cat-tabs');
    nav.innerHTML = CATEGORIES.map(function (c, i) {
      return '<button class="tab" type="button" data-jump="' + c.key + '" aria-current="' + (i === 0 ? 'true' : 'false') + '">' +
        esc(c.label) + '</button>';
    }).join('');
  }

  function updateCartBar() {
    var bar = document.getElementById('cartbar');
    var count = cartCount(state.cart);
    if (!count) { bar.hidden = true; return; }
    bar.hidden = false;
    document.getElementById('cart-count-label').textContent = count + '개 담김';
    document.getElementById('cart-sum').textContent = won(cartTotal(state.cart));
  }

  function saveCart() {
    write(LS_CART, state.cart);
  }

  function openItem(item) {
    state.draft = { item: item, opts: defaultOptions(item), qty: 1 };
    renderDraft();
  }

  function draftTotal() {
    var d = state.draft;
    return unitPrice(d.item, d.opts) * d.qty;
  }

  function renderDraft() {
    var d = state.draft;
    var item = d.item;
    var body = '';
    groupsOf(item).forEach(function (g) {
      body += '<div class="opt-group"><span class="opt-label" id="lbl-' + g.key + '">' + esc(g.label) + '</span>';
      if (g.type === 'choice') {
        body += '<div class="opt-choices" role="group" aria-labelledby="lbl-' + g.key + '">';
        g.choices.forEach(function (c, i) {
          body += '<button class="chip" type="button" aria-pressed="' + (d.opts[g.key] === i) + '"' +
            ' data-g="' + g.key + '" data-v="' + i + '">' + esc(c.label) +
            (c.price ? '<small>+' + Number(c.price).toLocaleString('ko-KR') + '원</small>' : '') + '</button>';
        });
        body += '</div>';
      } else {
        var v = d.opts[g.key] || 0;
        body += '<div class="counter" role="group" aria-labelledby="lbl-' + g.key + '">' +
          '<button type="button" data-cg="' + g.key + '" data-cd="-1" aria-label="' + esc(g.label) + ' 줄이기"' + (v <= 0 ? ' disabled' : '') + '>−</button>' +
          '<output aria-live="polite">' + v + '개</output>' +
          '<button type="button" data-cg="' + g.key + '" data-cd="1" aria-label="' + esc(g.label) + ' 늘리기"' + (v >= g.max ? ' disabled' : '') + '>+</button>' +
          '<span class="hint" style="font-size:13px;color:#5c4a3d">개당 +' + Number(g.unitPrice).toLocaleString('ko-KR') + '원</span>' +
          '</div>';
      }
      body += '</div>';
    });
    body += '<div class="opt-group qty-row"><span class="opt-label" id="lbl-qty">수량</span>' +
      '<div class="counter" role="group" aria-labelledby="lbl-qty">' +
        '<button type="button" data-qty="-1" aria-label="수량 줄이기"' + (d.qty <= 1 ? ' disabled' : '') + '>−</button>' +
        '<output>' + d.qty + '개</output>' +
        '<button type="button" data-qty="1" aria-label="수량 늘리기"' + (d.qty >= 20 ? ' disabled' : '') + '>+</button>' +
      '</div></div>';

    var foot = '<button class="primary" type="button" id="draft-add">' + won(draftTotal()) + ' 담기</button>';
    sheetMode = 'draft';
    openSheet(item.name + ' · ' + Number(item.price).toLocaleString('ko-KR') + '원부터', body, foot);

    var addBtn = document.getElementById('draft-add');
    addBtn.addEventListener('click', function () {
      addToCart(state.cart, d.item, d.opts, d.qty);
      saveCart(); updateCartBar();
      closeSheet();
      toast(d.item.name + ' ' + d.qty + '개 담았어요');
    });
  }

  function draftClick(e) {
    var t = e.target.closest('[data-g],[data-cg],[data-qty]');
    if (!t) return;
    var d = state.draft;
    if (t.dataset.g !== undefined && t.dataset.g !== '') {
      d.opts[t.dataset.g] = Number(t.dataset.v);
    } else if (t.dataset.cg) {
      var g = OPTION_GROUPS[t.dataset.cg];
      var next = (d.opts[t.dataset.cg] || 0) + Number(t.dataset.cd);
      if (next < 0 || next > g.max) return;
      d.opts[t.dataset.cg] = next;
    } else if (t.dataset.qty) {
      var q = d.qty + Number(t.dataset.qty);
      if (q < 1 || q > 20) return;
      d.qty = q;
    }
    renderDraft();
  }

  function openCart() {
    state.cart = state.cart.filter(function (l) { return l.qty > 0; });
    renderCart();
  }

  function renderCart() {
    var cart = state.cart;
    if (!cart.length) {
      openSheet('장바구니', '<p class="empty">장바구니가 비어 있습니다.<br>메뉴에서 원하는 것을 담아 주세요.</p>',
        '<button class="primary" type="button" id="cart-back">메뉴 보기</button>');
      document.getElementById('cart-back').addEventListener('click', closeSheet);
      return;
    }
    var body = '';
    cart.forEach(function (l) {
      var item = MENU_BY_ID[l.id];
      var optText = optionsText(item, l.opts);
      body += '<div class="line" data-key="' + esc(l.key) + '">' +
        '<div><div class="line-name">' + esc(item.name) + '</div>' +
          (optText ? '<div class="line-opts">' + esc(optText) + '</div>' : '') +
        '</div>' +
        '<div class="line-price">' + won(lineTotal(l)) + '</div>' +
        '<div class="line-actions">' +
          '<div class="counter">' +
            '<button type="button" data-cart-qty="-1" data-key="' + esc(l.key) + '" aria-label="' + esc(item.name) + ' 수량 줄이기">−</button>' +
            '<output>' + l.qty + '개</output>' +
            '<button type="button" data-cart-qty="1" data-key="' + esc(l.key) + '" aria-label="' + esc(item.name) + ' 수량 늘리기">+</button>' +
          '</div>' +
          '<button class="remove" type="button" data-cart-del="' + esc(l.key) + '">빼기</button>' +
        '</div></div>';
    });

    body += '<div class="field"><label for="cart-memo">요청사항 <span class="hint">(선택)</span></label>' +
      '<textarea id="cart-memo" maxlength="200" placeholder="예: 덜 달게, 얼음은 컵에 따로 주세요">' + esc(state.memo) + '</textarea></div>';

    if (!state.fixedTable) {
      body += '<div class="field"><label for="cart-table">테이블 번호</label><select id="cart-table">' +
        '<option value="">테이블 선택</option>' +
        STORE.tables.map(function (t) {
          return '<option value="' + esc(t) + '"' + (String(state.table) === String(t) ? ' selected' : '') + '>' + esc(t) + '번 테이블</option>';
        }).join('') + '</select></div>';
    } else {
      body += '<div class="field"><label>테이블 번호</label><p style="margin:0;font-weight:800;font-size:16px">' +
        esc(state.table) + '번 테이블</p></div>';
    }

    var foot = '<div class="totals"><span class="k">결제할 금액 (매장 결제)</span><span class="v" id="cart-total">' + won(cartTotal(cart)) + '</span></div>' +
      '<button class="primary" type="button" id="cart-submit">주문하기</button>';

    sheetMode = 'cart';
    openSheet('장바구니 · ' + cartCount(cart) + '개', body, foot);

    var memoEl = document.getElementById('cart-memo');
    memoEl.addEventListener('input', function () { state.memo = memoEl.value; });
    var tableEl = document.getElementById('cart-table');
    if (tableEl) tableEl.addEventListener('change', function () { state.table = tableEl.value; });

    document.getElementById('cart-submit').addEventListener('click', submitOrder);
  }

  function cartClick(e) {
    var t = e.target.closest('[data-cart-qty],[data-cart-del]');
    if (!t) return;
    var key = t.dataset.key || t.dataset.cartDel;
    var line = state.cart.filter(function (l) { return l.key === key; })[0];
    if (!line) return;
    if (t.dataset.cartDel) {
      state.cart = state.cart.filter(function (l) { return l.key !== key; });
    } else {
      line.qty += Number(t.dataset.cartQty);
      if (line.qty < 1) state.cart = state.cart.filter(function (l) { return l.key !== key; });
    }
    state.memo = (document.getElementById('cart-memo') || {}).value || state.memo;
    saveCart(); updateCartBar();
    renderCart();
  }

  function submitOrder() {
    if (!state.cart.length) return;
    if (!state.table) {
      var sel = document.getElementById('cart-table');
      if (sel) { sel.focus(); }
      toast('테이블 번호를 골라 주세요');
      return;
    }
    var now = Date.now();
    var order = buildOrder(state.cart, state.table, state.memo, now);
    order.no = nextOrderNo(now);
    order.store = STORE.id;

    saveLocalOrder(order);
    var sent = postToBridge(order);

    state.cart = []; state.memo = '';
    saveCart(); updateCartBar();
    renderReceipt(order, sent);
  }

  function renderReceipt(order, sent) {
    var body = '<div class="receipt">' +
      '<div class="done-mark" aria-hidden="true">✓</div>' +
      '<h3>주문이 접수되었습니다</h3>' +
      '<p class="meta">이 번호를 직원에게 보여 주세요</p>' +
      '<p class="no" aria-label="주문번호">' + esc(order.no) + '</p>' +
      '<p class="meta">' + esc(order.table) + '번 테이블 · ' + won(order.total) + '</p>' +
      '<ul>' + order.lines.map(function (l) {
        return '<li><span>' + l.qty + ' × ' + esc(l.name) + (l.opt ? '<br><small style="color:#5c4a3d">' + esc(l.opt) + '</small>' : '') + '</span>' +
          '<span>' + won(l.total) + '</span></li>';
      }).join('') + '</ul>' +
      (order.memo ? '<p class="meta" style="margin-top:10px">요청사항: ' + esc(order.memo) + '</p>' : '') +
      '<p class="paynote">' + esc(STORE.payNote) + '</p>' +
      (sent ? '<p class="meta" style="margin-top:8px">주문이 매장으로 전송되었습니다.</p>' :
        '<p class="meta" style="margin-top:8px">데모 모드: 이 주문은 이 기기의 브라우저에만 저장됩니다.</p>') +
      '</div>';
    openSheet('주문 완료', body, '<button class="primary" type="button" id="receipt-done">메뉴로 돌아가기</button>');
    document.getElementById('receipt-done').addEventListener('click', closeSheet);
  }

  sheetBody.addEventListener('click', function (e) {
    if (sheetMode === 'draft') draftClick(e);
    else if (sheetMode === 'cart') cartClick(e);
  });

  function initGuest() {
    document.getElementById('guest-view').hidden = false;
    document.title = STORE.name + ' · QR 메뉴';
    document.getElementById('store-name').textContent = STORE.name;
    document.getElementById('store-tagline').textContent = STORE.tagline;
    document.getElementById('store-hours').textContent = STORE.hours;
    document.getElementById('store-notice').textContent = STORE.notice;
    document.getElementById('foot-store').textContent = STORE.name;

    var logo = document.getElementById('store-logo');
    if (STORE.logoImage) {
      logo.innerHTML = '<img src="' + esc(STORE.logoImage) + '" alt="' + esc(STORE.name) + ' 로고">';
    } else {
      logo.textContent = STORE.logoText || STORE.name.slice(0, 2);
    }

    renderTabs();
    renderMenu();

    var params = new URLSearchParams(location.search);
    var t = params.get('t');
    if (t && STORE.tables.indexOf(String(t)) > -1) {
      state.table = String(t);
      state.fixedTable = true;
    }

    state.cart = read(LS_CART, []);
    if (!Array.isArray(state.cart)) state.cart = [];
    state.cart = state.cart.filter(function (l) { return l && MENU_BY_ID[l.id]; });
    updateCartBar();

    document.getElementById('menu').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-add]');
      if (!btn) return;
      var item = MENU_BY_ID[btn.dataset.add];
      if (!item) return;
      if (!(item.options || []).length) {
        addToCart(state.cart, item, {}, 1);
        saveCart(); updateCartBar();
        toast(item.name + ' 담았어요');
        return;
      }
      openItem(item);
    });

    document.getElementById('cat-tabs').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-jump]');
      if (!btn) return;
      var target = document.getElementById('cat-' + btn.dataset.jump);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    document.getElementById('cart-open').addEventListener('click', openCart);

    // 스크롤 위치에 따라 탭 표시
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          var key = en.target.dataset.cat;
          document.querySelectorAll('.tab').forEach(function (tab) {
            tab.setAttribute('aria-current', String(tab.dataset.jump === key));
          });
        });
      }, { rootMargin: '-72px 0px -60% 0px', threshold: 0 });
      document.querySelectorAll('.cat-section').forEach(function (s) { io.observe(s); });
    }
  }

  /* ================= 사장님 화면 ================= */
  var adminTimer = null;

  function renderOrders(orders, mode) {
    var box = document.getElementById('orders');
    if (!orders.length) {
      box.innerHTML = '<p class="empty">아직 주문이 없습니다.<br>' +
        (mode === 'bridge' ? '손님이 주문하면 여기에 표시됩니다.' : '이 브라우저에서 손님 화면으로 주문해 보세요.') + '</p>';
      return;
    }
    var now = Date.now();
    box.innerHTML = orders.map(function (o) {
      var fresh = now - o.ts < 3 * 60 * 1000;
      return '<article class="order' + (fresh ? ' is-new' : '') + '">' +
        '<div class="order-top">' +
          '<span class="table-badge">' + esc(o.table) + '번</span>' +
          '<span class="order-no">' + esc(o.no) + '</span>' +
          '<span class="order-time">' + timeText(o.ts) + (fresh ? ' · NEW' : '') + '</span>' +
        '</div>' +
        '<ul class="order-lines">' + o.lines.map(function (l) {
          return '<li><span><span class="cnt">' + l.qty + '</span>' + esc(l.name) +
            (l.opt ? '<span class="opt">' + esc(l.opt) + '</span>' : '') + '</span>' +
            '<span>' + won(l.total) + '</span></li>';
        }).join('') + '</ul>' +
        (o.memo ? '<div class="order-memo"><b>요청</b> ' + esc(o.memo) + '</div>' : '') +
        '<div class="order-total"><span>합계</span><span>' + won(o.total) + '</span></div>' +
        '</article>';
    }).join('');
  }

  function mergeOrders(local, remote) {
    var seen = Object.create(null);
    var all = [];
    (remote || []).concat(local || []).forEach(function (o) {
      if (!o || !o.no || seen[o.no]) return;
      seen[o.no] = true;
      all.push(o);
    });
    all.sort(function (a, b) { return b.ts - a.ts; });
    return all.slice(0, 80);
  }

  function refreshAdmin() {
    var local = localOrders();
    var mode = CONFIG.orderBridgeUrl ? 'bridge' : 'local';

    function paint(remote) {
      var merged = mergeOrders(local, remote || []);
      renderOrders(merged, mode);
      document.getElementById('admin-stamp').textContent = '마지막 갱신 ' + timeText(Date.now());
      if (mode === 'bridge') {
        document.getElementById('admin-mode').textContent = remote ? '구글시트 연결' : '시트 연결 실패 · 기기 저장분만';
        document.getElementById('admin-mode').classList.toggle('dev', !remote);
      }
    }

    if (mode === 'bridge') loadRemoteOrders(paint);
    else paint(null);
  }

  function initAdmin() {
    document.getElementById('admin-view').hidden = false;
    document.getElementById('admin-store').textContent = STORE.name;
    document.title = '주문 목록 · ' + STORE.name;

    var modeEl = document.getElementById('admin-mode');
    if (CONFIG.orderBridgeUrl) modeEl.textContent = '구글시트 연결';
    else { modeEl.textContent = '기기 저장(데모)'; modeEl.classList.add('dev'); }

    document.getElementById('admin-foot').innerHTML = CONFIG.orderBridgeUrl
      ? '주문은 Google Sheets에 한 줄씩 쌓이고, 이 화면이 30초마다 읽어 옵니다.<br>주문에는 테이블 번호와 메모만 있으며 손님 개인정보는 저장하지 않습니다.'
      : '지금은 데모 모드입니다. 주문은 <b>이 브라우저에만</b> 저장되며, 손님 폰에서 들어온 주문은 이 화면에 보이지 않습니다.<br>' +
        '여러 기기에서 함께 보려면 저장소의 <b>apps-script/README.md</b> 순서대로 구글시트를 연결하고 assets/data.js의 orderBridgeUrl을 채우면 됩니다.';

    refreshAdmin();
    document.getElementById('admin-refresh').addEventListener('click', function () {
      refreshAdmin();
      toast('새로고침했습니다');
    });

    clearInterval(adminTimer);
    adminTimer = setInterval(function () {
      if (document.visibilityState === 'visible') refreshAdmin();
    }, (CONFIG.refreshSeconds || 30) * 1000);

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') refreshAdmin();
    });
  }

  /* ================= 시작 ================= */
  function init() {
    var params = new URLSearchParams(location.search);
    if (params.has('admin')) {
      document.getElementById('guest-view').hidden = true;
      if (params.get('admin') === CONFIG.adminCode) {
        initAdmin();
      } else {
        document.getElementById('locked-view').hidden = false;
        document.title = '관리자 · ' + STORE.name;
      }
      return;
    }
    initGuest();
  }

  window.__QRM = {
    won: won, groupsOf: groupsOf, defaultOptions: defaultOptions, unitPrice: unitPrice,
    optionsText: optionsText, lineKey: lineKey, addToCart: addToCart,
    lineTotal: lineTotal, cartTotal: cartTotal, cartCount: cartCount, buildOrder: buildOrder,
    parseOrdersPayload: parseOrdersPayload, esc: esc, state: state,
    config: CONFIG, store: STORE, menu: MENU
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
