/* CT 與 Brachy 的月保、年保：表單和列印照原本的檔案，資料改存雲端，一次量測一份。 */
(function(){
"use strict";
const HERE=document.currentScript.src;
const $=id=>document.getElementById(id);
const num=v=>{const x=parseFloat(String(v).replace(/[<≦≤≧>]/g,""));return isNaN(x)?NaN:x};
const sg=(x,d)=>(x>0?"+":"")+x.toFixed(d);
const rnd=(x,d)=>Math.round((x+1e-9)*Math.pow(10,d))/Math.pow(10,d);
const fx=(x,d)=>isFinite(x)?rnd(x,d).toFixed(d):"-";
function S_thk(v){return isFinite(v)?String(v):"-"}

function ymd(v){const m=/^(\d{4})\.(\d{2})\.(\d{2})$/.exec((v||"").trim());return m?m[1]+m[2]+m[3]:"";}
const p2=n=>String(n).padStart(2,"0");
const TAKEY={annual:"analysis",monthly:"manalysis",bannual:"bn_an",bmonthly:"bm_an"};
const ITEM={
 annual:{abrand:["機器資料","廠牌"],amodel:["機器資料","型號"],thick:["十五、切片厚度準確性","設定厚度"],kvp_brain:["註一、常規頭部掃描條件","kVp"],mas_brain:["註一、常規頭部掃描條件","mAs"],
  cat0:["十八、掃描電子密度假體之CT值準確性","Catphan基準值 PMP"],cat1:["十八、掃描電子密度假體之CT值準確性","Catphan基準值 LDPE"],cat2:["十八、掃描電子密度假體之CT值準確性","Catphan基準值 Polystyrene"],cat3:["十八、掃描電子密度假體之CT值準確性","Catphan基準值 Acrylic"],cat4:["十八、掃描電子密度假體之CT值準確性","Catphan基準值 Delrin"],cat5:["十八、掃描電子密度假體之CT值準確性","Catphan基準值 Telflon"],cat6:["十八、掃描電子密度假體之CT值準確性","Catphan基準值 Air"],
  kvp_abd:["註五、常規腹部掃描條件","kVp"],mas_abd:["註五、常規腹部掃描條件","mAs"],kvp_h6:["註六、頭部條件掃描","kVp"],mas_h6:["註六、頭部條件掃描","mAs"],
  base_hn:["十九、水假體影像評估","雜訊基準值 頭部"],base_an:["十九、水假體影像評估","雜訊基準值 腹部"],base_gn:["十九、水假體影像評估","雜訊基準值 腹部重組"],
  kvp_dose:["二十、劑量輸出穩定度","kVp"],mas_dose:["二十、劑量輸出穩定度","mA"],dose_base:["二十、劑量輸出穩定度","基準值"],
  nom10:["二十一、輻射寬度","10mm 基準"],nom20:["二十一、輻射寬度","20mm 基準"]},
 monthly:{mabrand:["機器資料","廠牌"],mamodel:["機器資料","型號"],base_5:["五、檢查床水平檢測","縱向基準值"],m6v:["六、檢查床垂直與縱向移動位置準確性","垂直基準"],m6h:["六、檢查床垂直與縱向移動位置準確性","縱向基準"],
  kvp_m11:["十一、水假體影像均勻度及雜訊評估","kVp"],mas_m11:["十一、水假體影像均勻度及雜訊評估","mAs"],base_w:["十一、水假體影像均勻度及雜訊評估","雜訊基準值"],
  kvp_m12:["十二、CT值準確性","kVp"],mas_m12:["十二、CT值準確性","mAs"],
  cat0:["十二、CT值準確性","Catphan基準值 PMP"],cat1:["十二、CT值準確性","Catphan基準值 LDPE"],cat2:["十二、CT值準確性","Catphan基準值 Polystyrene"],cat3:["十二、CT值準確性","Catphan基準值 Acrylic"],cat4:["十二、CT值準確性","Catphan基準值 Delrin"],cat5:["十二、CT值準確性","Catphan基準值 Telflon"],cat6:["十二、CT值準確性","Catphan基準值 Air"]},
 bannual:{bn_mach:["機器資料","機器名稱"]},
 bmonthly:{bA0:["B2-5. 輻射源強度","換射源活度 A0"],bsrc_dt:["B2-5. 輻射源強度","換射源量測時間"],bkair:["B2-5. 輻射源強度","空氣克馬率常數"],bm_mach:["機器資料","機器名稱"],binst:["校驗儀器","校驗儀器"],bs_std:["B2-4. 輻射源速率","標準值(s)"],bs_dist:["B2-4. 輻射源速率","標準值(mm)"],bhalf:["B2-5. 輻射源強度","半衰期"],bs30:["B2-7. 輻射源停留時間","標準值 30s"],bs60:["B2-7. 輻射源停留時間","標準值 60s"]}
};

const ENGS={}, DEFM=CTD.DEF, MOF={}; Object.keys(DEFM).forEach(m=>{MOF[DEFM[m].sec]=m;});
function chgText(st,tabKey){
  const byItem={}; // item -> [text]
  Object.entries(st.chg).forEach(([k,c])=>{ const m=(ITEM[tabKey]||{})[k]||["其他",k]; (byItem[m[0]]=byItem[m[0]]||[]).push(m[1]+" "+c.orig+"→"+c.nw); });
  return Object.entries(byItem).map(([it,arr])=>(it==="機器資料"?"機器資料變更":it+"：基準值變更")+"（"+arr.join("、")+"），原因："+st.reason+"。");
}
function fit(ta){ta.style.height="auto"; const lh=parseFloat(getComputedStyle(ta).lineHeight)||0; const h=ta.scrollHeight; const n=lh?Math.max(2,Math.round(h/lh)):0; ta.style.height=(lh?n*lh:h+2)+"px";
  const fb=ta.closest(".fblock"); if(fb&&lh){ let w=ta.parentNode; if(!w.classList.contains("tw")){ w=document.createElement("div"); w.className="tw"; ta.parentNode.insertBefore(w,ta); w.appendChild(ta); } let r=w.querySelector(".rules"); if(!r){ r=document.createElement("div"); r.className="rules"; w.appendChild(r); } r.innerHTML=""; for(let i=0;i<n;i++){ const d=document.createElement("div"); d.style.height=lh+"px"; r.appendChild(d); } }}

function renderChg(eng){
  const ta=eng.scope.querySelector('[data-k="'+TAKEY[eng.id]+'"]'); if(!ta) return;
  const st=eng.st; let v=ta.value;
  if(st.auto && v.indexOf(st.auto)>=0) v=v.replace(st.auto,"");
  v=v.replace(/\s+$/,"");
  const lines=chgText(st,eng.id);
  st.auto=lines.length?("\n"+lines.join("\n")):"";
  ta.value=v+st.auto; fit(ta); touch();
}

/* ---------- 一份表單：基準值、勾選、填寫 ---------- */
function setupEngine(scope,DEF,recalc){
  const S={}, st={chg:{},reason:"",auto:""};
  const gv=k=>{const el=scope.querySelector('[data-k="'+k+'"]');return el?num(el.value):NaN};
  const gs=k=>{const el=scope.querySelector('[data-k="'+k+'"]');return el?el.value:""};
  const eng={id:scope.id,scope,st,S,DEF,gv,gs,recalc,ov:"合格"};
  const showOv=()=>scope.querySelectorAll(".cb[data-v]").forEach(el=>{el.textContent=(el.dataset.v===eng.ov?"■":"□");});
  scope.querySelectorAll(".cb[data-v]").forEach(el=>el.addEventListener("click",()=>{eng.ov=el.dataset.v; showOv(); touch();}));
  scope.querySelectorAll("input.bl").forEach(el=>{
    const k=el.dataset.set;
    el.addEventListener("focus",()=>{el.dataset.old=el.value;});
    el.addEventListener("change",()=>{
      const oldv=el.dataset.old, newv=el.value; if(oldv===newv) return;
      if(!st.reason){
        const reason=prompt("基準值有變更，請輸入原因（這份報告只需填一次，會自動寫入分析及評估）：","");
        if(reason===null||reason.trim()===""){el.value=oldv;S[k]=oldv;recalc();return;}
        st.reason=reason.trim();
      }
      const orig=st.chg[k]?st.chg[k].orig:oldv;
      if(orig===newv) delete st.chg[k]; else st.chg[k]={orig:orig,nw:newv};
      if(Object.keys(st.chg).length===0) st.reason="";
      S[k]=newv; el.dataset.old=newv; recalc(); renderChg(eng); if(k==="bA0"||k==="bsrc_dt") srcLog();
    });
    el.addEventListener("input",()=>{S[k]=el.value;recalc();});
  });
  scope.querySelectorAll("input.f,textarea.f").forEach(el=>el.addEventListener("input",()=>{recalc();touch();}));
  eng.load=r=>{                                  // 把一份報告放進畫面
    Object.keys(S).forEach(k=>{delete S[k];}); Object.assign(S,DEF,r.S); eng.ov=r.ov||"合格";
    Object.assign(st,{chg:{},reason:"",auto:""},JSON.parse(JSON.stringify(r.st||{})));
    scope.querySelectorAll("input.bl").forEach(el=>{el.value=S[el.dataset.set]??""; el.dataset.old=el.value;});
    const p=prev(r);
    scope.querySelectorAll("input.f,textarea.f").forEach(el=>{ const k=el.dataset.k; el.value=r.d[k]??""; if(el.tagName==="INPUT"&&k!=="bmeas_dt"&&k!=="bt_d") el.placeholder=p&&!NAMES.has(k)&&!el.classList.contains("dt")?(p.d[k]||""):""; });
    BM_KEY=null; showOv(); recalc(); scope.querySelectorAll("textarea").forEach(fit); scope.querySelectorAll("input.dt").forEach(checkDt); fitCells();
  };
  eng.read=r=>{                                  // 從畫面收回來
    scope.querySelectorAll("input.f,textarea.f").forEach(el=>{r.d[el.dataset.k]=el.value;});
    r.S=Object.assign({},S); r.ov=eng.ov; r.st=JSON.parse(JSON.stringify(st));
  };
  ENGS[scope.id]=eng; return eng;
}
const NAMES=new Set(Object.values(DEFM).flatMap(x=>[x.by,x.rev,x.date])), SKIP=new Set([...NAMES,"bak","bt_d","bmeas_dt"]);
const blankN=eng=>[...eng.scope.querySelectorAll("input.f")].filter(el=>!SKIP.has(el.dataset.k)&&el.value.trim()==="").length;
/* 表格內文字寬度自動縮放：字型較寬的電腦也不會跳行或衝出格子 */
function fitCells(){
  const sec=document.querySelector(".sec.on"); if(!sec) return;
  sec.querySelectorAll(".page .mline,.page .mline2").forEach(l=>{ l.style.fontSize=""; if(!l.clientWidth) return; let fs=parseFloat(getComputedStyle(l).fontSize)*0.75,n=0; while(l.scrollWidth>l.clientWidth+1&&fs>9&&n<20){ fs-=0.25; l.style.fontSize=fs+"pt"; n++; } });
  const sel=sec.id==="annual"?"table.bigt td,table.bigt th":(sec.id==="monthly"?"table td,table th":(sec.id==="bmonthly"?".page table td,.page table th":""));
  if(!sel){ fitInputs(); return; }
  sec.querySelectorAll(sel).forEach(td=>{
    td.style.fontSize="";
    const over=()=>{ if(td.scrollWidth>td.clientWidth+1) return true; const L=td.querySelectorAll(".ln"); for(const e of L){ if(e.scrollWidth>e.clientWidth+1) return true; } return false; };
    if(!td.clientWidth) return;
    let fs=parseFloat(getComputedStyle(td).fontSize)*0.75, n=0;
    while(over()&&fs>7.5&&n<20){ fs-=0.25; td.style.fontSize=fs+"pt"; n++; }
  });
  fitInputs();
}
// 原本會被切掉最後一碼的格子（例如 0.211 只印出 0.21），字自動縮小一點；放得下的不動
function fitInputs(){
  document.querySelectorAll(".sec.on .page input").forEach(el=>{ applyFmt(el); if(!el.clientWidth||el.scrollWidth<=el.clientWidth) return; let fs=parseFloat(getComputedStyle(el).fontSize)*0.75,n=0; while(el.scrollWidth>el.clientWidth&&fs>6.5&&n<24){ fs-=0.25; el.style.fontSize=fs+"pt"; n++; } });
}
let _fcT=null; function fitCellsSoon(){ clearTimeout(_fcT); _fcT=setTimeout(fitCells,120); }
document.addEventListener("input",fitCellsSoon);
window.addEventListener("beforeprint",fitCells);
window.addEventListener("load",()=>{ fitCells(); if(document.fonts&&document.fonts.ready) document.fonts.ready.then(fitCells); });
function checkDt(el){
  const v=el.value.trim(); let ok=(v==="");
  const m=/^(\d{4})\.(\d{2})\.(\d{2})$/.exec(v);
  if(m){ const y=+m[1],mo=+m[2],d=+m[3]; const dt=new Date(y,mo-1,d); ok=(dt.getFullYear()===y&&dt.getMonth()===mo-1&&dt.getDate()===d); }
  el.style.color=ok?"#000":"#c00";
  el.title=ok?"":"請用 YYYY.MM.DD，例如 2026.10.22";
}
document.querySelectorAll("input.dt").forEach(el=>{ el.addEventListener("input",()=>checkDt(el)); checkDt(el); });

const ANN_DEF=Object.assign({kvp_brain:"140",mas_brain:"400",kvp_abd:"140",mas_abd:"160",kvp_h6:"140",mas_h6:"400",
 kvp_dose:"120",mas_dose:"300",dose_base:"0.214",nom10:"10",nom20:"20",base_hn:"4.25",base_an:"6.39",base_gn:"3.80",
 zf:"0.42",thick:"5",cat0:"-170.18",cat1:"-81.92",cat2:"-26.69",cat3:"127.70",cat4:"343.27",cat5:"912.62",cat6:"-967.31"});
let AE=null;
function annualRecalc(){
  if(!AE) return;
  const gv=AE.gv, set=k=>num(AE.S[k]);
  const fw=gv("fwhm"), z=fw*set("zf"), th=z-set("thick");
  $("a_z15").textContent=fx(z,2); $("a_z2").textContent=fx(z,2); $("a_thk").textContent=S_thk(set("thick"));
  $("a_th15").textContent=isFinite(th)?sg(rnd(th,2),2):"-";
  let bad=Math.abs(th)>1.5;
  for(let i=0;i<7;i++){
    const e=gv("m"+i)-set("cat"+i);
    $("a_e"+i).textContent=isFinite(e)?sg(rnd(e,2),2):"-";
    if(Math.abs(e)>30) bad=true;
  }
  const grp=[["h","hc","hsd",["hr1","hr2","hr3","hr4"],"base_hn"],["a","ac","asd",["ar1","ar2","ar3","ar4"],"base_an"],["g","gc","gsd",["gr1","gr2","gr3","gr4"],"base_gn"]];
  const U=[],N=[];
  grp.forEach(([p,c,sd,rs,bk])=>{
    const cv=gv(c), avg=rs.reduce((s,k)=>s+gv(k),0)/4, u=avg-cv, n=(gv(sd)-set(bk))/set(bk)*100;
    const A=fx(avg,3);
    $("a_"+p+"avg").textContent=A;
    if($("a_"+p+"avg2")) $("a_"+p+"avg2").textContent=A;
    if($("a_"+p+"avg2b")) $("a_"+p+"avg2b").textContent=A;
    $("a_"+p+"cc").textContent=fx(cv,2);
    $("a_"+p+"U").textContent=isFinite(u)?sg(rnd(u,3),3):"-";
    $("a_"+p+"N").textContent=isFinite(n)?sg(rnd(n,2),2)+" %":"-";
    U.push(u); N.push(n);
  });
  const umax=Math.max(...U), nmax=Math.max(...N), hc=gv("hc");
  $("a_w19").textContent=fx(hc,2);
  $("a_u19").textContent=isFinite(umax)?sg(rnd(umax,3),3):"-";
  $("a_n19").textContent=isFinite(nmax)?sg(rnd(nmax,2),2):"-";
  if(Math.abs(hc)>7||umax>5||nmax>20) bad=true;
  const T=gv("temp"), P=gv("pres"), ktp=((273+T)/295)*(760/P);
  $("a_ktp").textContent=fx(ktp,4);
  const base=set("dose_base"), davg=(gv("d1")+gv("d2")+gv("d3"))/3;
  $("a_davg").textContent=fx(davg,3);
  $("a_drng").textContent=(base*0.9).toFixed(3)+"~"+(base*1.1).toFixed(3);
  if(Math.abs(davg-base)>base*0.1) bad=true;
  const w10=gv("w10"), w20=gv("w20");
  if(Math.abs(w10-set("nom10"))>Math.max(0.2*set("nom10"),1)||Math.abs(w20-set("nom20"))>Math.max(0.2*set("nom20"),1)) bad=true;
}

const MON_DEF=Object.assign({base_5:"0.1",m6v:"30",m6h:"80",m8:"60",m10:"60",base_w:"6.39",
 kvp_m11:"140",mas_m11:"210",kvp_m12:"140",mas_m12:"400",
 cat0:"-172.32",cat1:"-82.57",cat2:"-26.06",cat3:"131.42",cat4:"365.00",cat5:"930.99",cat6:"-953.49"});
let ME=null;
function monthlyRecalc(){
  if(!ME) return;
  const gv=ME.gv, set=k=>num(ME.S[k]);
  let bad=false;
  const lv=gv("mlev_v"), lh=gv("mlev_h");
  if(Math.abs(lv)>1||Math.abs(lh)>0.5) bad=true;
  const d6a=gv("mv6a")-set("m6v"), d6b=gv("mv6b")-set("m6h");
  if(Math.abs(d6a)>0.2||Math.abs(d6b)>0.2) bad=true;
  if(Math.abs(gv("mv7"))>2||Math.abs(gv("mv9a"))>2||Math.abs(gv("mv9b"))>2) bad=true;
  const b8=set("m8"), b10=set("m10");
  if(Math.abs(gv("mv8a")-b8)>0.2||Math.abs(gv("mv8b")-b8)>0.2) bad=true;
  if(Math.abs(gv("mv10a")-b10)>0.2||Math.abs(gv("mv10b")-b10)>0.2) bad=true;
  const roi=[gv("mu1"),gv("mu2"),gv("mu3"),gv("mu4")], avg=roi.reduce((a,b)=>a+b,0)/4;
  const uc=gv("muc"), uU=avg-uc, base=set("base_w"), sd=gv("musd"), uN=(sd-base)/base*100;
  $("m_avg").textContent=fx(avg,3);
  $("m_U").textContent=isFinite(uU)?rnd(uU,3).toFixed(3):"-";
  $("m_N").textContent=isFinite(uN)?sg(rnd(uN,2),2):"-";
  if(Math.abs(uc)>5||Math.abs(uN)>20) bad=true;
  for(let i=0;i<7;i++){
    const e=gv("mm"+i)-set("cat"+i);
    $("m_e"+i).textContent=isFinite(e)?sg(rnd(e,2),2):"-";
    if(i>0&&Math.abs(e)>30) bad=true;
  }
  if(Math.abs(uc)>7) bad=true;
}

const BM_DEF=Object.assign({bs_std:"3.55",bs_dist:"1200",bhalf:"73.81",bs30:"30",bs60:"60",bA0:"",bsrc_dt:"",bkair:"0.1091"});
let BME=null, BAE=null;
let BM_KEY=null;
function dtParse(v){const m=/^\s*(\d{4})\.(\d{1,2})\.(\d{1,2})\s+(\d{1,2}):(\d{2})\s*$/.exec(v||"");return m?Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5]):NaN;}
function bmRecalc(){
  if(!BME) return;
  const g=BME.gv, s=k=>num(BME.S[k]);
  { const sdt=BME.S.bsrc_dt||"", mdt=BME.gs("bmeas_dt"), key=sdt+"|"+mdt, ts=dtParse(sdt), tm=dtParse(mdt);
    const tel=BME.scope.querySelector('[data-k="bt_d"]');
    if(BM_KEY===null){ BM_KEY=key; if(isFinite(ts)&&isFinite(tm)) tel.value=fx((tm-ts)/864e5,3); }
    else if(key!==BM_KEY){ BM_KEY=key; if(isFinite(ts)&&isFinite(tm)) tel.value=fx((tm-ts)/864e5,3); }
    BME.scope.querySelectorAll('[data-k="bmeas_dt"],input.bl[data-set="bsrc_dt"]').forEach(el=>{el.style.color=(el.value===""||isFinite(dtParse(el.value)))?"#000":"#c00";});
    const alt=g("bak")/(s("bkair")*37); const h=$("bak_hint"); h.textContent=isFinite(alt)?"換算值 "+fx(alt,3)+" Ci":""; h.dataset.v=isFinite(alt)?fx(alt,3):"";
  }
  const e4=g("bmeas4")-s("bs_std");
  $("bq_err").textContent=isFinite(e4)?sg(rnd(e4,2),2):"-";
  const lam=0.693/s("bhalf");
  const A=s("bA0")*Math.exp(-lam*g("bt_d"));
  const meas=g("bmeas");
  const aerr=(A-meas)/meas*100;
  $("bq_A").textContent=isFinite(A)?rnd(A,3).toFixed(3):"-";
  $("bq_Aerr").textContent=isFinite(aerr)?sg(rnd(aerr,3),3)+" %":"-";
  $("bq_Aerr2").textContent=isFinite(aerr)?sg(rnd(aerr,3),3)+" %":"-";
  $("bq_A2").textContent=isFinite(A)?rnd(A,3).toFixed(3):"-";
  $("bq_meas").textContent=isFinite(meas)?String(meas):"-";
  const e30=g("bt30")-s("bs30"), e60=g("bt60")-s("bs60");
}
function bnRecalc(){}
function useAlt(){const v=$("bak_hint").dataset.v; if(!v) return; const el=BME.scope.querySelector('[data-k="bmeas"]'); el.value=v; el.dispatchEvent(new Event("input"));}



