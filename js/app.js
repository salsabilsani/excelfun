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
  const u=user();
  if(!u)return;

  if(isStaff(u.role)){
    const mats=await getDocs(collection(firestoreDb,'materials'));
    const keepM=new Set(db.materials.map(m=>m.id));

    for(const snap of mats.docs){
      if(!keepM.has(snap.id))await deleteDoc(snap.ref);
    }

    for(const m of db.materials){
      await setDoc(doc(firestoreDb,'materials',m.id),m);
    }

    const qs=await getDocs(collection(firestoreDb,'questions'));
    const keepQ=new Set(db.questions.map((q,i)=>q.id||('q_'+i)));

    for(const snap of qs.docs){
      if(!keepQ.has(snap.id))await deleteDoc(snap.ref);
    }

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

  const attemptsRef=staff
    ?collection(firestoreDb,'results')
    :query(collection(firestoreDb,'results'),where('uid','==',profile.id));

  try{
    const materialsRef=staff
      ?collection(firestoreDb,'materials')
      :query(collection(firestoreDb,'materials'),where('published','==',true));

    const matSnap=await getDocs(materialsRef);
    const cloudMaterials=matSnap.docs.map(d=>({...d.data(),id:d.id}));

    db.materials=cloudMaterials.length
      ?cloudMaterials
      :(staff?savedMaterials:savedMaterials.filter(m=>m.published!==false));
  }catch(err){
    console.warn('Gagal mengambil materi dari Firestore:',err);
    db.materials=savedMaterials;
  }

  try{
    const qSnap=await getDocs(collection(firestoreDb,'questions'));
    const cloudQuestions=qSnap.docs.map(d=>({...d.data(),id:d.id}));
    db.questions=cloudQuestions.length?cloudQuestions:savedQuestions;
  }catch(err){
    console.warn('Gagal mengambil soal dari Firestore:',err);
    db.questions=savedQuestions;
  }

  try{
    const attSnap=await getDocs(attemptsRef);
    const cloudAttempts=attSnap.docs.map(d=>({...d.data(),id:d.id}));

    db.attempts=cloudAttempts.length
      ?cloudAttempts
      :savedAttempts.filter(a=>staff||a.uid===profile.id);
  }catch(err){
    console.warn('Gagal mengambil hasil dari Firestore:',err);
    db.attempts=savedAttempts.filter(a=>staff||a.uid===profile.id);
  }

  if(staff){
    try{
      const usersSnap=await getDocs(collection(firestoreDb,'users'));
      db.users=usersSnap.docs.map(d=>({id:d.id,...d.data()}));

      // Pertahankan role Admin/Guru yang sudah dikenali.
      db.users=db.users.map(u=>u.id===profile.id?{...u,...profile}:u);
      if(!db.users.some(u=>u.id===profile.id))db.users.push(profile);
    }catch(err){
      console.warn('Gagal mengambil data pengguna:',err);
      db.users=[profile];
    }
  }else{
    db.users=[profile];
  }

  localStorage.setItem(KEY,JSON.stringify(db));
}

function user(){return db.users.find(u=>u.id===session)||null}
function isStaff(role){return role==='teacher'||role==='admin'}

function esc(s=''){
  return String(s).replace(/[&<>"']/g,c=>({
    '&':'&amp;',
    '<':'&lt;',
    '>':'&gt;',
    '"':'&quot;',
    "'":'&#39;'
  }[c]))
}

function btn(text,cls='primary',onclick){
  return `<button class="${cls}" data-action="${onclick}">${text}</button>`
}

function nav(){
  const u=user();

  if(!u){
    return `<header class="topbar">
      <div class="container topbar-inner">
        <div class="brand"><span class="brand-icon">EF</span> ExcelFun</div>
        <div class="toplinks">
          <button data-action="scroll-about">Tentang</button>
          ${btn('Masuk','outline','login')}
          ${btn('Daftar','primary','register')}
        </div>
      </div>
    </header>`;
  }

  const staff=isStaff(u.role);

  const links=staff
    ?[
      ['teacher',u.role==='admin'?'Dashboard Admin':'Dashboard'],
      ['manage-materials','Kelola Materi'],
      ['manage-questions','Kelola Soal'],
      ['results','Hasil Siswa']
    ]
    :[
      ['student','Dashboard'],
      ['materials','Materi'],
      ['practice','Latihan'],
      ['history','Riwayat']
    ];

  const roleLabel=u.role==='admin'
    ?'Admin'
    :u.role==='teacher'
      ?'Guru'
      :'Siswa';

  return `<header class="topbar">
    <div class="container topbar-inner">
      <div class="brand"><span class="brand-icon">EF</span> ExcelFun</div>
      <div class="toplinks">
        ${links.map(([v,t])=>
          `<button class="${view===v||(v==='results'&&view==='results-teacher')?'active':''}" data-action="${v}">${t}</button>`
        ).join('')}
      </div>
      <div class="profile-chip">
        <span class="avatar">${esc((u.name||roleLabel).slice(0,1).toUpperCase())}</span>
        <span>${esc((u.name||roleLabel).split(' ')[0])} · ${roleLabel}</span>
        ${btn('Keluar','outline','logout')}
      </div>
    </div>
  </header>`;
}

