/* ============================================================
   건별 활동 보고 — 입력 폼 (외부 담당자용)
   ------------------------------------------------------------
   ★ 연결 방법 (한 번만)
   1) SETUP.md 를 보고 구글 시트 + Apps Script 웹앱을 만든다.
   2) 배포 후 나온 웹앱 URL(.../exec)을 아래 APPS_SCRIPT_URL 에 붙여넣는다.
      APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfy.../exec';
   3) 저장하고 페이지를 새로 고친다.
   ------------------------------------------------------------
   · 비밀번호(PIN)는 이 파일에 저장하지 않는다.
     입력한 PIN 을 Apps Script 로 보내 서버에서 확인한다(소스 보기로 노출되지 않음).
   · APPS_SCRIPT_URL 이 비어 있으면 '미리보기 모드'로 동작한다.
     폼을 써 보고 전송 흐름까지 확인할 수 있지만, 실제로 저장되지는 않는다.
   ============================================================ */

const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyfobrvvpO76BPLBkxVBvxNQdKRpJwMP-sbbiwrhAS1KqPqz4PsoWnpdmvGVKErzUhg/exec';

(function () {
  'use strict';

  /* ---------- 별표 1. 용역대금 기준표 (14개 항목 + 해당없음) ---------- */
  const ITEMS = {
    monthly:          { no: 1,  name: '월 기본관리',        unit: '월',      kind: 'count', amount: 800000, desc: '거래처·납품사 연락, 의견 조율, 진행상황 및 재고 확인' },
    'visit-capital':  { no: 2,  name: '수도권 방문',        unit: '건',      kind: 'count', amount: 150000, desc: '서울·인천·경기 지역 거래처 1곳 방문·미팅' },
    'trip-day':       { no: 3,  name: '비수도권 당일',      unit: '일',      kind: 'count', amount: 250000, desc: '비수도권 거래처 출장 (숙박 없음)' },
    'trip-stay':      { no: 4,  name: '비수도권 숙박',      unit: '출장',    kind: 'count', amount: 400000, desc: '숙박이 필요한 비수도권 출장' },
    'trip-extra':     { no: 5,  name: '동일 출장 추가',     unit: '거래처',  kind: 'count', amount: 100000, desc: '같은 출장에서 두 번째 이후 거래처 방문' },
    handoff:          { no: 6,  name: '샘플·물품 전달',     unit: '건',      kind: 'count', amount: 70000,  desc: '상담·협의 없이 단순 전달만 수행' },
    'pre-req':        { no: 7,  name: '사전 요구사항',      unit: '프로젝트', kind: 'count', amount: 200000, desc: '견적 전 수량·사양·납기 등 요구사항 확인' },
    quote:            { no: 8,  name: '견적·조건 협의',     unit: '프로젝트', kind: 'count', amount: 300000, desc: '견적 전달 및 가격·조건 협의 지원' },
    contract:         { no: 9,  name: '계약 성사 지원',     unit: '프로젝트', kind: 'count', amount: 300000, desc: '계약서류·일정·최종 조건 조율' },
    purchase:         { no: 10, name: '매입·발주 조율',     unit: '프로젝트', kind: 'count', amount: 400000, desc: '상품 사입·발주·재고·생산일정 조율' },
    'delivery-coord': { no: 11, name: '납품 조율',          unit: '프로젝트', kind: 'count', amount: 300000, desc: '납품일정·검수·인수확인 조율' },
    'onsite-delivery':{ no: 12, name: '현장 납품 지원',     unit: '일',      kind: 'count', amount: 200000, desc: '현장에서 실제 납품·검수·배부 등을 지원' },
    aftercare:        { no: 13, name: '정산·사후관리',      unit: '프로젝트', kind: 'count', amount: 200000, desc: '대금정산, 교환·반품·애프터케어 조율' },
    incentive:        { no: 14, name: '성과 인센티브',      unit: '확정이익의 3%', kind: 'rate', rate: 0.03, desc: '확정이익 기준 3%' },
    none:             { no: 0,  name: '해당없음 (월 기본관리 포함)', unit: '', kind: 'none', amount: 0, desc: '월 기본관리 범위에 포함되는 활동 — 추가 용역대금 없음' }
  };

  /* 드롭다운에 보여 줄 순서·묶음 (값은 위 ITEMS 의 키) */
  const ITEM_GROUPS = [
    { label: '월 고정 · 방문·출장', ids: ['monthly', 'visit-capital', 'trip-day', 'trip-stay', 'trip-extra', 'handoff'] },
    { label: '프로젝트 단계', ids: ['pre-req', 'quote', 'contract', 'purchase', 'delivery-coord'] },
    { label: '현장 · 정산', ids: ['onsite-delivery', 'aftercare'] },
    { label: '성과', ids: ['incentive'] },
    { label: '기타', ids: ['none'] }
  ];

  /* 같은 활동에 두 항목이 겹칠 때 띄우는 안내 (수도권 방문 + 프로젝트 단계) */
  const OVERLAP_PRIMARY = ['visit-capital'];
  const OVERLAP_WITH = ['pre-req', 'quote', 'contract', 'purchase', 'delivery-coord', 'aftercare'];
  const MAX_ITEMS = 6;

  const PIN_KEY = 'activity-report:pin';
  const CONNECTED = /^https:\/\/script\.google(usercontent)?\.com\/macros\/s\/.+\/exec/.test(String(APPS_SCRIPT_URL).trim());

  /* ---------- 짧은 도우미 ---------- */
  const $ = (id) => document.getElementById(id);
  const nf = new Intl.NumberFormat('ko-KR');

  function won(n) { return nf.format(Math.max(0, Math.round(n || 0))) + '원'; }
  function digits(v) { return String(v == null ? '' : v).replace(/[^0-9]/g, ''); }
  function pad2(n) { return String(n).padStart(2, '0'); }

  function todayValue() {
    const d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function todayKorean() {
    const d = new Date();
    return d.getFullYear() + '년 ' + d.getMonth() + 1 + '월 ' + d.getDate() + '일';
  }

  /* ---------- 상태 ---------- */
  let rowSeq = 0;

  const state = {
    pin: '',
    channel: '',
    /* 용역료 항목 — 한 줄이 항목 1개. 첫 줄은 늘 하나 두고 '+'로 늘린다 */
    rows: [newRow('')],
    sending: false
  };

  const dom = {
    gate: $('gate'),
    gateForm: $('gateForm'),
    pinInput: $('pinInput'),
    gateError: $('gateError'),
    gateNote: $('gateNote'),
    form: $('reportForm'),
    fDate: $('fDate'),
    fClient: $('fClient'),
    channelChips: $('channelChips'),
    fChannelEtc: $('fChannelEtc'),
    fPurpose: $('fPurpose'),
    fContent: $('fContent'),
    contentCount: $('contentCount'),
    fResult: $('fResult'),
    itemRows: $('itemRows'),
    addItemBtn: $('addItemBtn'),
    itemWarn: $('itemWarn'),
    amountBox: $('amountBox'),
    amountValue: $('amountValue'),
    fExpense: $('fExpense'),
    fProof: $('fProof'),
    formError: $('formError'),
    submitBtn: $('submitBtn'),
    resetBtn: $('resetBtn'),
    done: $('done'),
    doneText: $('doneText'),
    doneSummary: $('doneSummary'),
    againBtn: $('againBtn'),
    toast: $('toast')
  };

  /* ---------- 토스트 ---------- */
  let toastTimer = 0;
  function toast(message) {
    if (!dom.toast) return;
    dom.toast.textContent = message;
    dom.toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { dom.toast.hidden = true; }, 2600);
  }

  function showError(message) {
    if (!dom.formError) return;
    dom.formError.textContent = message;
    dom.formError.hidden = false;
    dom.formError.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function clearError() {
    if (dom.formError) dom.formError.hidden = true;
  }

  /* ---------- 박스 전환 ---------- */
  function showGate() {
    if (dom.gate) dom.gate.hidden = false;
    if (dom.form) dom.form.hidden = true;
    if (dom.done) dom.done.hidden = true;
  }

  function showForm() {
    if (dom.gate) dom.gate.hidden = true;
    if (dom.form) dom.form.hidden = false;
    if (dom.done) dom.done.hidden = true;
  }

  function showDone() {
    if (dom.gate) dom.gate.hidden = true;
    if (dom.form) dom.form.hidden = true;
    if (dom.done) dom.done.hidden = false;
  }

  /* ---------- 입장 비밀번호 ---------- */

  function gateErrorMessage(text) {
    if (!dom.gateError) return;
    dom.gateError.textContent = text || '';
    dom.gateError.hidden = !text;
  }

  async function checkPin(pin) {
    if (!CONNECTED) return { ok: true, preview: true };
    try {
      const url = APPS_SCRIPT_URL.trim() + '?mode=check&pin=' + encodeURIComponent(pin) + '&t=' + Date.now();
      const res = await fetch(url, { method: 'GET', cache: 'no-store' });
      if (!res.ok) return { ok: false, error: '연결에 실패했어요. 잠시 뒤 다시 시도해 주세요. (' + res.status + ')' };
      const data = await res.json();
      if (data && data.ok) return { ok: true };
      if (data && data.error) return { ok: false, error: data.error };
      return { ok: false, error: '확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.' };
    } catch (err) {
      return { ok: false, error: '연결에 실패했어요. 인터넷 연결과 설정을 확인해 주세요.' };
    }
  }

  async function submitGate(event) {
    event.preventDefault();
    const pin = digits(dom.pinInput.value);
    gateErrorMessage('');

    if (pin.length < 4) {
      gateErrorMessage('비밀번호는 4자리 이상이에요.');
      dom.pinInput.focus();
      return;
    }

    const button = dom.gateForm.querySelector('button[type="submit"]');
    if (button) button.disabled = true;

    const result = await checkPin(pin);

    if (button) button.disabled = false;

    if (!result.ok) {
      gateErrorMessage(result.error || '비밀번호가 맞지 않습니다.');
      dom.pinInput.select();
      return;
    }

    state.pin = pin;
    try { sessionStorage.setItem(PIN_KEY, pin); } catch (err) { /* 저장이 막힌 브라우저는 그냥 넘어간다 */ }

    showForm();
    if (result.preview) toast('미리보기로 열었어요 · 실제 저장은 되지 않아요');
    else toast('확인했어요. 아래에 활동을 적어 주세요.');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  /* ---------- 장소 / 방식 ---------- */

  function setChannel(value) {
    state.channel = value;
    const chips = dom.channelChips ? dom.channelChips.querySelectorAll('.chip') : [];
    Array.prototype.forEach.call(chips, (chip) => {
      const input = chip.querySelector('input');
      chip.classList.toggle('is-on', !!input && input.checked);
    });
    if (dom.fChannelEtc) {
      const direct = value === '직접입력';
      dom.fChannelEtc.hidden = !direct;
      if (direct) dom.fChannelEtc.focus();
    }
  }

  function readChannel() {
    if (state.channel === '직접입력') return (dom.fChannelEtc.value || '').trim();
    return state.channel;
  }

  /* ---------- 용역료 항목 / 금액 ---------- */

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function num(value) {
    const n = Number(digits(value));
    return Number.isFinite(n) ? n : 0;
  }

  function itemAmount(item, qty) {
    if (!item) return 0;
    if (item.kind === 'rate') return Math.floor(num(qty) * item.rate);
    if (item.kind === 'none') return 0;
    return Math.round(item.amount * num(qty));
  }

  function newRow(itemId, qty) {
    rowSeq += 1;
    return {
      key: 'r' + rowSeq,
      itemId: itemId || '',
      qty: qty === undefined || qty === null ? '' : String(qty)
    };
  }

  function rowByKey(key) {
    for (let i = 0; i < state.rows.length; i++) {
      if (state.rows[i].key === key) return state.rows[i];
    }
    return null;
  }

  function rowItem(row) {
    return row && ITEMS[row.itemId] ? ITEMS[row.itemId] : null;
  }

  function rowQty(row) {
    const item = rowItem(row);
    if (!item || item.kind === 'none') return 0;
    return num(row.qty);
  }

  function rowAmount(row) {
    const item = rowItem(row);
    return item ? itemAmount(item, rowQty(row)) : 0;
  }

  function totalAmount() {
    let sum = 0;
    state.rows.forEach((row) => { sum += rowAmount(row); });
    return sum;
  }

  function itemLabel(id) {
    const item = ITEMS[id];
    if (!item) return '';
    if (id === 'incentive') return item.no + '. ' + item.name + ' (확정이익의 3%)';
    if (!item.no) return item.name;
    return item.no + '. ' + item.name;
  }

  function buildItemSelect(value) {
    const select = el('select', 'input input--select item__select');
    const empty = el('option', null, '선택해 주세요');
    empty.value = '';
    select.appendChild(empty);

    ITEM_GROUPS.forEach((group) => {
      const optgroup = document.createElement('optgroup');
      optgroup.label = group.label;
      group.ids.forEach((id) => {
        if (!ITEMS[id]) return;
        const option = el('option', null, itemLabel(id));
        option.value = id;
        optgroup.appendChild(option);
      });
      select.appendChild(optgroup);
    });

    select.value = value || '';
    return select;
  }

  function buildItemRow(row, index) {
    const item = rowItem(row);
    const wrap = el('div', 'item' + (item ? ' is-on' : ''));
    wrap.dataset.key = row.key;

    const top = el('div', 'item__top');
    const select = buildItemSelect(row.itemId);
    select.setAttribute('aria-label', '용역료 항목 ' + (index + 1));
    select.addEventListener('change', () => onSelectItem(row.key, select.value));
    top.appendChild(select);

    if (state.rows.length > 1) {
      const remove = el('button', 'item__remove', '✕');
      remove.type = 'button';
      remove.setAttribute('aria-label', '용역료 항목 ' + (index + 1) + ' 삭제');
      remove.addEventListener('click', () => removeItem(row.key));
      top.appendChild(remove);
    }
    wrap.appendChild(top);

    if (!item) {
      wrap.appendChild(el('p', 'item__empty', '항목을 고르면 단가와 입력할 값이 표시돼요.'));
      return wrap;
    }

    if (item.kind === 'none') {
      const note = el('p', 'hint item__hint');
      note.innerHTML = '<b>월 기본관리 범위에 포함되는 활동</b>이에요. 추가 용역대금은 없고, 활동 기록만 남습니다.';
      wrap.appendChild(note);
      wrap.appendChild(el('p', 'item__none', '0원'));
      return wrap;
    }

    const hint = el('p', 'hint item__hint');
    hint.innerHTML = item.kind === 'rate'
      ? '단가 <b>확정이익의 3%</b> · ' + item.desc
      : '단가 <b>' + won(item.amount) + ' / ' + item.unit + '</b> · ' + item.desc;
    wrap.appendChild(hint);

    const calc = el('div', 'item__calc');
    const inputId = 'qty-' + row.key;
    const label = el('label', 'item__qty-label', item.kind === 'rate' ? '확정이익' : '수량 (' + item.unit + ')');
    label.setAttribute('for', inputId);
    calc.appendChild(label);

    const input = el('input', 'input input--qty item__qty');
    input.id = inputId;
    input.type = 'text';
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
    input.placeholder = item.kind === 'rate' ? '예) 5000000' : '0';
    input.value = row.qty === '' ? '' : (item.kind === 'rate' ? nf.format(num(row.qty)) : String(num(row.qty)));
    input.addEventListener('input', () => {
      if (item.kind === 'rate') {
        const raw = digits(input.value).slice(0, 12);
        row.qty = raw;
        input.value = raw ? nf.format(Number(raw)) : '';
      } else {
        const raw = digits(input.value).slice(0, 3);
        row.qty = raw;
        if (input.value !== raw) input.value = raw;
      }
      if (dom.amountValue) dom.amountValue.textContent = won(totalAmount());
      updateRowSub(row.key);
    });
    input.addEventListener('blur', () => {
      if (item.kind !== 'rate') return;
      const value = num(row.qty);
      input.value = value ? nf.format(value) : '';
    });
    calc.appendChild(input);
    calc.appendChild(el('span', 'qty__unit', item.kind === 'rate' ? '원' : item.unit));

    const sub = el('span', 'item__sub');
    sub.dataset.sub = row.key;
    calc.appendChild(sub);
    wrap.appendChild(calc);

    return wrap;
  }

  function renderItems() {
    if (!dom.itemRows) return;
    dom.itemRows.innerHTML = '';
    state.rows.forEach((row, index) => {
      dom.itemRows.appendChild(buildItemRow(row, index));
    });
    syncTotals();
  }

  function updateRowSub(key) {
    const row = rowByKey(key);
    if (!row || !dom.itemRows) return;
    const node = dom.itemRows.querySelector('[data-sub="' + key + '"]');
    if (!node) return;
    const item = rowItem(row);
    if (!item) { node.textContent = ''; return; }
    const amount = rowAmount(row);
    node.textContent = won(amount);
    node.classList.toggle('is-zero', amount === 0);
  }

  function syncTotals() {
    const has = state.rows.some((row) => !!rowItem(row));
    if (dom.amountBox) dom.amountBox.hidden = !has;
    if (dom.amountValue) dom.amountValue.textContent = won(totalAmount());
    state.rows.forEach((row) => updateRowSub(row.key));
    syncOverlapHint();
  }

  /* 수도권 방문 + 프로젝트 단계가 함께 찍히면 부드럽게 한 번 안내한다 */
  function syncOverlapHint() {
    if (!dom.itemWarn) return;
    const ids = state.rows.map((row) => row.itemId).filter(Boolean);
    const hit = OVERLAP_PRIMARY.some((id) => ids.indexOf(id) >= 0)
      && OVERLAP_WITH.some((id) => ids.indexOf(id) >= 0);

    if (!hit) {
      dom.itemWarn.hidden = true;
      dom.itemWarn.classList.remove('is-in');
      return;
    }
    if (dom.itemWarn.hidden) {
      dom.itemWarn.hidden = false;
      dom.itemWarn.classList.remove('is-in');
      void dom.itemWarn.offsetWidth;   /* 애니메이션을 새로 시작시킨다 */
      dom.itemWarn.classList.add('is-in');
    }
  }

  function removeRowSilently(key) {
    for (let i = 0; i < state.rows.length; i++) {
      if (state.rows[i].key === key) { state.rows.splice(i, 1); return; }
    }
  }

  function removeItem(key) {
    if (state.rows.length <= 1) return;
    removeRowSilently(key);
    renderItems();
  }

  function addItem() {
    if (state.rows.length >= MAX_ITEMS) {
      toast('한 보고에는 항목을 ' + MAX_ITEMS + '개까지 넣을 수 있어요');
      return;
    }
    const row = newRow('');
    state.rows.push(row);
    renderItems();

    const select = dom.itemRows ? dom.itemRows.querySelector('[data-key="' + row.key + '"] select') : null;
    if (select) {
      select.focus();
      if (select.scrollIntoView) select.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function onSelectItem(key, id) {
    const row = rowByKey(key);
    if (!row) return;

    /* 이미 넣은 항목을 또 고르면 수량을 합쳐 한 줄로 정리한다 */
    if (id) {
      for (let i = 0; i < state.rows.length; i++) {
        const other = state.rows[i];
        if (other.key === key || other.itemId !== id) continue;
        const before = rowQty(other);
        const merged = before + rowQty(row);
        other.qty = String(merged);
        removeRowSilently(key);
        renderItems();
        toast(merged > before
          ? '이미 넣은 항목이에요 · 수량을 한 줄로 합쳤어요'
          : '이미 넣은 항목이에요 · 위 줄에서 수량을 고쳐 주세요');
        return;
      }
    }

    row.itemId = id;
    const item = ITEMS[id] || null;
    row.qty = item && item.kind === 'count' ? '1' : '';
    renderItems();

    const input = dom.itemRows ? dom.itemRows.querySelector('[data-key="' + key + '"] .item__qty') : null;
    if (input) input.focus();
  }

  /* ---------- 전송 ---------- */

  /* 고른 항목들 — '해당없음'만 있으면 그것 하나, 다른 항목이 있으면 '해당없음'은 빠진다 */
  function payloadItems() {
    const list = [];
    state.rows.forEach((row) => {
      const item = rowItem(row);
      if (!item) return;
      list.push({ id: row.itemId, item: item, qty: rowQty(row), amount: rowAmount(row) });
    });
    const real = list.filter((entry) => entry.item.kind !== 'none');
    return real.length ? real : list;
  }

  /* 두 항목 이상일 때 항목명 칸에 들어가는 한 줄 요약 — 예) 수도권 방문(1), 계약 성사 지원(1) */
  function itemNameText(entry) {
    const item = entry.item;
    if (item.kind === 'none') return item.name;
    if (item.kind === 'rate') return item.name + '(확정이익 ' + nf.format(entry.qty) + ')';
    return item.name + '(' + entry.qty + ')';
  }

  function buildPayload() {
    const entries = payloadItems();
    const single = entries.length <= 1;
    const first = entries[0] || null;
    let total = 0;
    entries.forEach((entry) => { total += entry.amount; });

    return {
      pin: state.pin,
      date: dom.fDate.value || '',
      client: (dom.fClient.value || '').trim(),
      channel: readChannel(),
      purpose: (dom.fPurpose.value || '').trim(),
      content: (dom.fContent.value || '').trim(),
      result: (dom.fResult.value || '').trim(),
      /* 항목 1개면 지금까지와 똑같은 형식 그대로.
         두 항목 이상이면 시트의 한 칸에 담기도록 ID는 쉼표로 잇고,
         수량은 항목명 뒤에 (수량)으로 붙여 오피스가 그대로 읽을 수 있게 한다. */
      itemId: entries.map((entry) => entry.id).join(','),
      itemName: single && first ? first.item.name : entries.map(itemNameText).join(', '),
      qty: single && first && first.item.kind !== 'none' ? first.qty : '',
      amount: total,
      expense: num(dom.fExpense.value),
      proof: (dom.fProof.value || '').trim()
    };
  }

  function validate(payload) {
    if (!payload.date) return '1. 일자를 골라 주세요.';
    if (!payload.client) return '2. 거래처 / 담당자를 적어 주세요.';
    if (!payload.channel) return '3. 장소 / 방식을 골라 주세요.';
    if (payload.channel === '직접입력') return '3. 어떤 방식이었는지 적어 주세요.';
    if (!payload.purpose) return '4. 활동 목적을 적어 주세요.';
    if (!payload.content) return '5. 수행 내용을 적어 주세요.';

    const entries = payloadItems();
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (entry.item.kind === 'rate' && !entry.qty) {
        return '7. ' + entry.item.name + ' 확정이익 금액을 적어 주세요.';
      }
      if (entry.item.kind === 'count' && !entry.qty) {
        return '7. ' + entry.item.name + ' 수량을 1 이상으로 적어 주세요.';
      }
    }
    return '';
  }

  async function send(payload) {
    if (!CONNECTED) {
      await new Promise((resolve) => window.setTimeout(resolve, 520));
      return { ok: true, preview: true };
    }
    const res = await fetch(APPS_SCRIPT_URL.trim(), {
      method: 'POST',
      cache: 'no-store',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) return { ok: false, error: '전송에 실패했어요. 잠시 뒤 다시 시도해 주세요. (' + res.status + ')' };
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch (err) {
      return { ok: false, error: '서버 응답을 읽지 못했어요. SETUP.md 의 배포 설정을 확인해 주세요.' };
    }
  }

  function renderDone(payload, preview) {
    const rows = [
      ['일자', payload.date],
      ['거래처 / 담당자', payload.client],
      ['장소 / 방식', payload.channel],
      ['활동 목적', payload.purpose],
      ['용역료 항목', payload.itemName || '—'],
      ['예상 용역대금', won(payload.amount)],
      ['승인 실비', won(payload.expense)]
    ];

    dom.doneSummary.innerHTML = '';
    rows.forEach((row) => {
      const wrap = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = row[0];
      dd.textContent = row[1] || '—';
      wrap.appendChild(dt);
      wrap.appendChild(dd);
      dom.doneSummary.appendChild(wrap);
    });

    dom.doneText.textContent = preview
      ? '미리보기예요 · 아직 구글 시트에 연결되지 않아 저장되지 않았습니다.'
      : '확인 후 정산에 반영하겠습니다.';
    showDone();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function submitReport(event) {
    event.preventDefault();
    if (state.sending) return;
    clearError();

    const payload = buildPayload();
    const problem = validate(payload);
    if (problem) {
      showError(problem);
      return;
    }

    state.sending = true;
    dom.submitBtn.disabled = true;
    dom.submitBtn.textContent = '보내는 중…';

    try {
      const result = await send(payload);
      if (result && result.ok) {
        renderDone(payload, result.preview);
      } else {
        showError((result && result.error) || '보내지 못했어요. 잠시 뒤 다시 시도해 주세요.');
        if (result && result.error && /비밀번호/.test(result.error)) {
          state.pin = '';
          try { sessionStorage.removeItem(PIN_KEY); } catch (err) { /* 무시 */ }
          dom.pinInput.value = '';
          showGate();
          gateErrorMessage('비밀번호가 맞지 않습니다. 다시 입력해 주세요.');
        }
      }
    } catch (err) {
      showError('전송 중 문제가 생겼어요. 인터넷 연결을 확인하고 다시 시도해 주세요.');
    } finally {
      state.sending = false;
      dom.submitBtn.disabled = false;
      dom.submitBtn.textContent = '보고 보내기';
    }
  }

  /* ---------- 폼 초기화 ---------- */

  function clearForm(keepDate) {
    if (!keepDate) dom.fDate.value = todayValue();
    dom.fClient.value = '';
    dom.fPurpose.value = '';
    dom.fContent.value = '';
    dom.fResult.value = '';
    dom.fExpense.value = '';
    dom.fProof.value = '';
    dom.fChannelEtc.value = '';
    dom.fChannelEtc.hidden = true;
    state.rows = [newRow('')];
    state.channel = '';
    const radios = dom.channelChips ? dom.channelChips.querySelectorAll('input[type="radio"]') : [];
    Array.prototype.forEach.call(radios, (radio) => { radio.checked = false; });
    setChannel('');
    renderItems();
    dom.contentCount.textContent = '0 / 1000';
    clearError();
    if (dom.done) dom.done.hidden = true;
  }

  /* ---------- 이벤트 ---------- */

  function bind() {
    if (dom.gateForm) dom.gateForm.addEventListener('submit', submitGate);

    if (dom.pinInput) {
      dom.pinInput.addEventListener('input', () => {
        const raw = digits(dom.pinInput.value).slice(0, 6);
        if (dom.pinInput.value !== raw) dom.pinInput.value = raw;
        gateErrorMessage('');
      });
    }

    if (dom.channelChips) {
      dom.channelChips.addEventListener('change', (event) => {
        const input = event.target.closest('input[type="radio"]');
        if (input) setChannel(input.value);
      });
    }

    if (dom.addItemBtn) dom.addItemBtn.addEventListener('click', addItem);

    if (dom.fContent) {
      dom.fContent.addEventListener('input', () => {
        dom.contentCount.textContent = dom.fContent.value.length + ' / 1000';
      });
    }

    if (dom.fExpense) {
      dom.fExpense.addEventListener('focus', () => { dom.fExpense.value = digits(dom.fExpense.value); });
      dom.fExpense.addEventListener('input', () => {
        const raw = digits(dom.fExpense.value).slice(0, 10);
        if (dom.fExpense.value !== raw) dom.fExpense.value = raw;
      });
      dom.fExpense.addEventListener('blur', () => {
        const v = num(dom.fExpense.value);
        dom.fExpense.value = v ? nf.format(v) : '';
      });
    }

    if (dom.form) dom.form.addEventListener('submit', submitReport);

    if (dom.resetBtn) {
      dom.resetBtn.addEventListener('click', () => {
        clearForm(false);
        toast('새 보고를 쓸 수 있게 비웠어요');
        dom.fClient.focus();
      });
    }

    if (dom.againBtn) {
      dom.againBtn.addEventListener('click', () => {
        clearForm(true);
        showForm();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        dom.fClient.focus();
      });
    }
  }

  /* ---------- 시작 ---------- */

  function init() {
    dom.fDate.value = todayValue();
    setChannel('');
    renderItems();
    bind();

    if (CONNECTED) {
      let saved = '';
      try { saved = sessionStorage.getItem(PIN_KEY) || ''; } catch (err) { saved = ''; }
      if (saved) {
        state.pin = saved;
        showForm();
      } else {
        showGate();
        dom.pinInput.focus();
      }
    } else {
      /* 미연결 — 폼 미리보기 모드 */
      if (dom.gateNote) {
        dom.gateNote.hidden = false;
        dom.gateNote.innerHTML = '아직 구글 시트와 연결되지 않았어요. <b>미리보기 모드</b>라서 아무 숫자 4자리(예: 0000)를 넣으면 폼을 써 볼 수 있어요. 연결 방법은 <b>SETUP.md</b> 참고.';
      }
      showGate();
      dom.pinInput.focus();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