const FMT_KEY="ctsim_fieldfmt_v1";
let FMT={}; try{FMT=JSON.parse(localStorage.getItem(FMT_KEY)||"{}");}catch(e){}
const FIELDS=Array.from(document.querySelectorAll("input.f,input.bl,textarea.f"));
(function(){const cnt={}; FIELDS.forEach(el=>{const sec=el.closest(".sec"); const base=(sec?sec.id:"")+":"+(el.dataset.k||el.dataset.set); cnt[base]=(cnt[base]||0)+1; el._fk=base+":"+cnt[base];});})();
const VPAD={t:"0",m:"0.9mm",b:""};
function applyFmt(el){
  const f=FMT[el._fk]||{};
  if(f.fs) el.style.fontSize=f.fs+"pt"; else if(el._d0) el.style.fontSize=el._d0.fs;
  if(f.al) el.style.textAlign=f.al; else if(el._d0) el.style.textAlign=el._d0.al;
  if(f.v&&VPAD[f.v]!==undefined) el.style.paddingTop=VPAD[f.v]; else if(el._d0) el.style.paddingTop=el._d0.pt;
}
FIELDS.forEach(el=>{el._d0={fs:el.style.fontSize,al:el.style.textAlign,pt:el.style.paddingTop};});
FIELDS.forEach(applyFmt);
let penEl=null;
function togglePen(){
  const on=!document.body.classList.contains("editing");
  document.body.classList.toggle("editing",on); $("btnPen").classList.toggle("on",on);
  if(!on){ $("fmtbar").style.display="none"; penEl=null; }
}
FIELDS.forEach(el=>el.addEventListener("focus",()=>{
  if(!document.body.classList.contains("editing")) return;
  penEl=el; const r=el.getBoundingClientRect(), b=$("fmtbar");
  b.style.display="block"; b.style.left=(window.scrollX+r.left)+"px"; b.style.top=(window.scrollY+r.bottom+4)+"px";
}));
$("fmtbar").addEventListener("mousedown",e=>e.preventDefault());
$("fmtbar").addEventListener("click",e=>{
  const a=e.target.dataset.a; if(!a||!penEl) return;
  const f=FMT[penEl._fk]=FMT[penEl._fk]||{};
  const cur=parseFloat(getComputedStyle(penEl).fontSize)*0.75;
  if(a==="fs+") f.fs=Math.round((cur+0.5)*10)/10;
  else if(a==="fs-") f.fs=Math.max(5,Math.round((cur-0.5)*10)/10);
  else if(a==="al") f.al="left"; else if(a==="ac") f.al="center"; else if(a==="ar") f.al="right";
  else if(a==="vt") f.v="t"; else if(a==="vm") f.v="m"; else if(a==="vb") f.v="b";
  else if(a==="rs") delete FMT[penEl._fk];
  applyFmt(penEl); if(penEl.tagName==="TEXTAREA") fit(penEl);
  try{localStorage.setItem(FMT_KEY,JSON.stringify(FMT));}catch(_){}
});
document.addEventListener("mousedown",e=>{ if(!e.target.closest("#fmtbar")&&!e.target.matches("input.f,input.bl,textarea.f")) $("fmtbar").style.display="none"; });