function landing(){
  return `<main class="container">
    <section class="hero">
      <div>
        <div class="eyebrow">Media belajar interaktif</div>
        <h1>Belajar Excel<br>jadi lebih seru.</h1>
        <p>Kenali fitur dan rumus dasar Microsoft Excel melalui materi ringkas, contoh, serta latihan yang bisa kamu kerjakan sesuai kecepatan belajarmu.</p>
        <div class="hero-actions">
          ${btn('Masuk ke ExcelFun','primary','login')}
          ${btn('Buat akun','outline','register')}
        </div>
      </div>
      <div class="hero-art">
        <div class="sheet">
          <div class="sheet-title">Contoh lembar kerja</div>
          <table>
            <tr><th></th><th>A</th><th>B</th><th>C</th></tr>
            <tr><td>1</td><td>Nama</td><td>Nilai</td><td>Hasil</td></tr>
            <tr><td>2</td><td>Ani</td><td>85</td><td>✓</td></tr>
            <tr><td>3</td><td>Budi</td><td>90</td><td>✓</td></tr>
            <tr><td>4</td><td>Siti</td><td>75</td><td>✓</td></tr>
          </table>
          <div style="margin-top:12px;color:#26784f;font-weight:800">Σ =SUM(B2:B4)</div>
        </div>
      </div>
    </section>
    <section class="landing-sections" id="about">
      <div class="section-title">
        <div>
          <h2>Belajar dengan cara yang sederhana</h2>
          <p>Mulai dari konsep dasar, lalu coba langsung lewat latihan.</p>
        </div>
      </div>
      <div class="feature-grid">
        <article class="feature">
          <div class="feature-icon">▤</div>
          <h3>Materi ringkas</h3>
          <p>Pelajari konsep Excel melalui penjelasan dan contoh sederhana.</p>
        </article>
        <article class="feature">
          <div class="feature-icon">✎</div>
          <h3>Latihan interaktif</h3>
          <p>Uji pemahaman melalui soal pilihan ganda dan feedback.</p>
        </article>
        <article class="feature">
          <div class="feature-icon">↗</div>
          <h3>Pantau hasil belajar</h3>
          <p>Lihat nilai dan riwayat latihan setelah masuk akun.</p>
        </article>
      </div>
    </section>
  </main>
  <footer class="footer">ExcelFun · Belajar Excel Jadi Seru</footer>`;
}

