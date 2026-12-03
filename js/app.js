import { auth, db as firestoreDb, firebaseConfigured } from "./firebase.js";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { doc, getDoc, setDoc, getDocs, collection, query, where, deleteDoc } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

(() => {
const $ = (s,root=document)=>root.querySelector(s),
$$ = (s,root=document)=>[...root.querySelectorAll(s)];

const KEY='excelfun_demo_v2';
const SESSION='excelfun_session_v2';
const {materials:defaultMaterials,questions:seedQuestions}=window.ExcelFunData;

const load=()=>{
  try{return JSON.parse(localStorage.getItem(KEY))||{users:[],materials:defaultMaterials,questions:seedQuestions,attempts:[]}}
  catch(e){return{users:[],materials:defaultMaterials,questions:seedQuestions,attempts:[]}}
};

let db=load();
db.users=Array.isArray(db.users)?db.users:[];
db.materials=Array.isArray(db.materials)&&db.materials.length?db.materials:defaultMaterials;
db.questions=Array.isArray(db.questions)&&db.questions.length?db.questions:seedQuestions;
db.attempts=Array.isArray(db.attempts)?db.attempts:[];

let session=sessionStorage.getItem(SESSION)||'',current=null,view='landing',authMode='login',editingMaterial=null,quizQuestions=[],quizIndex=0,quizAnswers=[],lastResult=null;

function save(){
  localStorage.setItem(KEY,JSON.stringify(db));
  if(firebaseConfigured&&auth.currentUser)syncCloud().catch(err=>console.error('Firestore sync:',err));
}

async function syncCloud(){
  const u=user();if(!u)return;
  if(u.role==='teacher'||u.role==='admin'){
    const mats=await getDocs(collection(firestoreDb,'materials'));
    const keepM=new Set(db.materials.map(m=>m.id));
    for(const snap of mats.docs){if(!keepM.has(snap.id))await deleteDoc(snap.ref)}
    for(const m of db.materials){await setDoc(doc(firestoreDb,'materials',m.id),m)}
    const qs=await getDocs(collection(firestoreDb,'questions'));
    const keepQ=new Set(db.questions.map((q,i)=>q.id||('q_'+i)));
    for(const snap of qs.docs){if(!keepQ.has(snap.id))await deleteDoc(snap.ref)}
    for(let i=0;i<db.questions.length;i++){
      const qv=db.questions[i],qid=qv.id||('q_'+i);
      await setDoc(doc(firestoreDb,'questions',qid),{...qv,id:qid});
    }
  }
  if(u.role==='student'){
    const own=await getDocs(query(collection(firestoreDb,'results'),where('uid','==',u.id)));
    const savedIds=new Set(own.docs.map(d=>d.id));
    for(const a of db.attempts.filter(x=>x.uid===u.id&&!savedIds.has(x.id))){
      await setDoc(doc(firestoreDb,'results',a.id),a);
    }
  }
}

async function loadCloudFor(profile){
  const savedMaterials=db.materials?.length?db.materials:defaultMaterials;
  const savedQuestions=db.questions?.length?db.questions:seedQuestions;
  const savedAttempts=Array.isArray(db.attempts)?db.attempts:[];
  const staff=isStaff(profile.role);
  const attemptsRef=staff?collection(firestoreDb,'results'):query(collection(firestoreDb,'results'),where('uid','==',profile.id));
  try{
    const matSnap=await getDocs(collection(firestoreDb,'materials'));
    const cloudMaterials=matSnap.docs.map(d=>({...d.data(),id:d.id}));
    db.materials=cloudMaterials.length?cloudMaterials:savedMaterials;
  }catch(err){console.warn('Gagal mengambil materi dari Firestore:',err);db.materials=savedMaterials}
  try{
    const qSnap=await getDocs(collection(firestoreDb,'questions'));
    const cloudQuestions=qSnap.docs.map(d=>({...d.data(),id:d.id}));
    db.questions=cloudQuestions.length?cloudQuestions:savedQuestions;
  }catch(err){console.warn('Gagal mengambil soal dari Firestore:',err);db.questions=savedQuestions}
  try{
    const attSnap=await getDocs(attemptsRef);
    const cloudAttempts=attSnap.docs.map(d=>({...d.data(),id:d.id}));
    db.attempts=cloudAttempts.length?cloudAttempts:savedAttempts.filter(a=>staff||a.uid===profile.id);
  }catch(err){console.warn('Gagal mengambil hasil dari Firestore:',err);db.attempts=savedAttempts.filter(a=>staff||a.uid===profile.id)}
  if(staff){
    try{
      const usersSnap=await getDocs(collection(firestoreDb,'users'));
      db.users=usersSnap.docs.map(d=>({id:d.id,...d.data()}));
    }catch(err){console.warn('Gagal mengambil data pengguna:',err);db.users=[profile]}
  }else db.users=[profile];
  localStorage.setItem(KEY,JSON.stringify(db));
}

function user(){return db.users.find(u=>u.id===session)||null}
function isStaff(role){return role==='teacher'||role==='admin'}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function btn(text,cls='primary',onclick){return `<button class="${cls}" data-action="${onclick}">${text}</button>`}
const adminStyleId='excelfun-admin-dashboard-style';
if(!document.getElementById(adminStyleId)){
  const style=document.createElement('style');
  style.id=adminStyleId;
  style.textContent=`
.admin-main{max-width:1320px;margin:0 auto;padding:28px 30px 48px;box-sizing:border-box}
.admin-welcome{margin-bottom:28px}
.admin-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:18px;margin-bottom:38px}
.admin-stat{display:flex;align-items:center;gap:16px;padding:22px;min-width:0;border-radius:18px}
.admin-stat-icon{width:46px;height:46px;display:grid;place-items:center;border-radius:14px;background:#edf5ef;color:#26784f;font-size:22px;flex-shrink:0}
.admin-stat strong{display:block;font-size:28px;line-height:1.2}
.admin-stat span:not(.admin-stat-icon){display:block;color:#718078;font-size:13px;margin-top:5px}
.admin-section{margin-top:34px}
.admin-section .section-title{margin-bottom:20px}
.admin-tools{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px}
.admin-tool{display:flex;flex-direction:column;align-items:flex-start;min-height:230px;padding:24px;border-radius:18px;box-sizing:border-box}
.admin-tool-icon{width:44px;height:44px;display:grid;place-items:center;border-radius:13px;background:#edf5ef;color:#26784f;font-size:22px}
.admin-tool h3{margin:18px 0 8px}
.admin-tool p{margin:0 0 22px;line-height:1.6;flex:1;color:#718078}
.admin-role-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
.admin-role-card{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:24px;border-radius:18px}
.admin-role-card h3{margin:0 0 8px}
.admin-role-card p{margin:0;line-height:1.6;color:#718078}
.admin-role-card button{flex-shrink:0}
.admin-users-panel{padding:8px 24px;border-radius:18px}
.admin-user-row{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:20px 0;border-bottom:1px solid #e9eee9}
.admin-user-row:last-child{border-bottom:0}
.admin-user-info{min-width:0;display:flex;flex-direction:column;gap:5px}
.admin-user-info strong{font-size:15px}
.admin-user-info span,.admin-user-info small,.admin-user-role small{color:#718078;font-size:12px;overflow-wrap:anywhere}
.admin-user-role{display:flex;flex-direction:column;gap:6px;min-width:150px}
.admin-user-role label{font-size:12px;color:#718078}
.admin-user-role select{padding:10px 12px;border:1px solid #dbe3dc;border-radius:10px;background:#fff;color:#263b30}
@media(max-width:1000px){.admin-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.admin-tools{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:650px){.admin-main{padding:20px 16px 36px}.admin-stats,.admin-tools,.admin-role-actions{grid-template-columns:1fr;gap:14px}.admin-role-card{align-items:flex-start;flex-direction:column}.admin-tool{min-height:200px}.admin-user-row{align-items:flex-start;flex-direction:column;gap:14px}.admin-user-role{width:100%;min-width:0}.admin-user-role select{width:100%}.admin-users-panel{padding:8px 18px}}
`;
  document.head.appendChild(style);
}

function nav(){
  const u=user();

  // Navbar untuk pengguna yang belum login
  if(!u){
    return `
      <header class="topbar">
        <div class="container topbar-inner">
          <div class="brand">
            <span class="brand-icon">EF</span> ExcelFun
          </div>

          <div class="toplinks">
            <button data-action="scroll-about">Tentang</button>
            ${btn('Masuk','outline','login')}
            ${btn('Daftar','primary','register')}
          </div>
        </div>
      </header>
    `;
  }

  // Navbar untuk pengguna yang sudah login
  let links=[];

  if(u.role==='admin'){
    links=[
      ['admin','Dashboard Admin'],
      ['teacher','Dashboard Guru'],
      ['student-view','Mode Siswa'],
      ['manage-users','Kelola Akun'],
      ['manage-materials','Materi'],
      ['manage-questions','Bank Soal'],
      ['results','Hasil Siswa']
    ];
  }else if(u.role==='teacher'){
    links=[
      ['teacher','Dashboard'],
      ['manage-materials','Kelola Materi'],
      ['manage-questions','Kelola Soal'],
      ['results','Hasil Siswa']
    ];
  }else{
    links=[
      ['student','Dashboard'],
      ['materials','Materi'],
      ['practice','Latihan'],
      ['history','Riwayat']
    ];
  }

  return `
    <header class="topbar">
      <div class="container topbar-inner">
        <div class="brand">
          <span class="brand-icon">EF</span> ExcelFun
        </div>

        <div class="toplinks">
          ${links.map(([action,label])=>`
            <button
              class="${view===action?'active':''}"
              data-action="${action}">
              ${label}
            </button>
          `).join('')}
        </div>

        <div class="profile-chip">
          <span class="avatar">
            ${esc((u.name||'U').slice(0,1).toUpperCase())}
          </span>

          <span>
            ${esc((u.name||'Pengguna').split(' ')[0])}
            ·
            ${u.role==='admin'?'Admin':u.role==='teacher'?'Guru':'Siswa'}
          </span>

          ${btn('Keluar','outline','logout')}
        </div>
      </div>
    </header>
  `;
}

function footer(){
  return `
    <footer class="site-footer">
      <div class="container footer-inner">

        <div class="footer-brand">
          <div class="brand">
            <span class="brand-icon">EF</span>
            ExcelFun
          </div>

          <p>
            E-modul interaktif untuk belajar
            rumus dasar Microsoft Excel.
          </p>
        </div>

        <div class="footer-links">
          <button data-action="guide">
            Petunjuk Web
          </button>

          <button data-action="developer">
            Info Pengembang
          </button>
        </div>

        <div class="footer-bottom">
          © 2026 ExcelFun · Media Pembelajaran
        </div>

      </div>
    </footer>
  `;
}

function landing(){
  return `<main class="container"><section class="hero"><div><div class="eyebrow">Media belajar interaktif</div><h1>Belajar Excel<br>jadi lebih seru.</h1><p>Kenali fitur dan rumus dasar Microsoft Excel melalui materi ringkas, contoh, serta latihan yang bisa kamu kerjakan sesuai kecepatan belajarmu.</p><div class="hero-actions">${btn('Masuk ke ExcelFun','primary','login')}${btn('Buat akun','outline','register')}</div></div><div class="hero-art"><div class="sheet"><div class="sheet-title">Contoh lembar kerja</div><table><tr><th></th><th>A</th><th>B</th><th>C</th></tr><tr><td>1</td><td>Nama</td><td>Nilai</td><td>Hasil</td></tr><tr><td>2</td><td>Ani</td><td>85</td><td>✓</td></tr><tr><td>3</td><td>Budi</td><td>90</td><td>✓</td></tr><tr><td>4</td><td>Siti</td><td>75</td><td>✓</td></tr></table><div style="margin-top:12px;color:#26784f;font-weight:800">Σ =SUM(B2:B4)</div></div></div></section><section class="landing-sections" id="about"><div class="section-title"><div><h2>Belajar dengan cara yang sederhana</h2><p>Mulai dari konsep dasar, lalu coba langsung lewat latihan.</p></div></div><div class="feature-grid"><article class="feature"><div class="feature-icon">▤</div><h3>Materi ringkas</h3><p>Pelajari konsep Excel melalui penjelasan dan contoh sederhana.</p></article><article class="feature"><div class="feature-icon">✎</div><h3>Latihan interaktif</h3><p>Uji pemahaman melalui soal pilihan ganda dan feedback.</p></article><article class="feature"><div class="feature-icon">↗</div><h3>Pantau hasil belajar</h3><p>Lihat nilai dan riwayat latihan setelah masuk akun.</p></article></div></section></main>`;
}

function guidePage(){
  return `<main class="container main info-page">
    <div class="info-heading"><div class="eyebrow">Panduan penggunaan</div><h1>Petunjuk ExcelFun</h1><p>Ikuti langkah-langkah berikut untuk menggunakan fitur ExcelFun.</p></div>
    <section class="panel info-section"><h2>1. Membuat akun dan masuk</h2><ol><li>Buka halaman ExcelFun, lalu pilih <strong>Daftar</strong> jika belum memiliki akun.</li><li>Isi nama lengkap, email, dan password sesuai petunjuk pada formulir.</li><li>Jika sudah memiliki akun, pilih <strong>Masuk</strong> dan gunakan email serta password yang terdaftar.</li><li>Setelah berhasil masuk, halaman dashboard akan menyesuaikan role akun.</li></ol></section>
    <section class="panel info-section"><h2>2. Menggunakan fitur Siswa</h2><ol><li>Pilih menu <strong>Materi</strong> untuk melihat materi pembelajaran yang tersedia.</li><li>Buka salah satu topik, baca penjelasan, dan pelajari contoh rumus.</li><li>Pilih menu <strong>Latihan</strong> untuk mengerjakan soal.</li><li>Pilih jawaban. Umpan balik akan membantu mengetahui apakah jawaban sudah tepat.</li><li>Buka menu <strong>Riwayat</strong> untuk melihat hasil latihan yang tersimpan pada akun.</li></ol></section>
    <section class="panel info-section"><h2>3. Menggunakan fitur Guru</h2><ol><li>Masuk menggunakan akun dengan role Guru (Meminta akun kepada admin).</li><li>Pilih <strong>Kelola Materi</strong> untuk menambah, mengubah, atau mengelola materi pembelajaran.</li><li>Pilih <strong>Kelola Soal</strong> untuk mengatur soal latihan.</li><li>Buka <strong>Hasil Siswa</strong> untuk melihat hasil latihan yang tersedia.</li></ol><p class="info-note">Menu yang tampil bergantung pada role akun dan izin yang diberikan pada sistem.</p></section>
    <section class="panel info-section"><h2>Tips penggunaan</h2><ul><li>Pastikan koneksi internet aktif saat masuk dan menyimpan data.</li><li>Gunakan akun sendiri agar riwayat latihan tersimpan pada akun yang tepat.</li><li>Keluar dari akun setelah selesai menggunakan perangkat bersama.</li></ul><div class="info-actions">${btn('Kembali ke halaman utama','primary',user()?.role==='admin'?'admin':user()?.role==='teacher'?'teacher':user()?'student':'landing')}${!user()?btn('Masuk ke ExcelFun','outline','login'):''}</div></section>
  </main>`;
}

function developerPage(){
  return `<main class="container main info-page">
    <div class="info-heading"><div class="eyebrow">Tentang media</div><h1>Info Pengembang</h1><p>Informasi singkat mengenai media pembelajaran ExcelFun.</p></div>
    <section class="panel developer-card">
      <div class="developer-mark">EF</div>
      <div>
        <h2>ExcelFun</h2>
        <p class="developer-tagline">Belajar Excel Jadi Seru</p>
        <p>
          ExcelFun merupakan media pembelajaran berbasis web
          yang dikembangkan untuk membantu siswa mempelajari
          materi dasar Microsoft Excel melalui penjelasan,
          contoh, latihan interaktif, dan umpan balik.
        </p>
        <p><strong>Dikembangkan oleh:</strong> Salsabila Fitriasani</p>
      </div>
    </section>
    <section class="panel info-section"><h2>Informasi proyek</h2><div class="project-info"><div><span>Nama media</span><strong>ExcelFun</strong></div><div><span>Jenis media</span><strong>E-modul interaktif berbasis web</strong></div><div><span>Materi utama</span><strong>Rumus dasar Microsoft Excel</strong></div><div><span>Sasaran pengguna</span><strong>Siswa kelas X SMA</strong></div><div><span>Fitur pengguna</span><strong>Siswa, Guru, dan Admin</strong></div></div></section>
    <section class="panel info-section"><h2>Tujuan pengembangan</h2><p>Media ini dirancang agar siswa dapat mempelajari konsep dan rumus dasar Excel secara bertahap, mencoba latihan, serta melihat hasil belajarnya. Guru dapat mengelola materi dan soal, sedangkan Admin membantu mengelola akun serta akses pengguna.</p><p class="info-note">ExcelFun merupakan media pembelajaran. Microsoft Excel tetap digunakan sebagai aplikasi pengolah angka untuk praktik lebih lanjut.</p><div class="info-actions">${btn('Lihat petunjuk penggunaan','primary','guide')}${btn('Kembali ke halaman utama','outline',user()?.role==='admin'?'admin':user()?.role==='teacher'?'teacher':user()?'student':'landing')}</div></section>
  </main>`;
}

function dashboard(studentMode=false){
  const u = user();
  if(!u) return landing();

  const mine = db.attempts.filter(a => a.uid === u.id);
  const avg = mine.length
    ? Math.round(mine.reduce((sum, a) => sum + a.score, 0) / mine.length)
    : 0;
  const latest = mine[0] || null;
  if(isStaff(u.role)&&!studentMode){
    if(u.role==='admin'&&view!=='teacher')return adminDashboard();
    const teacherHeading=u.role==='admin'?'Dashboard Guru · Mode Admin':'Dashboard Guru ExcelFun';
    return `<main class="container main"><div class="welcome"><div><h1>${teacherHeading}</h1><p>Selamat datang di panel pengelolaan pembelajaran.</p></div><span class="badge green">${u.role==='admin'?'Admin':'Guru'}</span></div>${teacherDash()}</main>`;
  }
  return `<main class="container main"><div class="welcome"><div><h1>Halo, ${esc(u.name)}! 👋</h1><p>${studentMode?'Mode pratinjau tampilan siswa.':'Selamat datang kembali. Siap belajar Excel hari ini?'}</p></div><span class="badge green">Siswa${studentMode?' · Pratinjau':''}</span></div>${`<div class="statgrid"><div class="panel stat"><div class="stat-symbol">✎</div><div><div class="stat-number">${mine.length}</div><div class="stat-label">Latihan selesai</div></div></div><div class="panel stat"><div class="stat-symbol">%</div><div><div class="stat-number">${avg}%</div><div class="stat-label">Rata-rata nilai</div></div></div><div class="panel stat"><div class="stat-symbol">▤</div><div><div class="stat-number">${db.materials.filter(m=>m.published!==false).length}</div><div class="stat-label">Materi tersedia</div></div></div></div><div class="twocol"><section><div class="section-title"><div><h2>Mulai belajar</h2><p>Pilih kegiatan yang ingin kamu lakukan.</p></div></div><div class="feature-grid" style="grid-template-columns:repeat(2,1fr)"><div class="feature"><div class="feature-icon">▤</div><h3>Materi</h3><p>Lihat semua materi ExcelFun.</p><div style="margin-top:15px">${btn('Lihat materi','primary','materials')}</div></div><div class="feature"><div class="feature-icon">✎</div><h3>Latihan</h3><p>Kerjakan soal dan cek pemahamanmu.</p><div style="margin-top:15px">${btn('Mulai latihan','soft','practice')}</div></div></div></section><section><div class="section-title"><div><h2>Aktivitas terakhir</h2></div></div><div class="panel">${latest?`<div class="history-item"><div><strong>Latihan ExcelFun</strong><div class="small muted">${new Date(latest.date).toLocaleString('id-ID')}</div></div><span class="badge green">${latest.score}%</span></div>${btn('Lihat riwayat','outline','history')}`:`<div class="empty">Belum ada aktivitas.<br>Yuk, mulai latihan pertamamu!</div>${btn('Mulai latihan','primary','practice')}`}</div></section></div>`}</main>`;
}

function adminDashboard(){
  const users=Array.isArray(db.users)?db.users:[];
  const teachers=users.filter(u=>u.role==='teacher').length;
  const students=users.filter(u=>u.role==='student').length;
  const admins=users.filter(u=>u.role==='admin').length;
  const published=db.materials.filter(m=>m.published!==false).length;

  return `<main class="container main admin-main">
    <div class="welcome admin-welcome">
      <div><h1>Dashboard Admin</h1><p>Kelola sistem pembelajaran ExcelFun dari satu tempat.</p></div>
      <span class="badge green">Administrator</span>
    </div>

    <section class="admin-stats">
      <div class="panel admin-stat"><span class="admin-stat-icon">♙</span><div><strong>${users.length}</strong><span>Total akun</span></div></div>
      <div class="panel admin-stat"><span class="admin-stat-icon">▣</span><div><strong>${teachers}</strong><span>Akun guru</span></div></div>
      <div class="panel admin-stat"><span class="admin-stat-icon">♧</span><div><strong>${students}</strong><span>Akun siswa</span></div></div>
      <div class="panel admin-stat"><span class="admin-stat-icon">▤</span><div><strong>${published}</strong><span>Materi aktif</span></div></div>
    </section>

    <section class="admin-section">
      <div class="section-title"><div><h2>Pengelolaan sistem</h2><p>Kelola konten dan pantau aktivitas belajar.</p></div></div>
      <div class="admin-tools">
        <article class="panel admin-tool"><div class="admin-tool-icon">♙</div><h3>Kelola Akun</h3><p>Lihat akun terdaftar dan atur role Guru, Siswa, atau Admin.</p>${btn('Kelola akun','outline','manage-users')}</article>
        <article class="panel admin-tool"><div class="admin-tool-icon">▤</div><h3>Kelola Materi</h3><p>Tambah, edit, publish, atau hapus materi pembelajaran.</p>${btn('Buka materi','primary','manage-materials')}</article>
        <article class="panel admin-tool"><div class="admin-tool-icon">?</div><h3>Bank Soal</h3><p>Kelola pertanyaan dan jawaban latihan siswa.</p>${btn('Buka bank soal','soft','manage-questions')}</article>
        <article class="panel admin-tool"><div class="admin-tool-icon">▥</div><h3>Hasil Siswa</h3><p>Lihat hasil pengerjaan dan nilai latihan siswa.</p>${btn('Lihat hasil','outline','results')}</article>
      </div>
    </section>

    <section class="admin-section">
      <div class="section-title"><div><h2>Akses berdasarkan role</h2><p>Admin dapat membuka tampilan Guru dan pratinjau Siswa.</p></div></div>
      <div class="admin-role-actions">
        <div class="panel admin-role-card"><div><h3>Dashboard Guru</h3><p>Masuk ke panel pengelolaan pembelajaran seperti akun Guru.</p></div>${btn('Buka dashboard Guru','primary','teacher')}</div>
        <div class="panel admin-role-card"><div><h3>Mode Siswa</h3><p>Pratinjau halaman belajar, materi, latihan, dan riwayat.</p></div>${btn('Buka mode Siswa','soft','student-view')}</div>
      </div>
    </section>
  </main>`;
}


function materials(){
  const availableMaterials = db.materials.filter(
    m => m.published !== false
  );

  return `
    <main class="container main">
      <div class="welcome">
        <div>
          <h1>Materi Pembelajaran</h1>
          <p>Pilih materi Excel yang ingin kamu pelajari.</p>
        </div>
      </div>

      <div class="feature-grid">
        ${availableMaterials.map(m => `
          <article class="feature">
            <div class="feature-icon">${esc(m.icon || '▤')}</div>
            <h3>${esc(m.title)}</h3>
            <p>${esc(m.short || '')}</p>
            ${btn('Pelajari materi','primary',`open-material:${m.id}`)}
          </article>
        `).join('')}
      </div>

      ${availableMaterials.length ? '' : `
        <div class="panel empty">
          Belum ada materi yang dipublikasikan.
        </div>
      `}
    </main>
  `;
}

function adminUsers(){
  if(user()?.role!=='admin')return `<main class="container main"><div class="panel"><h2>Akses ditolak</h2><p>Halaman ini hanya bisa dibuka oleh Admin.</p>${btn('Kembali','outline','admin')}</div></main>`;
  const users=Array.isArray(db.users)?db.users:[];
  return `<main class="container main admin-main">
    <div class="welcome"><div><h1>Kelola Akun</h1><p>Atur role akun yang sudah terdaftar di ExcelFun.</p></div>${btn('Dashboard Admin','outline','admin')}</div>
    <div class="panel admin-users-panel">
      ${users.length?users.map(u=>`<div class="admin-user-row">
        <div class="admin-user-info"><strong>${esc(u.name||'Tanpa nama')}</strong><span>${esc(u.email||'Email tidak tersedia')}</span><small>UID: ${esc(u.id)}</small></div>
        <div class="admin-user-role"><label for="role-${esc(u.id)}">Role</label><select id="role-${esc(u.id)}" data-user-role="${esc(u.id)}" ${u.id===user().id?'disabled':''}>
          <option value="student" ${u.role==='student'?'selected':''}>Siswa</option>
          <option value="teacher" ${u.role==='teacher'?'selected':''}>Guru</option>
          <option value="admin" ${u.role==='admin'?'selected':''}>Admin</option>
        </select>${u.id===user().id?'<small>Akun Admin yang sedang digunakan</small>':''}</div>
      </div>`).join(''):`<div class="empty">Belum ada akun yang dapat ditampilkan. Pastikan Firestore Rules mengizinkan Admin membaca koleksi users.</div>`}
    </div>
    <p class="small muted" style="margin-top:14px">Perubahan role disimpan ke dokumen users di Firestore. Role hanya mengatur tampilan aplikasi; Firestore Rules tetap harus mengamankan data.</p>
  </main>`;
}

function teacherDash(){
  return `<div class="statgrid"><div class="panel stat"><div class="stat-symbol">▤</div><div><div class="stat-number">${db.materials.length}</div><div class="stat-label">Total materi</div></div></div><div class="panel stat"><div class="stat-symbol">?</div><div><div class="stat-number">${db.questions.length}</div><div class="stat-label">Total soal</div></div></div><div class="panel stat"><div class="stat-symbol">✓</div><div><div class="stat-number">${db.attempts.length}</div><div class="stat-label">Pengerjaan siswa</div></div></div></div><div class="section-title"><div><h2>Pengelolaan pembelajaran</h2><p>Tambah dan perbarui konten pembelajaran ExcelFun.</p></div></div><div class="feature-grid"><div class="feature"><div class="feature-icon">▤</div><h3>Materi</h3><p>Kelola topik dan konten materi.</p>${btn('Kelola materi','primary','manage-materials')}</div><div class="feature"><div class="feature-icon">?</div><h3>Bank soal</h3><p>Kelola pertanyaan latihan.</p>${btn('Kelola soal','soft','manage-questions')}</div><div class="feature"><div class="feature-icon">▣</div><h3>Hasil siswa</h3><p>Review hasil pengerjaan yang tersimpan.</p>${btn('Lihat hasil','outline','results')}</div></div>`;
}

function openMaterial(id){
  let m=db.materials.find(x=>x.id===id);
  if(!m){view='materials';render();return}
  return `<main class="container main"><div class="content-layout"><aside class="panel side-panel"><h3>Daftar materi</h3><div class="side-nav">${db.materials.filter(x=>x.published!==false).map(x=>`<button class="${x.id===id?'active':''}" data-action="open-material:${x.id}">${esc(x.title)}</button>`).join('')}</div>${btn('← Kembali ke materi','outline','materials')}</aside><article class="panel lesson-content"><h1>${esc(m.title)}</h1><p class="muted">Materi ExcelFun</p>${m.content||`<p>${esc(m.short||'')}</p>`}<div class="actions">${btn('Latihan topik ini','primary',`practice-topic:${id}`)}${btn('Kembali ke daftar','outline','materials')}</div></article></div></main>`;
}

function history(){
  let mine=db.attempts.filter(a=>a.uid===user().id);
  return `<main class="container main"><div class="welcome"><div><h1>Riwayat latihan</h1><p>Catatan hasil latihan yang pernah kamu kerjakan.</p></div></div><div class="panel">${mine.length?mine.map((a,i)=>`<div class="history-item"><div><strong>Latihan ${mine.length-i}</strong><div class="small muted">${new Date(a.date).toLocaleString('id-ID')} · ${a.correct}/${a.total} benar</div></div><div class="actions"><span class="badge green">${a.score}%</span>${btn('Review','outline',`review:${a.id}`)}</div></div>`).join(''):`<div class="empty">Belum ada riwayat latihan yang tersimpan.</div>`}</div></main>`;
}

function review(id){
  let a=db.attempts.find(x=>x.id===id);
  if(!a)return history();
  return `<main class="container main"><div class="welcome"><div><h1>Review latihan</h1><p>${new Date(a.date).toLocaleString('id-ID')}</p></div>${btn('Kembali ke riwayat','outline','history')}</div><div class="panel"><div class="result-score">${a.score}%</div><p>${a.correct} dari ${a.total} jawaban benar</p>${a.items.map((item,i)=>`<div class="review"><h4>${i+1}. ${esc(item.q)}</h4><p class="answer-correct">Jawaban benar: ${esc(item.opts[item.a])}</p><p class="${item.chosen===item.a?'answer-correct':'answer-selected'}">Jawabanmu: ${esc(item.chosen===null?'Belum dijawab':item.opts[item.chosen])}</p><p class="muted">${esc(item.exp)}</p></div>`).join('')}</div></main>`;
}

function startQuiz(topic='all'){
  let source=db.questions.filter(q=>topic==='all'||q.topic===topic);
  if(!source.length)source=db.questions;
  quizQuestions=source;quizIndex=0;quizAnswers=Array(source.length).fill(null);lastResult=null;view='quiz';render();
}

function quiz(){
  if(quizIndex>=quizQuestions.length)return quizEnd();
  let q=quizQuestions[quizIndex],chosen=quizAnswers[quizIndex];
  return `<main class="container main"><div class="panel quiz-card"><div class="question-meta"><span>Latihan ExcelFun</span><span>Soal ${quizIndex+1} dari ${quizQuestions.length}</span></div><div class="quiz-progress"><div style="width:${Math.round((quizIndex/quizQuestions.length)*100)}%"></div></div><h2 id="qtext">${esc(q.q)}</h2><div id="options">${q.opts.map((o,i)=>`<label class="option"><input type="radio" name="quizanswer" value="${i}" ${chosen===i?'checked':''}> <span>${esc(o)}</span></label>`).join('')}</div><div id="quizfeedback"></div><div class="actions" style="justify-content:space-between"><button class="outline" data-action="quiz-back" ${quizIndex===0?'disabled':''}>Sebelumnya</button><button class="primary" data-action="quiz-next">${quizIndex===quizQuestions.length-1?'Selesaikan':'Berikutnya'}</button></div></div></main>`;
}

function quizEnd(){
  if(!quizQuestions.length){view='practice';render();return}
  let correct=quizQuestions.reduce((s,q,i)=>s+(quizAnswers[i]===q.a?1:0),0),
  score=Math.round(correct/quizQuestions.length*100),
  items=quizQuestions.map((q,i)=>({...q,chosen:quizAnswers[i]}));
  let result={id:'attempt_'+Date.now(),uid:user().id,date:new Date().toISOString(),score,correct,total:quizQuestions.length,items};
  db.attempts.unshift(result);save();lastResult=result;view='results';render();return '';
}

function results(){
  let a=lastResult;
  return `<main class="container main"><div class="panel quiz-card" style="text-align:center"><div class="badge green">Latihan selesai</div><h1>Hasil latihanmu</h1><div class="result-score">${a.score}%</div><p>${a.correct} jawaban benar dari ${a.total} soal.</p><p>${a.score>=80?'Bagus! Kamu sudah memahami banyak materi.':a.score>=60?'Cukup baik! Yuk, review lagi beberapa materi.':'Terus berlatih! Pelajari materi dan coba lagi.'}</p><div class="actions" style="justify-content:center">${btn('Review jawaban','soft',`review:${a.id}`)}${btn('Coba lagi','primary','practice')}${btn('Dashboard','outline','student')}</div></div></main>`;
}

function teacherMaterials(){
  return `<main class="container main"><div class="welcome"><div><h1>Kelola Materi</h1><p>Konten materi yang akan ditampilkan kepada siswa.</p></div>${btn('+ Tambah materi','primary','add-material')}</div><div class="panel">${db.materials.map(m=>`<div class="content-item"><div><h3>${esc(m.title)}</h3>${m.published===false?'<span class="badge">Draft</span>':''}<p>${esc(m.short||'')}</p></div><div class="actions">${btn('Edit','soft',`edit-material:${m.id}`)}${btn(m.published===false?'Publish':'Unpublish','outline',`toggle-material:${m.id}`)}${btn('Hapus','danger',`delete-material:${m.id}`)}</div></div>`).join('')}</div></main>`;
}

function materialForm(id=null){
  let m=id?db.materials.find(x=>x.id===id):null;
  editingMaterial=id;
  return `<main class="container main"><div class="panel" style="max-width:800px;margin:auto"><h1>${m?'Edit materi':'Tambah materi'}</h1><form id="material-form"><div class="field"><label>Judul materi</label><input name="title" required value="${esc(m?.title||'')}"></div><div class="field"><label>Deskripsi singkat</label><input name="short" required value="${esc(m?.short||'')}"></div><div class="field"><label>Ikon / simbol</label><input name="icon" maxlength="4" value="${esc(m?.icon||'▤')}"></div><div class="field"><label>Isi materi (HTML sederhana: paragraf, heading, tabel)</label><textarea name="content" required>${m?.content||''}</textarea><p class="small muted">Prototype mengizinkan konten HTML sederhana untuk demo. Saat online, konten perlu sanitasi sebelum ditampilkan.</p></div><div class="actions"><button class="primary" type="submit">Simpan materi</button>${btn('Batal','outline','manage-materials')}</div></form></div></main>`;
}

function teacherQuestions(){
  return `<main class="container main"><div class="welcome"><div><h1>Kelola Soal</h1><p>Bank soal latihan yang tersedia untuk siswa.</p></div>${btn('+ Tambah soal','primary','add-question')}</div><div class="panel">${db.questions.map((q,i)=>`<div class="content-item"><div><h3>${i+1}. ${esc(q.q)}</h3><p class="muted">Topik: ${esc(q.topic)}</p><p>Jawaban benar: ${esc(q.opts[q.a])}</p></div><div class="actions">${btn('Edit','soft',`edit-question:${i}`)}${btn('Hapus','danger',`delete-question:${i}`)}</div></div>`).join('')}</div></main>`;
}

function questionForm(index=null){
  let q=index!==null?db.questions[index]:null;
  return `<main class="container main"><div class="panel" style="max-width:800px;margin:auto"><h1>${q?'Edit soal':'Tambah soal'}</h1><form id="question-form" data-index="${index===null?'':index}"><div class="field"><label>Topik</label><select name="topic">${['range','sum','average','max','min','mixed'].map(t=>`<option ${q?.topic===t?'selected':''} value="${t}">${t.toUpperCase()}</option>`).join('')}</select></div><div class="field"><label>Pertanyaan</label><textarea name="q" required>${esc(q?.q||'')}</textarea></div>${[0,1,2,3].map(i=>`<div class="field"><label>Opsi ${String.fromCharCode(65+i)}</label><input name="opt${i}" required value="${esc(q?.opts[i]||'')}"></div>`).join('')}<div class="field"><label>Index jawaban benar (0=A, 1=B, 2=C, 3=D)</label><select name="a">${[0,1,2,3].map(i=>`<option value="${i}" ${q?.a===i?'selected':''}>${String.fromCharCode(65+i)}</option>`).join('')}</select></div><div class="field"><label>Penjelasan jawaban</label><textarea name="exp" required>${esc(q?.exp||'')}</textarea></div><div class="actions"><button class="primary" type="submit">Simpan soal</button>${btn('Batal','outline','manage-questions')}</div></form></div></main>`;
}

function teacherResults(){
  let attempts=db.attempts;
  return `<main class="container main"><div class="welcome"><div><h1>Hasil siswa</h1><p>Ringkasan pengerjaan yang tersimpan pada demo ini.</p></div></div><div class="panel">${attempts.length?attempts.map(a=>{let u=db.users.find(x=>x.id===a.uid);return `<div class="history-item"><div><strong>${esc(u?.name||'Akun siswa')}</strong><div class="small muted">${new Date(a.date).toLocaleString('id-ID')} · ${a.correct}/${a.total} benar</div></div><span class="badge green">${a.score}%</span></div>`}).join(''):`<div class="empty">Belum ada hasil pengerjaan.</div>`}</div></main>`;
}

function authPage(){
  const isRegister=authMode==='register';
  const nameField=isRegister?`<div class="field"><label for="auth-name">Nama lengkap</label><input id="auth-name" name="name" type="text" placeholder="Masukkan nama lengkap" autocomplete="name" required></div>`:'';
  const title=isRegister?'Buat akun ExcelFun':'Selamat datang kembali';
  const subtitle=isRegister?'Daftar akun siswa untuk mulai belajar.':'Masuk untuk melanjutkan belajar.';
  const submitText=isRegister?'Daftar sebagai siswa':'Masuk';
  const switchText=isRegister?'Sudah punya akun?':'Belum punya akun?';
  const switchAction=isRegister?'login':'register';
  const switchLabel=isRegister?'Masuk':'Daftar';
  return `<main class="container"><section class="panel authbox" aria-labelledby="auth-title"><h1 id="auth-title">${title}</h1><p class="muted">${subtitle}</p><div id="auth-message" aria-live="polite"></div><form id="auth-form" autocomplete="on">${nameField}<div class="field"><label for="auth-email">Email</label><input id="auth-email" name="email" type="email" placeholder="nama@email.com" autocomplete="email" required></div><div class="field"><label for="auth-password">Password</label><div class="password-field"><input id="auth-password" name="password" type="password" minlength="6" autocomplete="${isRegister?'new-password':'current-password'}" required placeholder="${isRegister?'Buat password minimal 6 karakter':'Masukkan password'}"><button class="password-toggle outline" type="button" data-action="password-toggle" aria-label="Tampilkan password">Lihat</button></div></div><button class="primary" type="submit" style="width:100%">${submitText}</button></form><p style="text-align:center;margin:18px 0 0">${switchText} <button class="soft" type="button" data-action="${switchAction}">${switchLabel}</button></p><div class="actions"><button class="outline" type="button" data-action="landing">← Kembali ke landing page</button></div></section></main>`;
}

function render(){
  current=user();
  let content='';
  if(!current&&!['auth','guide','developer'].includes(view))view='landing';

  if(view==='landing')content=landing();
  else if(view==='guide')content=guidePage();
  else if(view==='developer')content=developerPage();
  else if(view==='auth')content=authPage();
  else if(view==='admin')content=adminDashboard();
  else if(view==='student-view')content=dashboard(true);
  else if(view==='manage-users')content=adminUsers();
  else if(view==='student'||view==='teacher')content=dashboard();
  else if(view==='materials')content=materials();
  else if(view.startsWith('material:'))content=openMaterial(view.split(':')[1]);
  else if(view==='practice')content=`<main class="container main"><div class="panel quiz-card"><h1>Latihan ExcelFun</h1><p>Pilih jenis latihan yang ingin kamu kerjakan. Latihan campuran berisi soal dari semua materi.</p><div class="feature-grid" style="grid-template-columns:repeat(2,1fr)"><div class="feature"><h3>Latihan campuran</h3><p>${db.questions.length} soal dari berbagai topik.</p>${btn('Mulai latihan','primary','start-quiz')}</div><div class="feature"><h3>Latihan per materi</h3><p>Pilih topik dari halaman materi lalu klik Latihan topik ini.</p>${btn('Lihat materi','soft','materials')}</div></div></div></main>`;
  else if(view==='quiz')content=quiz();
  else if(view==='results')content=lastResult?results():(isStaff(user().role)?teacherResults():dashboard());
  else if(view==='history')content=history();
  else if(view.startsWith('review:'))content=review(view.split(':')[1]);
  else if(view==='manage-materials')content=teacherMaterials();
  else if(view==='material-form')content=materialForm(editingMaterial);
  else if(view==='manage-questions')content=teacherQuestions();
  else if(view==='question-form')content=questionForm(window.questionEditing??null);
  else if(view==='results-teacher')content=teacherResults();
  else content=landing();

  $('#app').innerHTML=nav()+content+footer();
}

function setView(v){
  view=v;render();window.scrollTo({top:0,behavior:'smooth'});
}

function requireRole(role){
  const u=user();
  if(!u){authMode='login';setView('auth');return false}
  if(u.role==='admin')return true;
  if(role==='teacher'&&u.role==='teacher')return true;
  if(role==='student'&&u.role==='student')return true;
  setView(u.role==='teacher'?'teacher':u.role==='admin'?'admin':'student');
  return false;
}

function toast(msg){
  let el=$('#auth-message')||$('#app');
  if(el)el.insertAdjacentHTML('afterbegin',`<div class="toast">${esc(msg)}</div>`);
}

function showAuth(mode){authMode=mode;setView('auth')}

function handleAction(action){
  if(action==='guide'){setView('guide');return}
  if(action==='developer'){setView('developer');return}

  if(action==='password-toggle'){
    let input=$('#auth-password'),button=$('[data-action="password-toggle"]');
    if(input){
      let showing=input.type==='password';
      input.type=showing?'text':'password';
      if(button){button.textContent=showing?'Sembunyikan':'Lihat';button.setAttribute('aria-label',showing?'Sembunyikan password':'Tampilkan password')}
    }
    return;
  }

  if(action==='scroll-about'){document.getElementById('about')?.scrollIntoView({behavior:'smooth'});return}

  if(action==='landing'){
    if(firebaseConfigured&&auth?.currentUser)signOut(auth).catch(console.error);
    session='';sessionStorage.removeItem(SESSION);setView('landing');return;
  }

  if(action==='login'||action==='register'){showAuth(action);return}

  if(action==='logout'){
    if(firebaseConfigured&&auth?.currentUser)signOut(auth).catch(console.error);
    session='';sessionStorage.removeItem(SESSION);setView('landing');return;
  }

  if(action==='admin'){if(user()?.role==='admin')setView('admin');else setView(user()?.role==='teacher'?'teacher':'student');return}
  if(action==='manage-users'){if(user()?.role==='admin')setView('manage-users');else setView(user()?.role==='teacher'?'teacher':'student');return}
  if(action==='student'){setView(user()?.role==='admin'?'student-view':'student');return}
  if(action==='student-view'){if(user()?.role==='admin')setView('student-view');else setView('student');return}
  if(action==='teacher'){if(isStaff(user()?.role))setView('teacher');else setView('student');return}

  if(action==='materials'){if(requireRole('student'))setView('materials');return}
  if(action==='practice'){if(requireRole('student'))setView('practice');return}
  if(action==='history'){if(requireRole('student'))setView('history');return}
  if(action==='manage-materials'){if(requireRole('teacher'))setView('manage-materials');return}
  if(action==='manage-questions'){if(requireRole('teacher'))setView('manage-questions');return}
  if(action==='results'){if(requireRole('teacher'))setView('results-teacher');return}

  if(action==='add-material'){
    if(requireRole('teacher')){editingMaterial=null;setView('material-form')}
    return;
  }

  if(action==='add-question'){
    if(requireRole('teacher')){window.questionEditing=null;setView('question-form')}
    return;
  }

  if(action==='start-quiz'){if(requireRole('student'))startQuiz('all');return}

  if(action==='quiz-back'){
    if(quizIndex>0){quizIndex--;render()}
    return;
  }

  if(action==='quiz-next'){
    let checked=$('input[name="quizanswer"]:checked');
    if(checked)quizAnswers[quizIndex]=Number(checked.value);
    if(quizAnswers[quizIndex]==null){toast('Pilih jawaban terlebih dahulu.');return}
    if(quizIndex<quizQuestions.length-1){quizIndex++;render()}else quizEnd();
    return;
  }

  if(action.startsWith('open-material:')){
    if(requireRole('student'))setView('material:'+action.split(':')[1]);
    return;
  }

  if(action.startsWith('practice-topic:')){
    if(requireRole('student'))startQuiz(action.split(':')[1]);
    return;
  }

  if(action.startsWith('review:')){
    if(requireRole('student'))setView(action);
    return;
  }

  if(action.startsWith('edit-material:')){
    if(requireRole('teacher')){editingMaterial=action.split(':')[1];setView('material-form')}
    return;
  }

  if(action.startsWith('toggle-material:')){
    if(requireRole('teacher')){
      let m=db.materials.find(x=>x.id===action.split(':')[1]);
      if(m){m.published=m.published===false?true:false;save();render()}
    }
    return;
  }

  if(action.startsWith('delete-material:')){
    if(requireRole('teacher')){
      let id=action.split(':')[1];
      if(confirm('Hapus materi ini?')){
        db.materials=db.materials.filter(m=>m.id!==id);
        db.questions=db.questions.filter(q=>q.topic!==id);
        save();render();
      }
    }
    return;
  }

  if(action.startsWith('edit-question:')){
    if(requireRole('teacher')){window.questionEditing=Number(action.split(':')[1]);setView('question-form')}
    return;
  }

  if(action.startsWith('delete-question:')){
    if(requireRole('teacher')){
      let idx=Number(action.split(':')[1]);
      if(confirm('Hapus soal ini?')){db.questions.splice(idx,1);save();render()}
    }
    return;
  }
}

$('#app').addEventListener('click',e=>{
  let b=e.target.closest('[data-action]');
  if(!b)return;
  handleAction(b.dataset.action);
});

$('#app').addEventListener('submit',async e=>{
  e.preventDefault();
  let form=e.target;

  if(form.id==='auth-form'){
    let fd=new FormData(form),
    email=String(fd.get('email')||'').trim().toLowerCase(),
    password=String(fd.get('password')||''),
    name=String(fd.get('name')||'').trim();

    if(!firebaseConfigured){
      $('#auth-message').innerHTML='<div class="notice">Firebase belum dikonfigurasi. Isi js/firebase-config.js terlebih dahulu.</div>';
      return;
    }

    try{
      if(authMode==='register'){
        if(name.length<2){
          $('#auth-message').innerHTML='<div class="notice">Nama lengkap wajib diisi.</div>';
          return;
        }

        const credential=await createUserWithEmailAndPassword(auth,email,password);
        await setDoc(doc(firestoreDb,'users',credential.user.uid),{
          name,email,role:'student',createdAt:new Date().toISOString()
        });
      }else{
        await signInWithEmailAndPassword(auth,email,password);
      }
    }catch(error){
      const messages={
        'auth/email-already-in-use':'Email sudah terdaftar.',
        'auth/invalid-credential':'Email atau password salah.',
        'auth/weak-password':'Password minimal 6 karakter.',
        'auth/too-many-requests':'Terlalu banyak percobaan. Coba lagi nanti.',
        'auth/invalid-email':'Format email tidak valid.'
      };
      $('#auth-message').innerHTML=`<div class="notice">${esc(messages[error.code]||'Autentikasi gagal. '+error.message)}</div>`;
    }
    return;
  }

  if(form.id==='material-form'){
    let fd=new FormData(form),
    title=String(fd.get('title')).trim(),
    short=String(fd.get('short')).trim(),
    icon=String(fd.get('icon')||'▤'),
    content=String(fd.get('content'));

    if(editingMaterial){
      let m=db.materials.find(x=>x.id===editingMaterial);
      if(m)Object.assign(m,{title,short,icon,content});
    }else{
      db.materials.push({id:'mat_'+Date.now(),title,short,icon,content,published:true});
    }

    save();
    setView('manage-materials');
    return;
  }

  if(form.id==='question-form'){
    let fd=new FormData(form),
    q={
      id:'q_'+Date.now(),
      topic:String(fd.get('topic')),
      q:String(fd.get('q')).trim(),
      opts:[0,1,2,3].map(i=>String(fd.get('opt'+i))),
      a:Number(fd.get('a')),
      exp:String(fd.get('exp')).trim()
    },
    index=form.dataset.index;

    if(index!=='')db.questions[Number(index)]=q;
    else db.questions.push(q);

    save();
    setView('manage-questions');
    return;
  }
});

$('#app').addEventListener('change',async e=>{
  if(e.target.matches('[data-user-role]')){
    if(user()?.role!=='admin'){toast('Hanya Admin yang dapat mengubah role akun.');render();return}
    const targetId=e.target.dataset.userRole,role=e.target.value;
    const target=db.users.find(x=>x.id===targetId);
    if(!target||targetId===user().id){toast('Role akun Admin yang sedang digunakan tidak dapat diubah di sini.');render();return}
    try{
      await setDoc(doc(firestoreDb,'users',targetId),{role},{merge:true});
      target.role=role;
      localStorage.setItem(KEY,JSON.stringify(db));
      toast('Role akun berhasil diperbarui.');
    }catch(err){
      console.error('Gagal mengubah role:',err);
      toast('Gagal mengubah role. Periksa Firestore Rules.');
      render();
    }
    return;
  }

  if(e.target.name==='quizanswer'){
    let idx=Number(e.target.value);
    quizAnswers[quizIndex]=idx;
    let q=quizQuestions[quizIndex],fb=$('#quizfeedback');

    if(fb){
      fb.innerHTML=`<div class="feedback ${idx===q.a?'correct':'wrong'}"><strong>${idx===q.a?'Jawaban benar!':'Belum tepat.'}</strong><div>${esc(q.exp)}</div></div>`;
    }
  }
});

// Firebase session and Firestore data
if(!firebaseConfigured){
  render();
  toast('Firebase belum dikonfigurasi. Isi js/firebase-config.js sebelum login/register.');
}else{
  onAuthStateChanged(auth,async fbUser=>{
    if(!fbUser){
      session='';current=null;view='landing';render();
      return;
    }

    try{
      let snap=await getDoc(doc(firestoreDb,'users',fbUser.uid));

      for(let retry=0;!snap.exists()&&retry<4;retry++){
        await new Promise(resolve=>setTimeout(resolve,300));
        snap=await getDoc(doc(firestoreDb,'users',fbUser.uid));
      }

      if(!snap.exists()){
        await signOut(auth);
        toast('Profil akun tidak ditemukan. Hubungi pengelola.');
        return;
      }

      const profile=snap.data();
      const activeProfile={
        id:fbUser.uid,
        name:profile.name,
        email:fbUser.email,
        role:profile.role||'student'
      };

      db.users=[activeProfile];
      session=fbUser.uid;
      sessionStorage.setItem(SESSION,session);
      await loadCloudFor(activeProfile);
      view=activeProfile.role==='admin'?'admin':activeProfile.role==='teacher'?'teacher':'student';
      render();

    }catch(err){
      console.error('Firebase bootstrap error:',err);
      render();
      toast('Gagal memuat data Firebase. Periksa koneksi dan Firestore Rules.');
    }
  });
}

})();