/* ---------- pdf.js ---------- */
let PDFJS=null;
async function getPdfJs(){
  if(!PDFJS){ PDFJS=await import(new URL("../lib/pdf.min.js",HERE).href); PDFJS.GlobalWorkerOptions.workerSrc=new URL("../lib/pdf.worker.min.js",HERE).href; }
  return PDFJS;
}
let LASTPAGES=0;
async function pdfText(buf){
  const P=await getPdfJs(); const doc=await P.getDocument({data:new Uint8Array(buf),isEvalSupported:false}).promise; let out=""; LASTPAGES=doc.numPages;
  for(let i=1;i<=doc.numPages;i++){const pg=await doc.getPage(i); const tc=await pg.getTextContent(); out+=tc.items.map(x=>x.str+(x.hasEOL?"\n":" ")).join("")+"\n";}
  return out;
}
async function docxText(buf){
  const dv=new DataView(buf); let e=-1;
  for(let i=buf.byteLength-22;i>=0&&i>buf.byteLength-70000;i--){ if(dv.getUint32(i,true)===0x06054b50){e=i;break;} }
  if(e<0) throw new Error("不是有效的 docx 檔");
  const n=dv.getUint16(e+10,true); let p=dv.getUint32(e+16,true);
  for(let k=0;k<n;k++){
    if(dv.getUint32(p,true)!==0x02014b50) break;
    const method=dv.getUint16(p+10,true), csz=dv.getUint32(p+20,true), nl=dv.getUint16(p+28,true), el=dv.getUint16(p+30,true), cl=dv.getUint16(p+32,true), lo=dv.getUint32(p+42,true);
    const name=new TextDecoder().decode(new Uint8Array(buf,p+46,nl));
    if(name==="word/document.xml"){
      const ln=dv.getUint16(lo+26,true), le=dv.getUint16(lo+28,true), st=lo+30+ln+le;
      const raw=new Uint8Array(buf,st,csz); let bytes;
      if(method===0) bytes=raw;
      else bytes=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
      let x=new TextDecoder().decode(bytes);
      x=x.replace(/<\/w:p>/g,"\n").replace(/<w:tab\/>/g," ").replace(/<[^>]+>/g,"");
      return x.replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,"&");
    }
    p+=46+nl+el+cl;
  }
  throw new Error("docx 內找不到文件內容");
}
const MON={Jan:1,Feb:2,Mar:3,Apr:4,May:5,Jun:6,Jul:7,Aug:8,Sep:9,Oct:10,Nov:11,Dec:12};
function parseReport(t){
  const r={}; let m;
  m=/Source\s+Specifications\s*[:：]?\s*[\d.,]+\s*GBq\s*[\(（]\s*([\d.]+)\s*Ci/i.exec(t);
  if(m) r.A0=m[1];
  m=/\bat\s*(\d{4})\s*-\s*(\d{1,2})\s*-\s*(\d{1,2})\s+(\d{1,2})\s*[:：]\s*(\d{1,2})\s*Taiwan/i.exec(t);
  if(m) r.srcdt=m[1]+"."+p2(m[2])+"."+p2(m[3])+" "+p2(m[4])+":"+p2(m[5]);
  m=/Date\/time\s+(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})\s*\/\s*(\d{1,2}):(\d{2})\s*(AM|PM)/.exec(t);
  if(m&&MON[m[2]]){ let h=+m[4]%12; if(m[6]==="PM") h+=12; r.measdt=m[3]+"."+p2(MON[m[2]])+"."+p2(m[1])+" "+p2(h)+":"+m[5]; }
  m=/Delivered\s+Apparent\s+Activity\s*([\d.]+)\s*Ci/.exec(t); if(m) r.meas=m[1];
  m=/Delivered\s+AK\s+Strength\s*([\d.]+)/.exec(t); if(m) r.ak=m[1];
  return r;
}
function setBl(k,v){const el=BME.scope.querySelector('input.bl[data-set="'+k+'"]'); if(!el||el.value===v) return; el.dataset.old=el.value; el.value=v; el.dispatchEvent(new Event("input")); el.dispatchEvent(new Event("change"));}
function setF(k,v){const el=BME.scope.querySelector('[data-k="'+k+'"]'); if(!el) return; el.value=v; el.dispatchEvent(new Event("input"));}
async function importFile(file,kind){
  const name=file.name, ext=(name.split(".").pop()||"").toLowerCase();
  if(ext==="doc"){ alert("舊版 .doc 瀏覽器讀不了。\n請在 Word 另存成 .docx，或另存成 PDF（只有一頁）再匯入一次。"); return; }
  if(ext!=="pdf"&&ext!=="docx"){ alert("只能匯入 PDF 或 Word（.docx）檔。"); return; }
  const buf=await file.arrayBuffer(); let text=""; LASTPAGES=0;
  try{ text= ext==="pdf" ? await pdfText(buf.slice(0)) : await docxText(buf); }catch(e){ alert("讀取失敗："+e.message); return; }
  const r=parseReport(text), pages=LASTPAGES;
  const hasSrc=!!(r.A0||r.srcdt), hasQa=!!(r.measdt||r.meas||r.ak);
  if(!hasSrc&&!hasQa){ alert("讀不到可用的資料。\n這可能是掃描檔（只有圖、沒有文字），請手動輸入。"); return; }
  if(!kind) kind=(hasSrc&&!hasQa)?"src":"qa";
  const L=[];
  if(kind==="src"){
    if(!hasSrc){ alert("這份看起來不是換射源報告（B2-5 附件），讀不到射源規格。\n如果是每月的現場 QA 報告，請按「匯入現場 QA 報告」。"); return; }
    if(ext==="pdf"&&pages!==1){ alert("換射源報告只能是一頁。\n這份 PDF 有 "+pages+" 頁，請只留下 B2-5 附件那一頁再匯入。"); return; }
    if(r.A0) L.push("換射源活度 A0：" + r.A0 + " Ci（藍色）");
    if(r.srcdt) L.push("換射源量測時間：" + r.srcdt + "（台灣時間，藍色）");
  } else {
    if(!hasQa){ alert("這份看起來不是現場 QA 報告，讀不到量測時間或 Apparent Activity。\n如果是換射源報告，請按「匯入換射源報告」。"); return; }
    if(ext!=="pdf"){ alert("現場 QA 報告請用 PDF 匯入。"); return; }
    if(r.measdt) L.push("本次量測時間：" + r.measdt + "（檢查日期、位置圖日期同步為 " + r.measdt.slice(0,10) + "）");
    if(r.meas) L.push("量測值：" + r.meas + " Ci");
    if(r.ak) L.push("AK 強度：" + r.ak);
  }
  if(!L.length){ alert("讀不到可用的資料，請手動輸入。"); return; }
  if(!confirm("從「"+name+"」讀到：\n\n"+L.join("\n")+(kind==="qa"?"\n\n同時會把這份報告的前 2 頁加入列印附件。":"")+"\n\n要填入嗎？")) return;
  if(kind==="src"){
    if(r.A0) setBl("bA0",r.A0);
    if(r.srcdt) setBl("bsrc_dt",r.srcdt);
  } else {
    if(r.measdt){ setF("bmeas_dt",r.measdt); setF("bm_date",r.measdt.slice(0,10)); $("att_date").value=r.measdt.slice(0,10); }
    if(r.meas) setF("bmeas",r.meas);
    if(r.ak) setF("bak",r.ak);
    try{ await loadQAPdf(buf.slice(0),name); }catch(e){ alert("附件轉換失敗："+e.message); }
  }
  touch();
}


