/**
 * ระบบยืม-คืนอุปกรณ์ (EQPT) — Backend บน Google Sheets
 *
 * วิธีติดตั้ง (ดูรายละเอียดใน README.md):
 * 1) สร้าง Google Sheet ใหม่ > Extensions > Apps Script > วางโค้ดนี้แทนทั้งหมด > Save
 * 2) เลือกฟังก์ชัน setup แล้วกด Run (อนุญาตสิทธิ์ครั้งแรก) — ระบบจะสร้างชีตและหัวคอลัมน์ให้
 * 3) วางข้อมูลอุปกรณ์จริงลงชีต "Items" ตั้งแต่แถวที่ 2 (คอลัมน์ตรงกับไฟล์ Import_Equipment)
 * 4) Deploy > New deployment > Web app > Execute as: Me, Who has access: Anyone > Deploy
 * 5) คัดลอก URL ที่ลงท้ายด้วย /exec ไปวางในหน้า "โครงสร้างระบบ" ของแอป
 */

const SHEETS = {
  Items: ['รหัส', 'หมวดทรัพย์สิน', 'เลขที่ทรัพย์สิน', 'ชื่อทรัพย์สิน/รุ่น', 'ประเภทพลังงาน', 'จำนวน', 'สถานะ', 'สภาพ', 'วันที่ได้มา'],
  Loans: ['id', 'เลขที่เอกสาร', 'วันที่ยืม', 'กำหนดคืน', 'ชื่อ-สกุล', 'หน่วยงาน', 'ตำแหน่ง', 'เบอร์ติดต่อ', 'เลขที่ใบงานแจ้งซ่อม', 'วัตถุประสงค์', 'ผู้ส่งมอบ',
          'ผู้ส่งคืน', 'หน่วยงานผู้ส่งคืน', 'วันที่คืน', 'เวลาคืน', 'ผู้รับคืน', 'หมายเหตุการคืน'],
  LoanLines: ['loan_id', 'เลขที่ทรัพย์สิน', 'จำนวน', 'สภาพตอนคืน', 'รายละเอียดชำรุด/สูญหาย'],
  Damages: ['id', 'เลขที่ทรัพย์สิน', 'loan_id', 'ประเภท', 'รายละเอียด', 'วันที่แจ้ง', 'ผู้รับคืน', 'สถานะ', 'วันที่ปิดรายการ'],
  Meta: ['key', 'value']
};

function setup() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(SHEETS).forEach(name => {
    const sh = ss.getSheetByName(name) || ss.insertSheet(name);
    const h = SHEETS[name];
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#0b1220').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.getRange(2, 1, sh.getMaxRows() - 1, h.length).setNumberFormat('@');
  });
  if (!getMeta_('version')) setMeta_('version', '0');
  if (!getMeta_('seq')) setMeta_('seq', '{}');
}