function dashboard(){
  const u=user();
  const mine=db.attempts.filter(a=>a.uid===u.id);
  const avg=mine.length?Math.round(mine.reduce((s,a)=>s+a.score,0)/mine.length):0;
  const latest=mine[0];

  const roleLabel=u.role==='admin'
    ?'Admin'
    :u.role==='teacher'
      ?'Guru'
      :'Siswa';

  if(isStaff(u.role)){
    return `<main class="container main">
      <div class="welcome">
        <div>
          <h1>Halo, ${esc(u.name)}! 👋</h1>
          <p>Selamat datang di panel ${roleLabel} ExcelFun.</p>
        </div>
        <span class="badge green">${roleLabel}</span>
      </div>
      ${teacherDash()}
    </main>`;
  }

  return `<main class="container main">
    <div class="welcome">
      <div>
        <h1>Halo, ${esc(u.name)}! 👋</h1>
        <p>Selamat datang kembali. Siap belajar Excel hari ini?</p>
      </div>
      <span class="badge green">Siswa</span>
    </div>
    <div class="statgrid">
      <div class="panel stat">
        <div class="stat-symbol">✎</div>
        <div>
          <div class="stat-number">${mine.length}</div>
          <div class="stat-label">Latihan selesai</div>
        </div>
      </div>
      <div class="panel stat">
        <div class="stat-symbol">%</div>
        <div>
          <div class="stat-number">${avg}%</div>
          <div class="stat-label">Rata-rata nilai</div>
        </div>
      </div>
      <div class="panel stat">
        <div class="stat-symbol">▤</div>
        <div>
          <div class="stat-number">${db.materials.filter(m=>m.published!==false).length}</div>
          <div class="stat-label">Materi tersedia</div>
        </div>
      </div>
    </div>
    <div class="twocol">
      <section>
        <div class="section-title">
          <div>
            <h2>Mulai belajar</h2>
            <p>Pilih kegiatan yang ingin kamu lakukan.</p>
          </div>
        </div>
        <div class="feature-grid" style="grid-template-columns:repeat(2,1fr)">
          <div class="feature">
            <div class="feature-icon">▤</div>
            <h3>Materi</h3>
            <p>Lihat semua materi ExcelFun.</p>
            <div style="margin-top:15px">${btn('Lihat materi','primary','materials')}</div>
          </div>
          <div class="feature">
            <div class="feature-icon">✎</div>
            <h3>Latihan</h3>
            <p>Kerjakan soal dan cek pemahamanmu.</p>
            <div style="margin-top:15px">${btn('Mulai latihan','soft','practice')}</div>
          </div>
        </div>
      </section>
      <section>
        <div class="section-title"><div><h2>Aktivitas terakhir</h2></div></div>
        <div class="panel">
          ${latest
            ?`<div class="history-item">
                <div>
                  <strong>Latihan ExcelFun</strong>
                  <div class="small muted">${new Date(latest.date).toLocaleString('id-ID')}</div>
                </div>
                <span class="badge green">${latest.score}%</span>
              </div>
              ${btn('Lihat riwayat','outline','history')}`
            :`<div class="empty">Belum ada aktivitas.<br>Yuk, mulai latihan pertamamu!</div>
              ${btn('Mulai latihan','primary','practice')}`}
        </div>
      </section>
    </div>
  </main>`;
}

function teacherDash(){
  return `<div class="statgrid">
    <div class="panel stat">
      <div class="stat-symbol">▤</div>
      <div>
        <div class="stat-number">${db.materials.length}</div>
        <div class="stat-label">Total materi</div>
      </div>
    </div>
    <div class="panel stat">
      <div class="stat-symbol">?</div>
      <div>
        <div class="stat-number">${db.questions.length}</div>
        <div class="stat-label">Total soal</div>
      </div>
    </div>
    <div class="panel stat">
      <div class="stat-symbol">✓</div>
      <div>
        <div class="stat-number">${db.attempts.length}</div>
        <div class="stat-label">Pengerjaan siswa</div>
      </div>
    </div>
  </div>
  <div class="section-title">
    <div>
      <h2>Pengelolaan pembelajaran</h2>
      <p>Tambah dan perbarui konten pembelajaran ExcelFun.</p>
    </div>
  </div>
  <div class="feature-grid">
    <div class="feature">
      <div class="feature-icon">▤</div>
      <h3>Materi</h3>
      <p>Kelola topik dan konten materi.</p>
      ${btn('Kelola materi','primary','manage-materials')}
    </div>
    <div class="feature">
      <div class="feature-icon">?</div>
      <h3>Bank soal</h3>
      <p>Kelola pertanyaan latihan.</p>
      ${btn('Kelola soal','soft','manage-questions')}
    </div>
    <div class="feature">
      <div class="feature-icon">▣</div>
      <h3>Hasil siswa</h3>
      <p>Review hasil pengerjaan yang tersimpan.</p>
      ${btn('Lihat hasil','outline','results')}
    </div>
  </div>`;
}

function materials(){
  let list=db.materials.filter(m=>m.published!==false);

  return `<main class="container main">
    <div class="welcome">
      <div>
        <h1>Materi pembelajaran</h1>
        <p>Pelajari dasar-dasar Excel dari topik berikut.</p>
      </div>
    </div>
    <div class="topic-grid">
      ${list.map((m,i)=>`<article class="panel topic">
        <div class="iconbox">${esc(m.icon||'▤')}</div>
        <h3>${esc(m.title)}</h3>
        <p>${esc(m.short||'Materi pembelajaran ExcelFun')}</p>
        <div class="topic-footer">
          <span class="badge">Materi ${i+1}</span>
          ${btn('Pelajari','soft',`open-material:${m.id}`)}
        </div>
      </article>`).join('')}
    </div>
  </main>`;
}