/* ---------- 列印附件（Brachy 月保）：跟報告一起存雲端 ---------- */
const ATT={pdf:null,img:null}; let AF=[];        // AF 是原始檔，ATT 是畫在頁面上的圖
const af=k=>AF.find(f=>f.pages[0].kind===k), putAf=(k,f)=>{AF=AF.filter(x=>x.pages[0].kind!==k); if(f) AF.push(f); if(rep) Store.files.set(rep.id,{files:AF,pick:{}});};
async function drawQA(bytes,name){
  const P=await getPdfJs(); const doc=await P.getDocument({data:bytes.slice(0),isEvalSupported:false}).promise;
  const n=Math.min(2,doc.numPages), urls=[];
  for(let i=1;i<=n;i++){
    const pg=await doc.getPage(i); const w=pg.getViewport({scale:1}).width; const vp=pg.getViewport({scale:1800/w});
    const c=document.createElement("canvas"); c.width=Math.round(vp.width); c.height=Math.round(vp.height);
    await pg.render({canvasContext:c.getContext("2d"),canvas:c,viewport:vp}).promise; urls.push(c.toDataURL("image/jpeg",0.9));
  }
  ATT.pdf=urls; $("att_pdf_name").textContent=name+"（取前 "+n+" 頁）";
}
async function loadQAPdf(buf,name){
  const b=new Uint8Array(buf); await drawQA(b,name); $("att_pdf_on").checked=true; putAf("qa",{name,bytes:b,pages:[{kind:"qa"}]}); attSave();
}
function loadImg(file){
  const u=URL.createObjectURL(file), im=new Image();
  im.onload=()=>{ const sc=Math.min(1,1600/im.width), c=document.createElement("canvas"); c.width=Math.round(im.width*sc); c.height=Math.round(im.height*sc);
    c.getContext("2d").drawImage(im,0,0,c.width,c.height); URL.revokeObjectURL(u);
    c.toBlob(async b=>{ putAf("img",{name:file.name,ext:"jpg",bytes:new Uint8Array(await b.arrayBuffer()),pages:[{kind:"img"}]}); ATT.img=c.toDataURL("image/jpeg",0.92);
      $("att_img_name").textContent=file.name; $("att_img_on").checked=true; if(!$("att_date").value) $("att_date").value=BME.gs("bm_date")||""; attSave(); },"image/jpeg",0.92); };
  im.onerror=()=>alert("這個檔案不是圖片，打不開。"); im.src=u;
}
function rebuildAtt(){
  const wrap=$("att_wrap"); wrap.innerHTML=""; let n=0;
  if(ATT.pdf&&$("att_pdf_on").checked){
    const pg=document.createElement("div"); pg.className="page att";
    ATT.pdf.forEach(u=>{const im=document.createElement("img"); im.className="atpdf"; im.src=u; pg.appendChild(im);});
    wrap.appendChild(pg); n++;
  }
  if(ATT.img&&$("att_img_on").checked){
    const pg=document.createElement("div"); pg.className="page att";
    const cap=document.createElement("div"); cap.className="atcap"; cap.textContent="日期："+($("att_date").value||"");
    const im=document.createElement("img"); im.className="atimg"; im.src=ATT.img; pg.appendChild(cap); pg.appendChild(im);
    wrap.appendChild(pg); n++;
  }
  $("bmonthly").classList.toggle("hasatt",n>0);
}
function attSave(){ if(rep&&rep.m==="BM"){ rep.att={pdf:$("att_pdf_on").checked,img:$("att_img_on").checked,date:$("att_date").value}; touch(); } rebuildAtt(); }
async function attLoad(r){
  AF=[]; ATT.pdf=null; ATT.img=null; $("att_pdf_name").textContent="未載入"; $("att_img_name").textContent="未載入";
  const a=r.att||{}; $("att_pdf_on").checked=a.pdf!==false; $("att_img_on").checked=a.img!==false; $("att_date").value=a.date||""; rebuildAtt();
  if(r.m!=="BM") return; const v=await Store.files.get(r.id); if(!v||rep.id!==r.id) return; AF=v.files;
  const q=af("qa"), g=af("img"); if(g&&g.bytes){ ATT.img="data:image/jpeg;base64,"+btoa(Array.from(g.bytes,x=>String.fromCharCode(x)).join("")); $("att_img_name").textContent=g.name; }
  if(q&&q.bytes) try{ await drawQA(q.bytes,q.name); }catch(e){ $("att_pdf_name").textContent=q.name+"（打不開）"; }
  if(rep.id===r.id) rebuildAtt();
}
function clearAtt(){ if(!AF.length||!confirm("移除這份報告的附件？")) return; AF=[]; Store.files.del(rep.id); ATT.pdf=null; ATT.img=null; $("att_date").value=""; $("att_pdf_name").textContent="未載入"; $("att_img_name").textContent="未載入"; attSave(); }
(function(){
  $("bm_import_btn").onclick=()=>$("bm_import").click(); $("bm_import").onchange=e=>{const f=e.target.files[0]; if(f) importFile(f,"qa"); e.target.value="";};
  $("bm_import_src_btn").onclick=()=>$("bm_import_src").click(); $("bm_import_src").onchange=e=>{const f=e.target.files[0]; if(f) importFile(f,"src"); e.target.value="";};
  $("att_img_btn").onclick=()=>$("att_img_file").click(); $("att_img_file").onchange=e=>{const f=e.target.files[0]; if(f) loadImg(f); e.target.value="";};
  $("att_pdf_on").onchange=attSave; $("att_img_on").onchange=attSave; $("att_date").addEventListener("input",attSave);
  $("clearAtt").onclick=clearAtt; $("useAlt").onclick=useAlt;
  const h=$("bm_helper");
  ["dragenter","dragover"].forEach(ev=>h.addEventListener(ev,e=>{e.preventDefault();h.classList.add("drag");}));
  ["dragleave","drop"].forEach(ev=>h.addEventListener(ev,e=>{e.preventDefault();h.classList.remove("drag");}));
  h.addEventListener("drop",e=>{const f=e.dataTransfer.files[0]; if(f) importFile(f);});
  ["dragover","drop"].forEach(ev=>addEventListener(ev,e=>e.preventDefault()));   // 沒丟進框裡，瀏覽器不要把檔案打開
})();