/* ---------------- Web app ---------------- */
function doGet() {
  try { return json_({ ok: true, state: readState_() }); }
  catch (err) { return json_({ ok: false, error: String(err) }); }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const req = JSON.parse(e.postData.contents || '{}');
    if (req.action !== 'save' || !req.state) return json_({ ok: false, error: 'bad request' });
    const cur = Number(getMeta_('version') || 0);
    if (!req.force && Number(req.base || 0) !== cur) return json_({ ok: false, conflict: true, state: readState_() });
    writeState_(req.state);
    const v = cur + 1;
    setMeta_('version', String(v));
    return json_({ ok: true, version: v });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/* ---------------- read ---------------- */
function readState_() {
  const items = rows_('Items').filter(r => r[2] !== '' && r[2] != null).map((r, i) => {
    const asset = String(r[2]).trim();
    return {
      id: 'a' + asset, no: r[0] === '' ? i + 1 : Number(r[0]) || r[0], cat: str_(r[1]), asset: asset, name: str_(r[3]),
      energy: str_(r[4]) || 'ไม่ต้องใช้พลังงาน', qty: Number(r[5]) || 1, status: str_(r[6]) || 'พร้อมให้ยืม',
      cond: str_(r[7]) || 'พร้อมใช้', acq: iso_(r[8])
    };
  });
  const lines = {};
  rows_('LoanLines').forEach(r => {
    if (!r[0]) return;
    (lines[r[0]] = lines[r[0]] || []).push({ item: 'a' + String(r[1]).trim(), qty: Number(r[2]) || 1, note: '', cond: str_(r[3]), detail: str_(r[4]) || undefined });
  });
  const loans = rows_('Loans').filter(r => r[0]).map(r => ({
    id: str_(r[0]), no: str_(r[1]), date: iso_(r[2]), due: iso_(r[3]), name: str_(r[4]), dept: str_(r[5]), pos: str_(r[6]), tel: str_(r[7]),
    wo: str_(r[8]), purpose: str_(r[9]), staff: str_(r[10]), lines: lines[r[0]] || [],
    ret: iso_(r[13]) ? { name: str_(r[11]), dept: str_(r[12]), date: iso_(r[13]), time: time_(r[14]), staff: str_(r[15]), note: str_(r[16]) } : null
  }));
  const dmg = rows_('Damages').filter(r => r[0]).map(r => ({
    id: str_(r[0]), item: 'a' + String(r[1]).trim(), loan: str_(r[2]), type: str_(r[3]), detail: str_(r[4]), date: iso_(r[5]),
    by: str_(r[6]), status: str_(r[7]), done: iso_(r[8]) || undefined
  }));
  let seq = {};
  try { seq = JSON.parse(getMeta_('seq') || '{}'); } catch (e) {}
  return { sample: false, updated: 0, version: Number(getMeta_('version') || 0), seq: seq, items: items, loans: loans, dmg: dmg };
}

/* ---------------- write ---------------- */
function writeState_(S) {
  const asset = {};
  (S.items || []).forEach(i => asset[i.id] = i.asset);
  const A = id => asset[id] || String(id || '').replace(/^a/, '').replace(/_.*/, '');
  put_('Items', (S.items || []).map(i => [i.no, i.cat, i.asset, i.name, i.energy, i.qty, i.status, i.cond, i.acq || '']));
  put_('Loans', (S.loans || []).map(l => {
    const r = l.ret || {};
    return [l.id, l.no, l.date, l.due, l.name, l.dept, l.pos, l.tel, l.wo || '', l.purpose, l.staff,
            r.name || '', r.dept || '', r.date || '', r.time || '', r.staff || '', r.note || ''];
  }));
  const ll = [];
  (S.loans || []).forEach(l => (l.lines || []).forEach(x => ll.push([l.id, A(x.item), x.qty, x.cond || '', x.detail || ''])));
  put_('LoanLines', ll);
  put_('Damages', (S.dmg || []).map(d => [d.id, A(d.item), d.loan, d.type, d.detail || '', d.date || '', d.by || '', d.status, d.done || '']));
  setMeta_('seq', JSON.stringify(S.seq || {}));
}

/* ---------------- helpers ---------------- */
function sheet_(name) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) throw new Error('ไม่พบชีต ' + name + ' — กรุณารันฟังก์ชัน setup ก่อน');
  return sh;
}
function rows_(name) {
  const sh = sheet_(name), n = sh.getLastRow() - 1, w = SHEETS[name].length;
  return n > 0 ? sh.getRange(2, 1, n, w).getValues() : [];
}
function put_(name, data) {
  const sh = sheet_(name), w = SHEETS[name].length, last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, w).clearContent();
  if (data.length) sh.getRange(2, 1, data.length, w).setNumberFormat('@').setValues(data.map(r => r.map(v => v == null ? '' : String(v))));
}
function getMeta_(key) {
  const r = rows_('Meta').find(x => x[0] === key);
  return r ? String(r[1]) : '';
}
function setMeta_(key, value) {
  const sh = sheet_('Meta'), data = rows_('Meta'), i = data.findIndex(x => x[0] === key);
  if (i >= 0) sh.getRange(i + 2, 2).setNumberFormat('@').setValue(value);
  else sh.appendRow([key, value]);
}
function str_(v) { return v == null ? '' : String(v).trim(); }
function pad_(n) { return (n < 10 ? '0' : '') + n; }
/** รองรับ Date, 2023-09-21, 16.08.2010, 2023.09.21., 14/12/2569 (พ.ศ.) */
function iso_(v) {
  if (v === '' || v == null) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') return v.getFullYear() + '-' + pad_(v.getMonth() + 1) + '-' + pad_(v.getDate());
  const s = String(v).trim().replace(/\.$/, '');
  let m = s.match(/^(\d{4})[-.\/](\d{1,2})[-.\/](\d{1,2})$/);
  if (m) { let y = +m[1]; if (y > 2400) y -= 543; return y + '-' + pad_(+m[2]) + '-' + pad_(+m[3]); }
  m = s.match(/^(\d{1,2})[-.\/](\d{1,2})[-.\/](\d{4})$/);
  if (m) { let y = +m[3]; if (y > 2400) y -= 543; return y + '-' + pad_(+m[2]) + '-' + pad_(+m[1]); }
  return s;
}
function time_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return pad_(v.getHours()) + ':' + pad_(v.getMinutes());
  return str_(v);
}
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