function openMaterial(id){
  let m=db.materials.find(x=>x.id===id);
  if(!m){view='materials';render();return}

  return `<main class="container main">
    <div class="content-layout">
      <aside class="panel side-panel">
        <h3>Daftar materi</h3>
        <div class="side-nav">
          ${db.materials.filter(x=>x.published!==false).map(x=>
            `<button class="${x.id===id?'active':''}" data-action="open-material:${x.id}">${esc(x.title)}</button>`
          ).join('')}
        </div>
        ${btn('← Kembali ke materi','outline','materials')}
      </aside>
      <article class="panel lesson-content">
        <h1>${esc(m.title)}</h1>
        <p class="muted">Materi ExcelFun</p>
        ${m.content||`<p>${esc(m.short||'')}</p>`}
        <div class="actions">
          ${btn('Latihan topik ini','primary',`practice-topic:${id}`)}
          ${btn('Kembali ke daftar','outline','materials')}
        </div>
      </article>
    </div>
  </main>`;
}

function history(){
  let mine=db.attempts.filter(a=>a.uid===user().id);

  return `<main class="container main">
    <div class="welcome">
      <div>
        <h1>Riwayat latihan</h1>
        <p>Catatan hasil latihan yang pernah kamu kerjakan.</p>
      </div>
    </div>
    <div class="panel">
      ${mine.length
        ?mine.map((a,i)=>`<div class="history-item">
            <div>
              <strong>Latihan ${mine.length-i}</strong>
              <div class="small muted">${new Date(a.date).toLocaleString('id-ID')} · ${a.correct}/${a.total} benar</div>
            </div>
            <div class="actions">
              <span class="badge green">${a.score}%</span>
              ${btn('Review','outline',`review:${a.id}`)}
            </div>
          </div>`).join('')
        :`<div class="empty">Belum ada riwayat latihan yang tersimpan.</div>`}
    </div>
  </main>`;
}

function review(id){
  let a=db.attempts.find(x=>x.id===id);
  if(!a)return history();

  return `<main class="container main">
    <div class="welcome">
      <div>
        <h1>Review latihan</h1>
        <p>${new Date(a.date).toLocaleString('id-ID')}</p>
      </div>
      ${btn('Kembali ke riwayat','outline','history')}
    </div>
    <div class="panel">
      <div class="result-score">${a.score}%</div>
      <p>${a.correct} dari ${a.total} jawaban benar</p>
      ${a.items.map((item,i)=>`<div class="review">
        <h4>${i+1}. ${esc(item.q)}</h4>
        <p class="answer-correct">Jawaban benar: ${esc(item.opts[item.a])}</p>
        <p class="${item.chosen===item.a?'answer-correct':'answer-selected'}">Jawabanmu: ${esc(item.chosen===null?'Belum dijawab':item.opts[item.chosen])}</p>
        <p class="muted">${esc(item.exp)}</p>
      </div>`).join('')}
    </div>
  </main>`;
}

function startQuiz(topic='all'){
  let source=db.questions.filter(q=>topic==='all'||q.topic===topic);
  if(!source.length)source=db.questions;

  quizQuestions=source;
  quizIndex=0;
  quizAnswers=Array(source.length).fill(null);
  lastResult=null;
  view='quiz';
  render();
}

function quiz(){
  if(quizIndex>=quizQuestions.length)return quizEnd();

  let q=quizQuestions[quizIndex],chosen=quizAnswers[quizIndex];

  return `<main class="container main">
    <div class="panel quiz-card">
      <div class="question-meta">
        <span>Latihan ExcelFun</span>
        <span>Soal ${quizIndex+1} dari ${quizQuestions.length}</span>
      </div>
      <div class="quiz-progress">
        <div style="width:${Math.round((quizIndex/quizQuestions.length)*100)}%"></div>
      </div>
      <h2 id="qtext">${esc(q.q)}</h2>
      <div id="options">
        ${q.opts.map((o,i)=>`<label class="option">
          <input type="radio" name="quizanswer" value="${i}" ${chosen===i?'checked':''}>
          <span>${esc(o)}</span>
        </label>`).join('')}
      </div>
      <div id="quizfeedback"></div>
      <div class="actions" style="justify-content:space-between">
        <button class="outline" data-action="quiz-back" ${quizIndex===0?'disabled':''}>Sebelumnya</button>
        <button class="primary" data-action="quiz-next">${quizIndex===quizQuestions.length-1?'Selesaikan':'Berikutnya'}</button>
      </div>
    </div>
  </main>`;
}