/* ---------- 留言與換射源記錄：一則一筆 ---------- */
const fmtTs=t=>{const d=new Date(t);return d.getFullYear()+"."+p2(d.getMonth()+1)+"."+p2(d.getDate())+" "+p2(d.getHours())+":"+p2(d.getMinutes());};
const logs=()=>Object.entries(Store.d.conf).filter(([k])=>k.startsWith("msg-")).map(([k,v])=>v);
function logPrune(){ const lim=Date.now()-365*864e5; logs().filter(x=>x.type!=="src"&&!x.pin&&x.ts<lim).forEach(x=>Store.del("conf",x.id)); }
function srcLog(){ const S=BME.S; if(!rep||!S.bA0||!S.bsrc_dt) return; const id="msg-src-"+rep.id; Store.put("conf",id,{id,ts:(Store.d.conf[id]||{}).ts||Date.now(),author:"系統",type:"src",text:"換射源：活度 A0 "+S.bA0+" Ci，量測時間 "+S.bsrc_dt+"（台灣時間）"}); logRender(); }
function logRender(){
  const L=logs(), np=L.filter(x=>x.pin).length; $("lbadge").textContent=L.length?"("+L.length+")":""; $("lsub").textContent=L.length+" 則"+(np?"，釘選 "+np+" 則":"");
  const box=$("llist"); box.innerHTML=""; if(!L.length){ box.innerHTML='<div class="lm">還沒有留言。</div>'; return; }
  L.sort((a,b)=>(b.pin?1:0)-(a.pin?1:0)||b.ts-a.ts).forEach(x=>{
    const d=document.createElement("div"); d.className="le"+(x.type==="src"?" src":"")+(x.pin?" pin":"");
    const m=document.createElement("div"); m.className="lm"; m.textContent=fmtTs(x.ts)+"　"+(x.type==="src"?"【換射源記錄】":x.author||"")+(x.pin?"　釘選":"");
    if(x.type!=="src"){
      if(!x.pin){const b=document.createElement("button"); b.className="lx"; b.textContent="刪除"; b.onclick=()=>{ if(confirm("刪除這則留言？")){ Store.del("conf",x.id); logRender(); } }; m.appendChild(b);}
      const p=document.createElement("button"); p.className="lx lp"; p.textContent=x.pin?"取消釘選":"釘選"; p.onclick=()=>{ if(!x.pin&&np>=10){ alert("釘選最多 10 則。請先取消一則舊的釘選。"); return; } Store.put("conf",x.id,{...x,pin:!x.pin}); logRender(); }; m.appendChild(p);
    }
    const t=document.createElement("div"); t.className="lt"; t.textContent=x.text; d.appendChild(m); d.appendChild(t); box.appendChild(d);
  });
}
function logAdd(){
  const a=$("lauthor").value.trim(), t=$("ltext").value.trim();
  if(!a){ alert("請先填你的姓名。"); $("lauthor").focus(); return; } if(!t) return;
  Store.ls.set("author",a); const id="msg-"+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  Store.put("conf",id,{id,ts:Date.now(),author:a,text:t.slice(0,300),type:"msg"}); $("ltext").value=""; logRender();
}

