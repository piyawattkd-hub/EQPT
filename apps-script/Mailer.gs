/**
 * DAD-IMBOQ-EQIP — ตัวส่งอีเมลแจ้งเตือนของระบบยืม-คืนอุปกรณ์
 * ส่งจาก Gmail ของบัญชีที่ติดตั้งสคริปต์นี้ ทุกฉบับอยู่ใน Sent และติดป้ายกำกับ "DAD-IMBOQ-EQIP"
 *
 * ความปลอดภัย: ทุกคำขอต้องแนบ Firebase ID token ของผู้ที่ล็อกอินอยู่ สคริปต์ตรวจ token กับ Google ทุกครั้ง
 *  - welcome : ผู้เรียกต้องเป็นผู้ดูแลระบบ และอีเมลปลายทางต้องอยู่ในรายชื่อผู้ใช้ (roles) จริง
 *  - request : แจ้งผู้ดูแลเมื่อมีคนนอกรายชื่อพยายามล็อกอิน (คนเดิมแจ้งได้วันละ 1 ครั้ง)
 */
const CFG = {
  systemName: 'DAD-IMBOQ-EQIP',
  label: 'DAD-IMBOQ-EQIP',
  appUrl: 'https://piyawattkd-hub.github.io/EQPT/',
  projectId: 'dad-imboq-eqip',
  apiKey: 'ใส่ Mailer key ที่นี่',           // API key แยกสำหรับ mailer (จำกัดเฉพาะ Identity Toolkit API) — อย่า commit ค่าจริง
  owners: ['piyawat.tkd@gmail.com'],          // ผู้ดูแลหลัก (ตรงกับ firestore.rules)
  sender: 'dad.imboq.eqip@gmail.com',           // บัญชีที่ติดตั้งสคริปต์นี้ (ใช้แสดงผลเท่านั้น)
  notifyTo: ['piyawat.tkd@gmail.com']         // ผู้รับแจ้งเมื่อมีคนขอเข้าใช้งาน
};
const ROLE_TH = { manager: 'ผู้จัดการ', user: 'ผู้ใช้ทั่วไป', staff: 'เจ้าหน้าที่ส่วนคลังสินค้า', admin: 'ผู้ดูแลระบบ' };

/** รันครั้งแรกเพื่ออนุญาตสิทธิ์ Gmail และสร้างป้ายกำกับ */
function setup() {
  label_();
  Logger.log('พร้อมใช้งาน — โควตาส่งเมลคงเหลือวันนี้: ' + MailApp.getRemainingDailyQuota());
}

function doGet() { return json_({ ok: true, service: CFG.systemName + ' mailer' }); }