function quizEnd(){
  if(!quizQuestions.length){
    view='practice';
    render();
    return;
  }

  let correct=quizQuestions.reduce((s,q,i)=>s+(quizAnswers[i]===q.a?1:0),0),
  score=Math.round(correct/quizQuestions.length*100),
  items=quizQuestions.map((q,i)=>({...q,chosen:quizAnswers[i]}));

  let result={
    id:'attempt_'+Date.now(),
    uid:user().id,
    date:new Date().toISOString(),
    score,
    correct,
    total:quizQuestions.length,
    items
  };

  db.attempts.unshift(result);
  save();
  lastResult=result;
  view='results';
  render();
  return '';
}

function results(){
  let a=lastResult;

  return `<main class="container main">
    <div class="panel quiz-card" style="text-align:center">
      <div class="badge green">Latihan selesai</div>
      <h1>Hasil latihanmu</h1>
      <div class="result-score">${a.score}%</div>
      <p>${a.correct} jawaban benar dari ${a.total} soal.</p>
      <p>${a.score>=80?'Bagus! Kamu sudah memahami banyak materi.':a.score>=60?'Cukup baik! Yuk, review lagi beberapa materi.':'Terus berlatih! Pelajari materi dan coba lagi.'}</p>
      <div class="actions" style="justify-content:center">
        ${btn('Review jawaban','soft',`review:${a.id}`)}
        ${btn('Coba lagi','primary','practice')}
        ${btn('Dashboard','outline','student')}
      </div>
    </div>
  </main>`;
}

function teacherMaterials(){
  return `<main class="container main">
    <div class="welcome">
      <div>
        <h1>Kelola Materi</h1>
        <p>Konten materi yang akan ditampilkan kepada siswa.</p>
      </div>
      ${btn('+ Tambah materi','primary','add-material')}
    </div>
    <div class="panel">
      ${db.materials.map(m=>`<div class="content-item">
        <div>
          <h3>${esc(m.title)}</h3>
          ${m.published===false?'<span class="badge">Draft</span>':''}
          <p>${esc(m.short||'')}</p>
        </div>
        <div class="actions">
          ${btn('Edit','soft',`edit-material:${m.id}`)}
          ${btn(m.published===false?'Publish':'Unpublish','outline',`toggle-material:${m.id}`)}
          ${btn('Hapus','danger',`delete-material:${m.id}`)}
        </div>
      </div>`).join('')}
    </div>
  </main>`;
}

function materialForm(id=null){
  let m=id?db.materials.find(x=>x.id===id):null;
  editingMaterial=id;

  return `<main class="container main">
    <div class="panel" style="max-width:800px;margin:auto">
      <h1>${m?'Edit materi':'Tambah materi'}</h1>
      <form id="material-form">
        <div class="field">
          <label>Judul materi</label>
          <input name="title" required value="${esc(m?.title||'')}">
        </div>
        <div class="field">
          <label>Deskripsi singkat</label>
          <input name="short" required value="${esc(m?.short||'')}">
        </div>
        <div class="field">
          <label>Ikon / simbol</label>
          <input name="icon" maxlength="4" value="${esc(m?.icon||'▤')}">
        </div>
        <div class="field">
          <label>Isi materi (HTML sederhana: paragraf, heading, tabel)</label>
          <textarea name="content" required>${m?.content||''}</textarea>
          <p class="small muted">Prototype mengizinkan konten HTML sederhana untuk demo. Saat online, konten perlu sanitasi sebelum ditampilkan.</p>
        </div>
        <div class="actions">
          <button class="primary" type="submit">Simpan materi</button>
          ${btn('Batal','outline','manage-materials')}
        </div>
      </form>
    </div>
  </main>`;
}

function teacherQuestions(){
  return `<main class="container main">
    <div class="welcome">
      <div>
        <h1>Kelola Soal</h1>
        <p>Bank soal latihan yang tersedia untuk siswa.</p>
      </div>
      ${btn('+ Tambah soal','primary','add-question')}
    </div>
    <div class="panel">
      ${db.questions.map((q,i)=>`<div class="content-item">
        <div>
          <h3>${i+1}. ${esc(q.q)}</h3>
          <p class="muted">Topik: ${esc(q.topic)}</p>
          <p>Jawaban benar: ${esc(q.opts[q.a])}</p>
        </div>
        <div class="actions">
          ${btn('Edit','soft',`edit-question:${i}`)}
          ${btn('Hapus','danger',`delete-question:${i}`)}
        </div>
      </div>`).join('')}
    </div>
  </main>`;
}