/* ---------- 人員：跟 L1、L2 用同一份名單 ---------- */
const ROLE={tester:["insps","檢查人員"],reviewer:["revs","覆核人員"]}; let RROLE="tester", RTARGET=null;
const org=()=>Store.d.conf.org||{}, ppl=r=>org()[ROLE[r][0]]||[];
Object.values(DEFM).forEach(x=>[[x.by,"tester"],[x.rev,"reviewer"]].forEach(([k,role])=>{
  const el=document.querySelector('[data-k="'+k+'"]'); el.setAttribute("autocomplete","off");
  const show=()=>{ if(!document.body.classList.contains("editing")) rmenuShow(el,role); }; el.addEventListener("focus",show); el.addEventListener("click",show);
}));
function rmenuHide(){ $("rmenu").style.display="none"; }
function rmenuShow(el,role){
  const m=$("rmenu"); m.innerHTML=""; RTARGET=el;
  ppl(role).forEach(n=>{ const d=document.createElement("div"); d.className="ri"; d.textContent=n; d.onclick=()=>{ el.value=n; el.dispatchEvent(new Event("input")); rmenuHide(); }; m.appendChild(d); });
  const e=document.createElement("div"); e.className="ri re"; e.textContent="編輯"+ROLE[role][1]+"名單…"; e.onclick=()=>{ rmenuHide(); RROLE=role; $("rtitle").textContent="編輯"+ROLE[role][1]+"名單"; $("rtext").value=ppl(role).join("\n"); $("rdlg").style.display="block"; $("rtext").focus(); }; m.appendChild(e);
  const r=el.getBoundingClientRect(), b=document.body.getBoundingClientRect(); m.style.display="block"; m.style.minWidth=Math.max(r.width,120)+"px"; m.style.left=(r.left-b.left)+"px"; m.style.top=(r.bottom-b.top+2)+"px";
}
document.addEventListener("mousedown",e=>{ if(!e.target.closest("#rmenu")&&e.target!==RTARGET) rmenuHide(); });
document.addEventListener("keydown",e=>{ if(e.key==="Escape"){ rmenuHide(); $("rdlg").style.display="none"; $("logdlg").style.display="none"; } });

