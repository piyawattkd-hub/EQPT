// ตั้งค่า Firebase ของโปรเจกต์ DAD-IMBOQ-EQIP
// ค่าเหล่านี้เปิดเผยได้ตามปกติของ Firebase — ความปลอดภัยอยู่ที่ firestore.rules และการล็อกอิน Google
// ตั้ง firebase: null เพื่อกลับไปใช้โหมดสาธิต (เก็บข้อมูลในเบราว์เซอร์)
window.EQPT_CONFIG = {
  // เจ้าของระบบ (ต้องตรงกับอีเมลใน firestore.rules) — เห็นเมนูผู้ดูแลเสมอ
  owners: ["piyawat.tkd@gmail.com"],
  // URL ของ Apps Script ตัวส่งอีเมล (apps-script/Mailer.gs) — เว้นว่าง = ไม่ส่งอีเมล
  mailUrl: "https://script.google.com/macros/s/AKfycbwheCUJbUJeYeMYLnW7TbeWo3sq2SIbi5KX2wrYpfTdQSCEMqCqSecw3aDZtv3Pis9OLQ/exec",
  firebase: {
    apiKey: "AIzaSyA78csh1VrYRLDCfZfEj8Q0Q3UivNZXS8U",
    authDomain: "dad-imboq-eqip.firebaseapp.com",
    projectId: "dad-imboq-eqip",
    storageBucket: "dad-imboq-eqip.firebasestorage.app",
    messagingSenderId: "45108666783",
    appId: "1:45108666783:web:4578f4d0e5eaf0773c1daa"
  }
};