function doPost(e) {
  try {
    const req = JSON.parse((e.postData && e.postData.contents) || '{}');
    const caller = verify_(req.idToken);
    if (req.action === 'welcome') return json_(welcome_(caller, req));
    if (req.action === 'request') return json_(request_(caller));
    if (req.action === 'quota') return json_(quota_(caller));
    return json_({ ok: false, error: 'unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

/* ---------- actions ---------- */
function today_() { return Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd'); }

/** สถานะโควตาอีเมล — เฉพาะผู้ดูแลระบบ */
function quota_(caller) {
  if (roleOf_(caller.email, caller.token) !== 'admin') throw new Error('เฉพาะผู้ดูแลระบบเท่านั้น');
  const props = PropertiesService.getScriptProperties();
  return {
    ok: true,
    sender: CFG.sender,
    remaining: MailApp.getRemainingDailyQuota(),
    limit: 100,
    sentToday: Number(props.getProperty('sent:' + today_()) || 0),
    requestsToday: Number(props.getProperty('reqcount:' + today_()) || 0),
    requestCap: 20,
    lastSent: props.getProperty('lastSent') || ''
  };
}

function welcome_(caller, req) {
  const role = roleOf_(caller.email, caller.token);
  if (role !== 'admin') throw new Error('เฉพาะผู้ดูแลระบบเท่านั้น');
  const to = String(req.email || '').toLowerCase().trim();
  const target = roleOf_(to, caller.token);              // ต้องมีในรายชื่อจริง กันส่งมั่ว
  if (!target) throw new Error('อีเมลนี้ยังไม่อยู่ในรายชื่อผู้ใช้');
  const subject = '[' + CFG.systemName + '] คุณได้รับสิทธิ์ใช้งานระบบยืม-คืนอุปกรณ์';
  const html =
    box_('ยินดีต้อนรับสู่ระบบยืม-คืนอุปกรณ์',
      '<p>เรียน ผู้ใช้งาน</p>' +
      '<p>บัญชี <b>' + esc_(to) + '</b> ได้รับสิทธิ์ใช้งานระบบยืม-คืนอุปกรณ์ บริษัท ธนารักษ์พัฒนาสินทรัพย์ จำกัด ในบทบาท <b>' + esc_(ROLE_TH[target] || target) + '</b></p>' +
      '<p>วิธีเข้าใช้งาน: เปิดลิงก์ด้านล่าง กด <b>เข้าสู่ระบบด้วย Google</b> แล้วเลือกบัญชี ' + esc_(to) + '</p>' +
      button_(CFG.appUrl, 'เปิดระบบยืม-คืนอุปกรณ์') +
      '<p style="color:#5a6878;font-size:13px">เพิ่มสิทธิ์โดย ' + esc_(caller.email) + '<br>หากอีเมลนี้ยังไม่ได้เป็นบัญชี Google กรุณาสร้างบัญชี Google ด้วยอีเมลนี้ก่อน (เลือก "ใช้อีเมลปัจจุบันของฉัน")</p>');
  send_(to, subject, html);
  return { ok: true, sent: to };
}

function request_(caller) {
  const role = roleOf_(caller.email, caller.token);
  if (role) return { ok: true, skipped: 'already a user' };
  const props = PropertiesService.getScriptProperties();
  const key = 'req:' + caller.email + ':' + Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd');
  if (props.getProperty(key)) return { ok: true, skipped: 'already notified today' };
  const ck = 'reqcount:' + Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd');
  const n = Number(props.getProperty(ck) || 0);
  if (n >= 20) return { ok: true, skipped: 'daily cap reached' };   // กันถูกใช้ส่งเมลรัว ๆ จนโควตาหมด
  props.setProperty(ck, String(n + 1));
  props.setProperty(key, '1');
  const when = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'dd/MM/') + (Number(Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy')) + 543) + Utilities.formatDate(new Date(), 'Asia/Bangkok', ' HH:mm');
  const subject = '[' + CFG.systemName + '] มีผู้ขอเข้าใช้งานระบบ: ' + caller.email;
  const html =
    box_('มีผู้พยายามเข้าใช้งานระบบ',
      '<p>บัญชี <b>' + esc_(caller.email) + '</b>' + (caller.name ? ' (' + esc_(caller.name) + ')' : '') + ' ล็อกอินเข้าระบบยืม-คืนอุปกรณ์เมื่อ ' + when + ' น. แต่ยังไม่อยู่ในรายชื่อผู้มีสิทธิ์</p>' +
      '<p>หากต้องการให้สิทธิ์ ให้เปิดแท็บ <b>System Admin</b> แล้วเพิ่มอีเมลนี้ในส่วน "ผู้มีสิทธิ์ใช้งาน"</p>' +
      button_(CFG.appUrl + '#design', 'เปิดหน้าจัดการผู้ใช้'));
  send_(CFG.notifyTo.join(','), subject, html);
  return { ok: true, notified: true };
}

/* ---------- auth ---------- */
function verify_(idToken) {
  if (!idToken) throw new Error('ไม่มี token');
  const r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + CFG.apiKey, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify({ idToken: idToken }), muteHttpExceptions: true
  });
  if (r.getResponseCode() !== 200) throw new Error('token ไม่ถูกต้องหรือหมดอายุ');
  const u = (JSON.parse(r.getContentText()).users || [])[0];
  if (!u || !u.email || !u.emailVerified) throw new Error('บัญชียังไม่ยืนยันอีเมล');
  return { email: String(u.email).toLowerCase(), name: u.displayName || '', token: idToken };
}

/** อ่านบทบาทจาก Firestore roles/{email} ด้วยสิทธิ์ของผู้เรียก */
function roleOf_(email, token) {
  if (CFG.owners.indexOf(email) >= 0) return 'admin';
  const url = 'https://firestore.googleapis.com/v1/projects/' + CFG.projectId + '/databases/(default)/documents/roles/' + encodeURIComponent(email);
  const r = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return '';
  const f = JSON.parse(r.getContentText()).fields || {};
  return f.role && f.role.stringValue || '';
}

/* ---------- mail ---------- */
function label_() {
  return GmailApp.getUserLabelByName(CFG.label) || GmailApp.createLabel(CFG.label);
}
function send_(to, subject, html) {
  const text = html.replace(/<br>/g, '\n').replace(/<\/p>/g, '\n\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');
  const draft = GmailApp.createDraft(to, subject, text, { htmlBody: html, name: CFG.systemName });
  const msg = draft.send();
  msg.getThread().addLabel(label_());
  const props = PropertiesService.getScriptProperties();
  const k = 'sent:' + today_();
  props.setProperty(k, String(Number(props.getProperty(k) || 0) + 1));
  props.setProperty('lastSent', new Date().toISOString());
}
function box_(title, body) {
  return '<div style="font-family:Tahoma,Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #d5dde8;border-top:4px solid #f2b705;border-radius:8px;overflow:hidden">' +
    '<div style="background:#0b1220;color:#fff;padding:14px 20px"><div style="font:12px monospace;color:#f2b705">' + CFG.systemName + '</div><div style="font-size:18px;font-weight:bold">' + title + '</div></div>' +
    '<div style="padding:18px 20px;color:#0b1220;font-size:15px;line-height:1.6">' + body + '</div></div>';
}
function button_(href, text) {
  return '<p style="margin:18px 0"><a href="' + href + '" style="background:#f2b705;color:#0b1220;text-decoration:none;font-weight:bold;padding:10px 18px;border-radius:6px;display:inline-block">' + text + '</a></p>';
}
function esc_(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