/* ---------- 報告：開、存、開新的 ---------- */
let rep=null, changed=false, timer=0, view="form";
const iso=v=>(v||"").replace(/\./g,"-"), dot=v=>(v||"").replace(/-/g,"."), copy=x=>JSON.parse(JSON.stringify(x));
const today=()=>{const t=new Date();return t.getFullYear()+"-"+p2(t.getMonth()+1)+"-"+p2(t.getDate());};
const list=m=>Object.values(Store.d.reports).filter(x=>x.m===m&&!x.ext).sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:(b.at||0)-(a.at||0));
const prev=r=>list(r.m).filter(x=>x.id!==r.id&&x.date<=(r.date||"9999"))[0];
const eng=()=>ENGS[DEFM[rep.m].sec];
function fresh(m){
  const D=DEFM[m], p=list(m)[0], r={id:m+"-"+Date.now().toString(36),m,date:today(),d:{},S:{},ov:"合格",st:{},left:99,draft:1};
  if(p){ r.S=copy(p.S); Object.entries(p.d).forEach(([k,v])=>{ if(k===D.rev||k===D.by||(v&&k!==D.note&&!/[\d<>≦≤]/.test(v))) r.d[k]=v; }); }   // 功能正常、合格這種文字照上次；數字不帶
  r.d[D.date]=dot(r.date); r.d[D.note]=D.text; return r;
}
function open(m,id){
  saveNow(); const s=Store.d.reports[id]; rep=s&&s.m===m?copy(s):fresh(m); rep.d=rep.d||{}; rep.S=rep.S||{}; was0=rep.date||"";
  document.querySelectorAll(".sec").forEach(x=>x.classList.toggle("on",x.id===DEFM[m].sec));
  document.querySelectorAll("[data-m]").forEach(a=>{ if(a.dataset.m===m) a.setAttribute("aria-current","page"); else a.removeAttribute("aria-current"); });
  eng().load(rep); attLoad(rep); head(); setView("form"); if(s||!id||Store.cloud) history.replaceState(null,"","#"+m+(s?"/"+rep.id:"")); scrollTo(0,0);
}
function head(){
  const m=rep.m, L=list(m); if(!L.some(x=>x.id===rep.id)) L.unshift(rep);
  $("rlist").innerHTML=L.map(x=>'<option value="'+x.id+'">'+(dot(x.date)||"沒有日期")+(!Store.d.reports[x.id]?"（新的）":x.draft?"（暫存）":x.fin?"（完成）":"")+"</option>").join(""); $("rlist").value=rep.id;
  $("ttl").textContent=DEFM[m].name; $("rdel").disabled=!Store.d.reports[rep.id]; total();
}
function total(){ const n=blankN(eng()), t=$("total"); t.textContent=n?"還有 "+n+" 格":eng().ov; t.className=n?"":eng().ov==="合格"?"pass":"fail"; stat(); return n; }
/* 暫存、完成存檔：完成後又改，就回到暫存；沒有標記的舊報告照原本的方式開和印 */
function stat(){ if(!rep) return; const s=$("stat"), d=new Date(rep.kept||0); s.className=rep.fin?"fin":rep.draft?"dr":""; s.textContent=rep.fin?"已完成":rep.again?"改過了，要再完成存檔":rep.draft?(rep.kept?"暫存 "+p2(d.getHours())+":"+p2(d.getMinutes()):"暫存中"):""; $("bfin").classList.toggle("main",!!rep.draft); $("bprint").classList.toggle("main",!!rep.fin||!rep.draft); }
function saveDraft(){ if(!rep.fin){ rep.draft=1; rep.kept=Date.now(); } changed=true; saveNow(); head(); const b=$("bdraft"); b.textContent="已暫存"; setTimeout(()=>{b.textContent="暫存";},1800); }
function lacks(){ const n=total(), D=DEFM[rep.m], l=[]; if(n) l.push("還有 "+n+" 格沒填"); if(!eng().gs(D.by)) l.push("檢查人員空白"); if(!eng().gs(D.rev)) l.push("覆核人員空白"); return l; }
function finish(ask){ const l=lacks(); if(l.length&&!confirm(l.join("、")+"。\n要照樣完成存檔嗎？")) return false; if(!l.length&&ask&&!confirm("這份還在暫存。要完成存檔並列印嗎？")) return false; delete rep.draft; delete rep.again; rep.fin=Date.now(); changed=true; saveNow(); head(); return true; }
function touch(auto){ if(!rep) return; if(rep.fin&&auto!==true){ delete rep.fin; rep.draft=1; rep.again=1; } changed=true; clearTimeout(timer); timer=setTimeout(saveNow,700); total(); }
function saveNow(){
  clearTimeout(timer); if(!changed||!rep) return; changed=false; const D=DEFM[rep.m], isNew=!Store.d.reports[rep.id], was=rep.date; eng().read(rep);
  const v=rep.d[D.date]; if(/^\d{4}\.\d{2}\.\d{2}$/.test(v)) rep.date=iso(v);
  rep.insp=rep.d[D.by]||""; rep.rev=rep.d[D.rev]||""; rep.left=blankN(eng()); rep.at=Date.now(); Store.put("reports",rep.id,rep);
  if(isNew||was!==rep.date){ head(); history.replaceState(null,"","#"+rep.m+"/"+rep.id); }
}
function newRep(){
  const D=DEFM[rep.m], n=D.year?4:7, o=list(rep.m).find(x=>x.date.slice(0,n)===today().slice(0,n));
  if(o&&openOld(o)) return open(rep.m,o.id);
  open(rep.m);
}
const twin=(m,d,not)=>{ const n=DEFM[m].year?4:7; return list(m).find(x=>x.id!==not&&x.date.slice(0,n)===d.slice(0,n)); };   // 同一個月（年保是同一年）的另一份
const openOld=o=>confirm(o.date.slice(0,DEFM[o.m].year?4:7).replace("-"," 年 ")+(DEFM[o.m].year?" 年":" 月")+"已經有一份 "+DEFM[o.m].name+"（"+dot(o.date)+"）。\n\n按「確定」開原本那一份，按「取消」才會另外開新的。");
let told="";
function askDate(v){ const d=iso(v), n=DEFM[rep.m].year?4:7; if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||d.slice(0,n)===was0.slice(0,n)) return; const o=twin(rep.m,d,rep.id); if(!o||told===rep.id+o.id) return; told=rep.id+o.id;
  if(confirm("這個日期的"+(DEFM[rep.m].year?"年度":"月份")+"已經有一份 "+DEFM[rep.m].name+"（"+dot(o.date)+"）。\n\n按「確定」開原本那一份，現在這份會留著；按「取消」這份照樣用這個日期。")) open(rep.m,o.id); }