function questionForm(index=null){
  let q=index!==null?db.questions[index]:null;

  return `<main class="container main">
    <div class="panel" style="max-width:800px;margin:auto">
      <h1>${q?'Edit soal':'Tambah soal'}</h1>
      <form id="question-form" data-index="${index===null?'':index}">
        <div class="field">
          <label>Topik</label>
          <select name="topic">
            ${['range','sum','average','max','min','mixed'].map(t=>`<option ${q?.topic===t?'selected':''} value="${t}">${t.toUpperCase()}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Pertanyaan</label>
          <textarea name="q" required>${esc(q?.q||'')}</textarea>
        </div>
        ${[0,1,2,3].map(i=>`<div class="field">
          <label>Opsi ${String.fromCharCode(65+i)}</label>
          <input name="opt${i}" required value="${esc(q?.opts[i]||'')}">
        </div>`).join('')}
        <div class="field">
          <label>Index jawaban benar (0=A, 1=B, 2=C, 3=D)</label>
          <select name="a">
            ${[0,1,2,3].map(i=>`<option value="${i}" ${q?.a===i?'selected':''}>${String.fromCharCode(65+i)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Penjelasan jawaban</label>
          <textarea name="exp" required>${esc(q?.exp||'')}</textarea>
        </div>
        <div class="actions">
          <button class="primary" type="submit">Simpan soal</button>
          ${btn('Batal','outline','manage-questions')}
        </div>
      </form>
    </div>
  </main>`;
}

function teacherResults(){
  let attempts=db.attempts;

  return `<main class="container main">
    <div class="welcome">
      <div>
        <h1>Hasil siswa</h1>
        <p>Ringkasan pengerjaan yang tersimpan pada demo ini.</p>
      </div>
    </div>
    <div class="panel">
      ${attempts.length
        ?attempts.map(a=>{
          let u=db.users.find(x=>x.id===a.uid);
          return `<div class="history-item">
            <div>
              <strong>${esc(u?.name||'Akun siswa')}</strong>
              <div class="small muted">${new Date(a.date).toLocaleString('id-ID')} · ${a.correct}/${a.total} benar</div>
            </div>
            <span class="badge green">${a.score}%</span>
          </div>`;
        }).join('')
        :`<div class="empty">Belum ada hasil pengerjaan.</div>`}
    </div>
  </main>`;
}

function authPage(){
  const isRegister=authMode==='register';

  const nameField=isRegister
    ?`<div class="field">
        <label for="auth-name">Nama lengkap</label>
        <input id="auth-name" name="name" type="text" placeholder="Masukkan nama lengkap" autocomplete="name" required>
      </div>`
    :'';

  const title=isRegister?'Buat akun ExcelFun':'Selamat datang kembali';
  const subtitle=isRegister?'Daftar akun siswa untuk mulai belajar.':'Masuk untuk melanjutkan belajar.';
  const submitText=isRegister?'Daftar sebagai siswa':'Masuk';
  const switchText=isRegister?'Sudah punya akun?':'Belum punya akun?';
  const switchAction=isRegister?'login':'register';
  const switchLabel=isRegister?'Masuk':'Daftar';

  return `<main class="container">
    <section class="panel authbox" aria-labelledby="auth-title">
      <h1 id="auth-title">${title}</h1>
      <p class="muted">${subtitle}</p>
      <div id="auth-message" aria-live="polite"></div>
      <form id="auth-form" autocomplete="on">
        ${nameField}
        <div class="field">
          <label for="auth-email">Email</label>
          <input id="auth-email" name="email" type="email" placeholder="nama@email.com" autocomplete="email" required>
        </div>
        <div class="field">
          <label for="auth-password">Password</label>
          <div class="password-field">
            <input id="auth-password" name="password" type="password" minlength="6" autocomplete="${isRegister?'new-password':'current-password'}" required placeholder="${isRegister?'Buat password minimal 6 karakter':'Masukkan password'}">
            <button class="password-toggle outline" type="button" data-action="password-toggle" aria-label="Tampilkan password">Lihat</button>
          </div>
        </div>
        <button class="primary" type="submit" style="width:100%">${submitText}</button>
      </form>
      <p style="text-align:center;margin:18px 0 0">${switchText} <button class="soft" type="button" data-action="${switchAction}">${switchLabel}</button></p>
      <div class="actions">
        <button class="outline" type="button" data-action="landing">← Kembali ke landing page</button>
      </div>
    </section>
  </main>`;
}

function render(){
  current=user();
  let content='';

  if(!current&&view!=='auth')view='landing';

  if(view==='landing')content=landing();
  else if(view==='auth')content=authPage();
  else if(view==='student'||view==='teacher')content=dashboard();
  else if(view==='materials')content=materials();
  else if(view.startsWith('material:'))content=openMaterial(view.split(':')[1]);
  else if(view==='practice')content=`<main class="container main">
    <div class="panel quiz-card">
      <h1>Latihan ExcelFun</h1>
      <p>Pilih jenis latihan yang ingin kamu kerjakan. Latihan campuran berisi soal dari semua materi.</p>
      <div class="feature-grid" style="grid-template-columns:repeat(2,1fr)">
        <div class="feature">
          <h3>Latihan campuran</h3>
          <p>${db.questions.length} soal dari berbagai topik.</p>
          ${btn('Mulai latihan','primary','start-quiz')}
        </div>
        <div class="feature">
          <h3>Latihan per materi</h3>
          <p>Pilih topik dari halaman materi lalu klik Latihan topik ini.</p>
          ${btn('Lihat materi','soft','materials')}
        </div>
      </div>
    </div>
  </main>`;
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

  $('#app').innerHTML=nav()+content;
}

function setView(v){
  view=v;
  render();
  window.scrollTo({top:0,behavior:'smooth'});
}

function requireRole(role){
  const u=user();

  if(!u){
    authMode='login';
    setView('auth');
    return false;
  }

  if(role==='teacher'&&isStaff(u.role))return true;
  if(role==='student'&&u.role==='student')return true;

  setView(isStaff(u.role)?'teacher':'student');
  return false;
}

function toast(msg){
  let el=$('#auth-message')||$('#app');
  if(el)el.insertAdjacentHTML('afterbegin',`<div class="toast">${esc(msg)}</div>`);
}

function showAuth(mode){
  authMode=mode;
  setView('auth');
}

function handleAction(action){
  if(action==='password-toggle'){
    let input=$('#auth-password'),
    button=$('[data-action="password-toggle"]');

    if(input){
      let showing=input.type==='password';
      input.type=showing?'text':'password';

      if(button){
        button.textContent=showing?'Sembunyikan':'Lihat';
        button.setAttribute('aria-label',showing?'Sembunyikan password':'Tampilkan password');
      }
    }
    return;
  }

  if(action==='scroll-about'){
    document.getElementById('about')?.scrollIntoView({behavior:'smooth'});
    return;
  }

  if(action==='landing'){
    if(firebaseConfigured&&auth?.currentUser)signOut(auth).catch(console.error);
    session='';
    sessionStorage.removeItem(SESSION);
    setView('landing');
    return;
  }

  if(action==='login'||action==='register'){
    showAuth(action);
    return;
  }

  if(action==='logout'){
    if(firebaseConfigured&&auth?.currentUser)signOut(auth).catch(console.error);
    session='';
    sessionStorage.removeItem(SESSION);
    setView('landing');
    return;
  }

  if(action==='student'){
    setView(isStaff(user()?.role)?'teacher':'student');
    return;
  }

  if(action==='teacher'){
    setView(isStaff(user()?.role)?'teacher':'student');
    return;
  }

  if(action==='materials'){
    if(requireRole('student'))setView('materials');
    return;
  }

  if(action==='practice'){
    if(requireRole('student'))setView('practice');
    return;
  }

  if(action==='history'){
    if(requireRole('student'))setView('history');
    return;
  }

  if(action==='manage-materials'){
    if(requireRole('teacher'))setView('manage-materials');
    return;
  }

  if(action==='manage-questions'){
    if(requireRole('teacher'))setView('manage-questions');
    return;
  }

  if(action==='results'){
    if(requireRole('teacher'))setView('results-teacher');
    return;
  }

  if(action==='add-material'){
    if(requireRole('teacher')){
      editingMaterial=null;
      setView('material-form');
    }
    return;
  }

  if(action==='add-question'){
    if(requireRole('teacher')){
      window.questionEditing=null;
      setView('question-form');
    }
    return;
  }

  if(action==='start-quiz'){
    if(requireRole('student'))startQuiz('all');
    return;
  }

  if(action==='quiz-back'){
    if(quizIndex>0){
      quizIndex--;
      render();
    }
    return;
  }

  if(action==='quiz-next'){
    let checked=$('input[name="quizanswer"]:checked');

    if(checked)quizAnswers[quizIndex]=Number(checked.value);

    if(quizAnswers[quizIndex]==null){
      toast('Pilih jawaban terlebih dahulu.');
      return;
    }

    if(quizIndex<quizQuestions.length-1){
      quizIndex++;
      render();
    }else{
      quizEnd();
    }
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
    if(requireRole('teacher')){
      editingMaterial=action.split(':')[1];
      setView('material-form');
    }
    return;
  }

  if(action.startsWith('toggle-material:')){
    if(requireRole('teacher')){
      let m=db.materials.find(x=>x.id===action.split(':')[1]);

      if(m){
        m.published=m.published===false?true:false;
        save();
        render();
      }
    }
    return;
  }

  if(action.startsWith('delete-material:')){
    if(requireRole('teacher')){
      let id=action.split(':')[1];

      if(confirm('Hapus materi ini?')){
        db.materials=db.materials.filter(m=>m.id!==id);
        db.questions=db.questions.filter(q=>q.topic!==id);
        save();
        render();
      }
    }
    return;
  }

  if(action.startsWith('edit-question:')){
    if(requireRole('teacher')){
      window.questionEditing=Number(action.split(':')[1]);
      setView('question-form');
    }
    return;
  }

  if(action.startsWith('delete-question:')){
    if(requireRole('teacher')){
      let idx=Number(action.split(':')[1]);

      if(confirm('Hapus soal ini?')){
        db.questions.splice(idx,1);
        save();
        render();
      }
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
      db.materials.push({
        id:'mat_'+Date.now(),
        title,
        short,
        icon,
        content,
        published:true
      });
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

$('#app').addEventListener('change',e=>{
  if(e.target.name==='quizanswer'){
    let idx=Number(e.target.value);
    quizAnswers[quizIndex]=idx;

    let q=quizQuestions[quizIndex],
    fb=$('#quizfeedback');

    if(fb){
      fb.innerHTML=`<div class="feedback ${idx===q.a?'correct':'wrong'}">
        <strong>${idx===q.a?'Jawaban benar!':'Belum tepat.'}</strong>
        <div>${esc(q.exp)}</div>
      </div>`;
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
      session='';
      current=null;
      view='landing';
      render();
      return;
    }

    try{
      let snap=await getDoc(doc(firestoreDb,'users',fbUser.uid));

      for(let retry=0;!snap.exists()&&retry<4;retry++){
        await new Promise(resolve=>setTimeout(resolve,300));
        snap=await getDoc(doc(firestoreDb,'users',fbUser.uid));
      }

      const email=(fbUser.email||'').trim().toLowerCase();
      const knownRole=email==='admin@excelf.com'
        ?'admin'
        :email==='guru@excelf.com'
          ?'teacher'
          :null;

      let profile=snap.exists()?snap.data():null;

      // Akun demo Admin/Guru dikenali berdasarkan emailnya.
      // Akun lain mengikuti role yang tersimpan di Firestore.
      if(!profile&&knownRole){
        profile={
          name:knownRole==='admin'?'Admin':'Guru',
          email,
          role:knownRole,
          createdAt:new Date().toISOString()
        };

        try{
          await setDoc(doc(firestoreDb,'users',fbUser.uid),profile,{merge:true});
        }catch(profileErr){
          console.warn('Tidak dapat membuat profil staff otomatis; cek Firestore Rules:',profileErr);
        }
      }

      if(!profile){
        await signOut(auth);
        toast('Profil akun tidak ditemukan. Buat dokumen users dengan UID akun di Firestore.');
        return;
      }

      const activeProfile={
        id:fbUser.uid,
        name:profile.name||(knownRole==='admin'
          ?'Admin'
          :knownRole==='teacher'
            ?'Guru'
            :email.split('@')[0]),
        email,
        role:knownRole||profile.role||'student'
      };

      if(knownRole&&profile.role!==knownRole){
        try{
          await setDoc(doc(firestoreDb,'users',fbUser.uid),{
            role:knownRole,
            email:activeProfile.email,
            name:activeProfile.name
          },{merge:true});
        }catch(roleErr){
          console.warn('Role staff belum dapat diperbarui di Firestore. Atur users/'+fbUser.uid+'/role menjadi '+knownRole,roleErr);
        }
      }

      db.users=[activeProfile];
      session=fbUser.uid;
      sessionStorage.setItem(SESSION,session);

      await loadCloudFor(activeProfile);

      view=isStaff(activeProfile.role)?'teacher':'student';
      render();

    }catch(err){
      console.error('Firebase bootstrap error:',err);
      render();
      toast('Gagal memuat data Firebase. Periksa koneksi dan Firestore Rules.');
    }
  });
}

})();