let was0="";
function delRep(){ if(!confirm("刪除 "+dot(rep.date)+" 這份"+DEFM[rep.m].name+"？\n刪除後不能復原。")) return; const m=rep.m, id=rep.id; clearTimeout(timer); changed=false; Store.files.del(id); Store.del("reports",id); rep=null; first(m); }
function first(m){ const n=DEFM[m].year?4:7, o=list(m).find(x=>x.date.slice(0,n)===today().slice(0,n)); open(m,o&&o.id); }   // 這個月有就開，沒有就開新的

/* ---------- 歷次 ---------- */
function setView(v){ view=v; $("form").hidden=v!=="form"; $("hist").hidden=v!=="hist"; $("vform").setAttribute("aria-pressed",v==="form"); $("vhist").setAttribute("aria-pressed",v==="hist"); if(v==="hist") drawHist(); else fitCells(); }
function drawHist(){
  if(changed) saveNow(); const ok=isFinite, L=list(rep.m).filter(x=>x.id!==rep.id&&x.date<=(rep.date||"9999")).slice(0,5).reverse(); const cur=copy(rep); eng().read(cur); L.push(cur);
  const O=L.map(r=>CTD.calc(r)), esc=s=>String(s??"").replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));
  $("hist").innerHTML='<p class="tip">'+(L.length>1?"黃底是跟上次差超過容許值的一半，只是提醒，這一頁不會印。按日期可以開那份報告。":"目前只有這一份，之後做的會自動排在這裡比較。")+'</p><div class="hg">'+CTD.HIST[rep.m].map(([t,rows])=>'<section><h3>'+t+'</h3><table><thead><tr><th></th>'+L.map((r,i)=>i===L.length-1?'<th>這次<small>'+dot(r.date)+'</small></th>':'<th><button type="button" data-open="'+r.id+'">'+dot(r.date)+'</button></th>').join("")+'<th>跟上次差</th></tr></thead><tbody>'+rows.map(([n,f,d,w])=>{
    const a=L.map((r,i)=>f(r,O[i])), z=a[a.length-1], y=a[a.length-2], df=d!==undefined&&ok(z)&&ok(y)?Number(z.toFixed(d))-Number(y.toFixed(d)):NaN;
    return '<tr><th>'+n+'</th>'+a.map(v=>'<td>'+(typeof v==="number"?(ok(v)?v.toFixed(d):""):esc(v))+'</td>').join("")+'<td'+(w&&Math.abs(df)>w+1e-9?' class="big"':'')+'>'+(ok(df)?(df>0?"+":"")+df.toFixed(d):"")+'</td></tr>'; }).join("")+'</tbody></table></section>').join("")+'</div>';
}

/* ---------- 列印：檔名照原本的 ---------- */
function printName(){
  const d=rep.d[DEFM[rep.m].date]||"", y=ymd(d);
  return {CTY:"CT_SIM_annual"+(y?"_"+y:""),CTM:"CT_SIM"+(y?"_"+y:""),BY:y+"年度近接表",BM:y+"_近接表"}[rep.m];
}
const TITLE0=document.title;
addEventListener("beforeprint",()=>{ if(document.body.classList.contains("editing")) togglePen(); setView("form"); if(changed) saveNow(); document.title=printName(); fitCells(); });
addEventListener("afterprint",()=>{ document.title=TITLE0; });
function doPrint(){
  const n=total(), l=lacks(); if(rep.draft){ if(!finish(true)) return; } else if(l.length&&!confirm(l.join("、")+"。\n要照樣列印嗎？")) return;
  if(!n){ rep.done=Date.now(); touch(true); } window.print();
}

/* ---------- 開始 ---------- */
AE=setupEngine($("annual"),ANN_DEF,annualRecalc); ME=setupEngine($("monthly"),MON_DEF,monthlyRecalc); BAE=setupEngine($("bannual"),{bn_mach:""},bnRecalc); BME=setupEngine($("bmonthly"),BM_DEF,bmRecalc);
document.querySelectorAll("textarea.f").forEach(t=>t.addEventListener("input",()=>fit(t)));
const on=(id,f)=>{$(id).addEventListener("click",f);};
on("btnPen",togglePen); on("blog",()=>{$("logdlg").style.display="block"; $("lauthor").value=Store.ls.get("author")||""; logRender();}); on("lclose",()=>{$("logdlg").style.display="none";}); on("ladd",logAdd);
on("rcancel",()=>{$("rdlg").style.display="none";}); on("rsave",()=>{ Store.put("conf","org",{...org(),[ROLE[RROLE][0]]:[...new Set($("rtext").value.split("\n").map(x=>x.trim()).filter(Boolean))]}); $("rdlg").style.display="none"; });
on("rnew",newRep); on("rdel",delRep); on("bprint",doPrint); on("bdraft",saveDraft); on("bfin",()=>finish()); on("vform",()=>setView("form")); on("vhist",()=>setView("hist"));
$("rlist").addEventListener("change",e=>open(rep.m,e.target.value));
$("hist").addEventListener("click",e=>{ const b=e.target.closest("[data-open]"); if(b) open(rep.m,b.dataset.open); });
Object.values(DEFM).forEach(D=>{ const e=document.querySelector('[data-k="'+D.date+'"]'); if(e) e.addEventListener("change",()=>{ if(rep&&DEFM[rep.m]===D) askDate(e.value||e.textContent); }); });
addEventListener("pagehide",saveNow);
// 雲端資料還沒到之前先不問，到了會再走一次
const route=()=>{ const [m,id]=location.hash.slice(1).split("/"); if(!DEFM[m]) return location.replace("./"); if(rep&&rep.m===m&&(!id||id===rep.id)) return; if(id==="new"){ const o=twin(m,today()); open(m,o&&(Store.cloud||!window.claude)&&openOld(o)?o.id:undefined); } else if(id) open(m,id); else first(m); };
addEventListener("hashchange",route);
let first1=true; const H0=location.hash;
Store.start(c=>{
  if(c==="conf"){ const o=org(); document.querySelectorAll("[data-org]").forEach(x=>{ x.innerHTML=""; String(o[x.dataset.org]||"").split("\n").forEach((t,i)=>{ if(i) x.appendChild(document.createElement("br")); x.appendChild(document.createTextNode(t)); }); }); logRender(); if(rep) fitCells(); if(Store.cloud) logPrune(); }
  if(c!=="reports") return;
  if(!rep||(first1&&Store.cloud&&!changed)){ if(Store.cloud&&first1&&H0) history.replaceState(null,"",H0); first1=!Store.cloud; rep=null; route(); return; }
  const s=Store.d.reports[rep.id]; if(s&&!changed&&(s.at||0)>(rep.at||0)){ rep=copy(s); eng().load(rep); attLoad(rep); }   // 別台電腦改的
  head();
},m=>{ const bad=["slow","local","error"].includes(m), t={cloud:"已存到雲端",saving:"儲存中…",slow:"還連不上雲端，先存在這台電腦",local:"沒有連上雲端，只存在這台電腦",error:"雲端存檔失敗，先存在這台電腦"}[m]||"連線中…"; $("sync").textContent=t; $("sync2").textContent=t; $("sync2").hidden=!bad; $("sync").classList.toggle("bad",bad); });
addEventListener("load",()=>{ fitCells(); if(document.fonts&&document.fonts.ready) document.fonts.ready.then(fitCells); });
if(screen.width<820) document.querySelector("meta[name=viewport]").content="width=840,initial-scale="+(screen.width/840).toFixed(3);
})();
