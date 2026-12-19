'use strict';
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
const game=$('#game'), board=$('#board'), panel=$('#panel'), inbox=$('#mail'), draftModal=$('#draft');
const boxes=new Map();

const store=createStore();
const audio=createAudio(store);
const L=()=>I18N[store.data.lang]||I18N.en;
const crew=createCrew($('#crew'));

let shift=null, state='home', last=0, noticeUntil=0, tickSecond=-1, tip='', talkUntil=0;
let mode='story', hitstopUntil=0, renderedMaxLives=0;
let countdownTimer=null, toastTimer=null, toastQueue=[], prevBestBeforeRun=0;

const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const mobile=matchMedia('(max-aspect-ratio: 1/1)');
const pad2=n=>String(n).padStart(2,'0');
function txt(el,value){if(el&&el.textContent!==String(value))el.textContent=value}

function highScore(k){
  if(k==='daily')return Math.max(0,Number(store.data.dailyBest[todayKey()])||0);
  return Math.max(0,Number(store.data.best[k])||0);
}
function setHighScore(k,val){
  if(k==='daily')store.data.dailyBest[todayKey()]=Math.max(highScore('daily'),val);
  else store.data.best[k]=Math.max(highScore(k),val);
  store.save();
}

function showToast(text){
  toastQueue.push(text);
  if(!toastTimer)drainToast();
}
function drainToast(){
  const next=toastQueue.shift();
  const el=$('#toast');
  if(!next){el.hidden=true;toastTimer=null;return}
  txt(el,next);el.hidden=false;
  toastTimer=setTimeout(drainToast,2200);
}

function awardBadge(id){
  const b=store.unlockBadge(id);
  if(!b)return null;
  const info=L().badges[id]||[id,''];
  audio.badge();
  showToast(`${b.icon} ${info[0]} (+${b.reward} 🐟)`);
  txt($('.coinsValue'),store.data.coins);
  return b;
}

function syncSoundIcons(){
  const m=store.data.mute;
  for(const b of [$('#sound'),$('#hudSound')]){
    if(!b)continue;
    b.classList.toggle('muted',m);
    b.setAttribute('aria-label',m?L().soundOn:L().soundOff);
    b.title=b.getAttribute('aria-label');
  }
}
function toggleMute(){
  store.data.mute=!store.data.mute;
  syncSoundIcons();
  audio.ensure();
  audio.syncGain();
  if(!store.data.mute){
    audio.chime([587,880]);
    if(state==='playing')audio.setMusic({playing:true,home:false});
    else if(['home','modes','guide','locker'].includes(state))audio.setMusic({playing:true,home:true,fever:false,slow:false,urgent:false});
  }else{
    audio.setMusic({playing:false});
  }
}
$('#sound').onclick=$('#hudSound').onclick=toggleMute;

function applyLocale(){
  const t=L(), zh=store.data.lang==='zh';
  document.documentElement.lang=zh?'zh-CN':'en';
  document.title=t.title;
  txt($('#langBtn'),zh?'EN':'中');
  $('#langBtn').setAttribute('aria-label',zh?'切换英文':'Switch language');
  $('#full').setAttribute('aria-label',zh?'切换全屏':'Toggle fullscreen');
  $('#choose').setAttribute('aria-label',t.chooseShift);
  $('#guide').setAttribute('aria-label',t.howToPlay);
  $('#pause').setAttribute('aria-label',t.onBreak);
  $('#pet').setAttribute('aria-label',zh?'摸摸姜姜':'Pet Ginger');
  $('#prod').setAttribute('aria-label',zh?'戳戳老板':'Poke the boss');
  $('#skill').setAttribute('aria-label',t.ui.pawStorm);
  $('#skipMail').setAttribute('aria-label',t.ui.skip);
  txt($('#bestLabel'),t.best);
  txt($('#startText'),t.clockIn);
  txt($('#lockerLabel'),t.locker);
  txt($('#sheetBrand'),t.brand);
  txt($('#mobileSkillText'),t.ui.pawStorm);
  $('#skill span').innerHTML=`${t.ui.pawStorm} <small>Space</small>`;
  txt($('#mailHeaderTitle'),t.ui.bossMail);
  txt($('#mailFrom'),t.ui.mailFrom);
  txt($('#mailFooter'),t.ui.mailPaused);
  $('#skipMail').title=t.ui.skip;
  txt($('#draftHeading'),t.ui.draftTitle);
  txt($('#feverTag'),t.ui.fever);
  for(const dir of directions){
    const label=t.types[dir], arrow=TYPES[dir].arrow;
    for(const btn of controls[dir]){
      btn.setAttribute('aria-label',arrow+' '+label);
      if(btn.parentElement.id==='pad')btn.textContent=arrow+' '+label;
    }
  }
  updateHomeMeta();
  syncSoundIcons();
}

function toggleLang(){
  store.data.lang=store.data.lang==='en'?'zh':'en';
  store.save();
  applyLocale();
  if(state==='modes')chooseMode();
  else if(state==='guide')howTo();
  else if(state==='locker')openLocker(currentLockerTab);
  else if(state==='pause')pause(true);
}
$('#langBtn').onclick=toggleLang;

if(!document.fullscreenEnabled)$('#full').hidden=true;
$('#full').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{$('#full').hidden=true}
};

function dialog(title,html,actions){
  txt($('#heading'),title);
  $('#detail').innerHTML=html;
  $('#actions').replaceChildren();
  for(const row of actions){
    if(Array.isArray(row[0])){
      const wrap=document.createElement('div');
      wrap.className='actionRow';
      for(const [label,action,cls] of row){
        const btn=document.createElement('button');
        btn.className=cls||'minor';btn.textContent=label;btn.onclick=action;
        wrap.append(btn);
      }
      $('#actions').append(wrap);
    }else{
      const [label,action,cls]=row;
      const button=document.createElement('button');
      button.className=cls||($('#actions').children.length?'minor':'primary');
      button.textContent=label;button.onclick=action;
      $('#actions').append(button);
    }
  }
  if(!panel.open)panel.showModal();
  const firstBtn=$('#actions button');
  if(firstBtn)firstBtn.focus({preventScroll:true});
}

function updateHomeMeta(){
  const t=L();
  txt($('.bestValue'),highScore(mode));
  txt($('.coinsValue'),store.data.coins);
  const dayKey=DAYS[store.data.selectedDay-1].key;
  const modeLabel=mode==='story'?`${t.modes.story.title} · ${t.days[dayKey].short}`:t.modes[mode].title;
  txt($('#choose span'),modeLabel);
  const loadout=$('#activeLoadout');
  if(MODES[mode].fair){
    txt(loadout,t.noPerks);
    loadout.hidden=false;
  }else if(store.data.equippedPerks.length){
    const icons=store.data.equippedPerks.map(id=>{
      const p=PERKS.find(x=>x.id===id);
      return `${p?.icon||''} ${t.perks[id]?.[0]||id}`;
    }).join(' · ');
    txt(loadout,icons);
    loadout.hidden=false;
  }else{
    loadout.hidden=true;
  }
}

function clearCountdown(){
  clearTimeout(countdownTimer);
  countdownTimer=null;
  $('#countdown').hidden=true;
}

function home(){
  clearCountdown();
  if(panel.open)panel.close();
  if(inbox.open)inbox.close();
  if(draftModal.open)draftModal.close();
  state='home';game.dataset.screen='home';
  $('#cover').hidden=false;$('#menu').hidden=false;board.hidden=true;$('#mobile').hidden=true;
  shift=null;
  crew.setOutfit(store.data.outfit);
  updateHomeMeta();
  if(!store.data.mute){
    audio.unlock();
    audio.setMusic({playing:true,home:true,fever:false,slow:false,urgent:false});
  }
}

function chooseMode(){
  state='modes';
  const t=L();
  const dayStrip=`<div class="dayStrip">${DAYS.map(d=>{
    const locked=d.day>store.data.unlockedDay;
    const sel=mode==='story'&&store.data.selectedDay===d.day;
    const g=store.data.dayGrades[d.day];
    return `<button class="dayBtn ${sel?'selected':''} ${locked?'locked':''}" data-day="${d.day}" ${locked?'disabled':''}>
      <span>${t.days[d.key].short}</span>
      ${g?`<b class="gradeTag ${g}">${g}</b>`:locked?'🔒':'•'}
    </button>`;
  }).join('')}</div>`;
  const selDay=DAYS[store.data.selectedDay-1];
  const dayDesc=`<div class="dayInfo"><strong>${t.days[selDay.key].name}</strong> — ${t.days[selDay.key].desc}</div>`;

  const options=Object.entries(MODES).map(([k])=>{
    const m=t.modes[k];
    const tag=k==='daily'?todayKey():m.tag;
    const extra=k==='story'?dayStrip+dayDesc:'';
    return `<div class="modeWrap"><button class="modeOption" data-mode="${k}" aria-pressed="${mode===k}">
      <strong>${m.title}</strong><em>${tag}</em><b>${t.best} ${highScore(k)}</b><small>${m.desc}</small></button>${extra}</div>`;
  }).join('');

  dialog(t.chooseShift,options,[[t.clockIn,start,'primary'],[t.mainMenu,home,'minor']]);
  for(const btn of all('.modeOption')){
    btn.onclick=()=>{
      mode=btn.dataset.mode;
      updateHomeMeta();
      chooseMode();
    };
  }
  for(const btn of all('.dayBtn:not([disabled])')){
    btn.onclick=()=>{
      mode='story';
      store.data.selectedDay=Number(btn.dataset.day);
      store.save();
      updateHomeMeta();
      chooseMode();
    };
  }
}

let currentLockerTab=0;
function openLocker(tab=0){
  state='locker';
  currentLockerTab=tab;
  const t=L(), d=store.data;
  const tabs=`<div class="tabBar">${t.ui.tabs.map((label,i)=>
    `<button class="${i===tab?'active':''}" data-tab="${i}">${label}</button>`).join('')}</div>`;
  let body='';
  if(tab===0){
    body=`<div class="lockerMeta"><span>🐟 ${d.coins}</span><span>${t.ui.slots}: ${d.equippedPerks.length}/2</span></div>
      <div class="cardGrid">${PERKS.map(p=>{
        const owned=d.perksOwned.includes(p.id);
        const eq=d.equippedPerks.includes(p.id);
        const [name,desc]=t.perks[p.id];
        const btnLabel=eq?t.ui.equipped:owned?t.ui.equip:`${t.ui.buy} · 🐟 ${p.cost}`;
        return `<div class="itemCard ${eq?'active':''}">
          <div class="itemTop"><span class="ico">${p.icon}</span><b>${name}</b></div>
          <small>${desc}</small>
          <button data-perk="${p.id}">${btnLabel}</button>
        </div>`;
      }).join('')}</div>`;
  }else if(tab===1){
    body=`<div class="lockerMeta"><span>🐟 ${d.coins}</span><span>${t.outfits[d.outfit][0]}</span></div>
      <div class="cardGrid">${OUTFITS.map(o=>{
        const owned=d.outfitsOwned.includes(o.id);
        const eq=d.outfit===o.id;
        const [name,desc]=t.outfits[o.id];
        const btnLabel=eq?t.ui.equipped:owned?t.ui.equip:`${t.ui.buy} · 🐟 ${o.cost}`;
        return `<div class="itemCard ${eq?'active':''}">
          <div class="itemTop"><span class="ico">${o.icon}</span><b>${name}</b></div>
          <small>${desc}</small>
          <button data-outfit="${o.id}">${btnLabel}</button>
        </div>`;
      }).join('')}</div>`;
  }else if(tab===2){
    body=`<div class="lockerMeta"><span>🐱 ${d.catsFound.length}/${CATS.length}</span><span>${t.ui.stats.cats}: ${d.totalCats||0}</span></div>
      <div class="cardGrid">${CATS.map(c=>{
        const found=d.catsFound.includes(c.id);
        const [name,bio]=t.cats[c.id];
        return `<div class="itemCard ${found?'active':'locked'}">
          <div class="itemTop">
            <svg class="catChip" viewBox="-40 -36 80 72">${found?catMarkSVG(c.id):'<circle cx="0" cy="0" r="24" fill="#a89888"/><text x="0" y="9" text-anchor="middle" fill="#fff" font-size="28">?</text>'}</svg>
            <b>${found?name:'???'}</b>
          </div>
          <small>${found?bio:(store.data.lang==='zh'?'↑ 在班次中向上救援钻箱小猫解锁！':'↑ Rescue cats during shifts to discover!')}</small>
        </div>`;
      }).join('')}</div>`;
  }else{
    body=`<div class="lockerMeta"><span>🏆 ${d.badges.length}/${BADGES.length}</span><span>🐟 ${d.coins}</span></div>
      <div class="cardGrid">${BADGES.map(b=>{
        const got=d.badges.includes(b.id);
        const [name,desc]=t.badges[b.id];
        return `<div class="itemCard ${got?'active':'locked'}">
          <div class="itemTop"><span class="ico">${b.icon}</span><b>${name}</b></div>
          <small>${desc} (${got?'✓':'+'+b.reward+' 🐟'})</small>
        </div>`;
      }).join('')}</div>`;
  }
  dialog(t.locker,tabs+body,[[t.mainMenu,home,'minor']]);
  for(const btn of all('.tabBar button'))btn.onclick=()=>openLocker(Number(btn.dataset.tab));
  for(const btn of all('[data-perk]'))btn.onclick=()=>{
    const id=btn.dataset.perk, p=PERKS.find(x=>x.id===id);
    if(!d.perksOwned.includes(id)){
      if(d.coins<p.cost){audio.wrong();return}
      d.coins-=p.cost;d.perksOwned.push(id);
      if(d.equippedPerks.length<2)d.equippedPerks.push(id);
      audio.cardPick();
    }else if(d.equippedPerks.includes(id)){
      d.equippedPerks=d.equippedPerks.filter(x=>x!==id);
      audio.chime([440]);
    }else{
      if(d.equippedPerks.length>=2)d.equippedPerks.shift();
      d.equippedPerks.push(id);
      audio.chime([587,784]);
    }
    store.save();updateHomeMeta();openLocker(0);
  };
  for(const btn of all('[data-outfit]'))btn.onclick=()=>{
    const id=btn.dataset.outfit, o=OUTFITS.find(x=>x.id===id);
    if(!d.outfitsOwned.includes(id)){
      if(d.coins<o.cost){audio.wrong();return}
      d.coins-=o.cost;d.outfitsOwned.push(id);
      d.outfit=id;audio.cardPick();
    }else{
      d.outfit=id;audio.chime([587,784]);
    }
    crew.setOutfit(d.outfit);
    store.save();updateHomeMeta();openLocker(1);
  };
}

function howTo(){
  state='guide';
  const t=L();
  const keys=`<div class="keygrid">${directions.map(k=>`<span>${TYPES[k].arrow} ${t.types[k]} (${TYPES[k].key})</span>`).join('')}</div>`;
  dialog(t.howToPlay,keys+t.ui.helpHtml,[[t.clockIn,start,'primary'],[t.mainMenu,home,'minor']]);
}

function runCountdown(steps,onDone){
  clearCountdown();
  state='countdown';
  const box=$('#countdown'), label=$('#countdown b');
  box.hidden=false;
  let i=0;
  const next=()=>{
    if(state!=='countdown')return;
    const item=steps[i++];
    if(!item){
      box.hidden=true;
      state='playing';
      last=performance.now();
      onDone();
      return;
    }
    txt(label,item.text);
    audio.countdown(!!item.final);
    countdownTimer=setTimeout(next,item.ms);
  };
  next();
}

function start(){
  clearCountdown();
  if(panel.open)panel.close();
  if(inbox.open)inbox.close();
  if(draftModal.open)draftModal.close();
  document.activeElement?.blur();
  audio.ensure();
  boxes.clear();$('#parcels').replaceChildren();$('#effects').replaceChildren();
  for(const id of ['#boss','#combo','#event','#notice','#feverTag'])$(id).hidden=true;
  noticeUntil=0;tip='';board.className='';game.dataset.screen='play';
  $('#menu').hidden=true;$('#cover').hidden=true;board.hidden=false;$('#mobile').hidden=false;
  tickSecond=-1;talkUntil=0;$('#talk').hidden=true;renderedMaxLives=0;hitstopUntil=0;
  prevBestBeforeRun=highScore(mode);

  crew.reset();
  crew.setOutfit(store.data.outfit);
  shift=new Shift(report,mode,{
    day:store.data.selectedDay,
    perks:store.data.equippedPerks,
    seedDate:todayKey(),
    foundCats:store.data.catsFound
  });
  shift.tick(0);
  render();

  const t=L();
  const startMsg=mode==='story'?`${t.days[DAYS[shift.day-1].key].name}`:
    mode==='sprint'?t.modes.sprint.title:
    mode==='daily'?`${t.modes.daily.title} ${shift.seedDate}`:t.modes.endless.title;
  notice(startMsg,1.8);
  audio.setMusic({playing:false});

  runCountdown([
    {text:'3',ms:310},{text:'2',ms:310},{text:'1',ms:310},{text:t.ui.go,ms:280,final:true}
  ],()=>{
    audio.setMusic({playing:true,home:false,fever:false,slow:false,urgent:false});
  });
}

function readMail(memo){
  state='mail';
  audio.setMusic({playing:false});
  const m=L().memos[memo.key]||memo;
  txt($('#mailSubject'),m.subject||memo.subject);
  txt($('#mailBody'),m.text||memo.text);
  const btns=all('#mail [data-answer]');
  txt(btns[0].querySelector('span'),m.a0||memo.answers[0].label);
  txt(btns[0].querySelector('small'),m.h0||memo.answers[0].hint);
  txt(btns[1].querySelector('span'),m.a1||memo.answers[1].label);
  txt(btns[1].querySelector('small'),m.h1||memo.answers[1].hint);
  inbox.dataset.memo=memo.key;
  inbox.showModal();
  inbox.querySelector('h2').tabIndex=-1;
  inbox.querySelector('h2').focus({preventScroll:true});
  audio.mail();
}
function answerMail(index){
  if(state!=='mail')return;
  const key=shift.mail?.key;
  const option=shift.reply(index);
  inbox.close();document.activeElement?.blur();
  if(option){
    const m=L().memos[key];
    const line=index===0?(m?.l0||option.line):(m?.l1||option.line);
    if(option.dir)notice(L().types[option.dir]+' '+TYPES[option.dir].arrow,1.6);
    else if(option.bonus)flash('RAISE! +'+option.bonus);
    else if(option.instantShield)flash('SHIELD! +1');
    say(option.dir?(store.data.lang==='zh'?'包在我身上！':'On it!'):line);
    audio.chime([587,784]);
  }else say(store.data.lang==='zh'?'已读不回。':'Left on read.');
  render();
  runCountdown([{text:L().ui.resuming,ms:520,final:true}],()=>audio.setMusic({playing:true,home:false}));
}
for(const btn of all('#mail [data-answer]'))btn.onclick=()=>answerMail(Number(btn.dataset.answer));
$('#skipMail').onclick=()=>answerMail();
inbox.addEventListener('cancel',e=>{e.preventDefault();answerMail()});

function openDraft(draftData){
  state='draft';
  audio.setMusic({playing:false});
  const t=L(), zh=store.data.lang==='zh';
  txt($('#draftWave'),zh?`第 ${draftData.wave} 波`:`${t.ui.wave} ${draftData.wave}`);
  txt($('#draftSub'),zh?`${t.ui.draftSub} ${draftData.wave} 波货车`:`${t.ui.draftSub} ${draftData.wave}`);
  $('#draftCards').innerHTML=draftData.options.map((c,i)=>{
    const [name,desc]=t.cards[c.id]||[c.id,''];
    return `<button class="draftCard" data-card="${i}">
      <kbd>${i+1}</kbd><span class="dIcon">${c.icon}</span><strong>${name}</strong><small>${desc}</small>
    </button>`;
  }).join('');
  for(const btn of all('.draftCard'))btn.onclick=()=>chooseCard(Number(btn.dataset.card));
  draftModal.showModal();
  audio.chime([523,659,784,1046]);
}
function chooseCard(index){
  if(state!=='draft')return;
  const card=shift.pickCard(index);
  draftModal.close();document.activeElement?.blur();
  audio.cardPick();
  if(card){
    const name=L().cards[card.id]?.[0]||card.id;
    flash(card.icon+' '+name);
    if(shift.cards.length>=3)awardBadge('deckBuilder');
  }
  render();
  runCountdown([{text:L().ui.resuming,ms:550,final:true}],()=>audio.setMusic({playing:true,home:false}));
}
draftModal.addEventListener('cancel',e=>{e.preventDefault();chooseCard(0)});

function pause(refresh=false){
  if(!refresh && state!=='playing')return;
  state='pause';
  audio.setMusic({playing:false});
  const t=L(), d=store.data;
  const html=`<p>${t.modes[mode].title} · ${shift.sorted} ${t.ui.stats.sorted} · ${shift.score} pts</p>
    <div class="sliderRow"><span>🎵 ${t.bgmVol}</span><input id="bgmRange" type="range" min="0" max="100" value="${Math.round(d.bgmVol*100)}"></div>
    <div class="sliderRow"><span>🔊 ${t.sfxVol}</span><input id="sfxRange" type="range" min="0" max="100" value="${Math.round(d.sfxVol*100)}"></div>`;
  dialog(t.onBreak,html,[
    [t.resume,resume,'primary'],
    [[d.mute?t.soundOn:t.soundOff,()=>{toggleMute();pause(true)},'minor'],[t.language+': '+(d.lang==='zh'?'中文':'EN'),toggleLang,'minor']],
    [[t.restart,start,'minor'],[t.mainMenu,home,'minor']]
  ]);
  $('#bgmRange').oninput=e=>{d.bgmVol=Number(e.target.value)/100;store.save();audio.syncGain()};
  $('#sfxRange').oninput=e=>{d.sfxVol=Number(e.target.value)/100;store.save();audio.syncGain()};
  $('#sfxRange').onchange=()=>audio.chime([659,880]);
}
function resume(){
  if(state!=='pause')return;
  panel.close();document.activeElement?.blur();
  audio.ensure();
  runCountdown([{text:L().ui.resuming,ms:460,final:true}],()=>audio.setMusic({playing:true,home:false}));
}

function gradeRank(g){return {S:4,A:3,B:2,C:1}[g]||0}

function settle({key}){
  clearCountdown();
  state='over';
  audio.setMusic({playing:false});
  const t=L(), g=shift, d=store.data;
  const grade=calcGrade(g);
  const earned=calcPayroll(g,grade,g.perks);
  d.coins+=earned;

  const record=g.score>prevBestBeforeRun;
  if(record)setHighScore(mode,g.score);

  // Story campaign progression
  let canAdvance=false;
  if(mode==='story' && g.lives>0 && g.boss?.won){
    if(gradeRank(grade)>gradeRank(d.dayGrades[g.day]))d.dayGrades[g.day]=grade;
    if(g.day<5 && d.unlockedDay<=g.day){d.unlockedDay=g.day+1}
    if(g.day<5)canAdvance=true;
    awardBadge('clockedOut');
    if(g.day===5)awardBadge('weekendHero');
  }
  if(mode==='sprint' && g.perfect===30)awardBadge('purrfect30');
  if(mode==='daily' && g.lives>0){
    const today=todayKey();
    if(d.lastDaily!==today){d.dailyStreak=(d.dailyStreak||0)+1;d.lastDaily=today}
  }
  if(g.record>=30)awardBadge('smoothOp');
  if((d.totalCats||0)>=10)awardBadge('catWhisperer');
  store.save();

  const [rawTitle,rawCap]=t.ui.endings[key]||t.ui.endings.onTime;
  const caption=rawCap.replace('{t}',Math.floor(g.time)).replace('{w}',g.wave).replace('{p}',g.perfect).replace('{s}',g.sorted);
  const st=t.ui.stats;
  const rows=[
    [st.time,Math.ceil(g.time)+'s'],
    [st.sorted,g.sorted],
    [st.perfect,g.perfect],
    [st.early,g.earlyHits],
    [st.combo,g.record],
    [st.cats,g.cats],
    [st.errors,g.errors],
    [st.best,highScore(mode)]
  ];
  if(g.jobs)rows.splice(6,0,[st.jobs,g.jobs]);
  if(mode==='endless')rows.splice(1,0,[st.wave,g.wave]);

  const slipHtml=`
    <div class="slipHeader">
      <div><p style="margin:0">${caption}</p><strong>${g.score} pts ${record?'★ NEW BEST!':''}</strong></div>
      <div class="stampBadge ${grade}">${grade}</div>
    </div>
    <div class="payBox"><span>🐟 ${t.ui.fishEarned}</span><b>+${earned} 🐟</b></div>
    ${rows.map(([a,b])=>`<div class="line">${a}<b>${b}</b></div>`).join('')}`;

  const actions=[];
  if(canAdvance)actions.push([t.nextDay,()=>{d.selectedDay=g.day+1;store.save();start()},'primary']);
  actions.push([t.playAgain,start,canAdvance?'minor':'primary']);
  actions.push([
    [t.share,e=>{
      const text=formatShareSlip(g,grade,d.lang);
      navigator.clipboard?.writeText(text).catch(()=>{});
      txt(e.target,t.copied);
      audio.chime([659,880]);
    },'minor'],
    [t.clockOut,home,'minor']
  ]);

  dialog(rawTitle,slipHtml,actions);
  audio.gradeStamp(grade);
}

$('#choose').onclick=chooseMode;
$('#lockerBtn').onclick=()=>openLocker(0);
$('#start').onclick=start;
$('#guide').onclick=howTo;
$('#pause').onclick=()=>pause();
panel.addEventListener('cancel',e=>{e.preventDefault();if(state==='pause')resume();else home()});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    audio.setMusic({playing:false});
    if(state==='playing')pause();
  }else if(!store.data.mute && ['home','modes','guide','locker'].includes(state)){
    audio.unlock();
    audio.setMusic({playing:true,home:true,fever:false,slow:false,urgent:false});
  }
});
window.addEventListener('blur',()=>{if(state==='playing')pause()});

function notice(message,duration=1.5){
  if(!shift)return;
  noticeUntil=shift.time+duration;tip=message;
  txt($('#notice'),message);$('#notice').hidden=false;
}
function say(line,seconds=1.4){
  if(!shift)return;
  talkUntil=shift.time+seconds;
  txt($('#talk'),line);$('#talk').hidden=false;
}
function flash(text,kind=''){
  const node=document.createElement('div');
  node.className='word'+(kind?' '+kind:'');
  node.textContent=text;
  $('#effects').append(node);
  node.onanimationend=()=>node.remove();
  if(reduced.matches){node.style.setProperty('animation','none','important');node.style.transform='translate(-50%,0)';setTimeout(()=>node.remove(),480)}
}
function pulse(el,frames=[{scale:1},{scale:1.15},{scale:1}],ms=200){
  if(!reduced.matches&&el)el.animate(frames,{duration:ms,easing:'ease-out'});
}
function stars(x,y,n=7){
  if(reduced.matches)return;
  for(let i=0;i<n;i++){
    const star=document.createElement('i');star.className='spark';star.textContent=i%2?'✦':'★';
    star.style.left=x+'%';star.style.top=y+'%';$('#effects').append(star);
    const a=i*Math.PI*2/n;
    star.animate([{transform:'scale(.4)'},{transform:'translate('+Math.cos(a)*9+'cqw,'+Math.sin(a)*7+'cqw) rotate(115deg)',opacity:0}],{duration:430}).onfinish=()=>star.remove();
  }
}
const destinations={left:[15,57],right:[85,57],up:[50,14],down:[50,89]};
function pawStormFX(){
  if(reduced.matches)return;
  for(const side of [-1,1]){
    const arm=document.createElement('div');
    arm.className='storm';
    arm.innerHTML='<svg viewBox="0 0 220 330"><path d="M35 330V151C-16 127 7 45 46 63C37 15 78 5 97 37C109 4 170 21 159 62C214 29 234 130 176 151V330" stroke="#4f2413" fill="#ffa83d" stroke-width="7"/><path d="M38 151C-14 124 6 45 48 68C39 17 77 11 98 44C116 5 166 30 155 70C212 32 227 130 173 151V187L131 174 100 191 82 172 38 185Z" fill="#fff3cc"/><path fill="#d55b1a" d="M38 218L119 237 38 249ZM173 256L92 273 173 293Z"/><use href="#paw" x="50" y="42" width="114" height="114" color="#ff8471"/></svg>';
    $('#effects').append(arm);
    const pose=(x,y,r)=>({transform:'translate('+side*x+'cqw,'+y+'cqw) rotate('+side*r+'deg)'});
    arm.animate([pose(34,24,30),pose(12,-9,4),pose(5,-15,-18),pose(10,26,20)],{duration:720,easing:'ease-out'}).onfinish=()=>arm.remove();
  }
}
function send(item,success){
  const node=boxes.get(item.id);if(!node)return;
  boxes.delete(item.id);
  if(reduced.matches){node.remove();return}
  const [x,y]=success?destinations[item.type]:[50,86];
  const top=parseFloat(node.style.top)||65;
  node.style.zIndex=900;
  node.animate([
    {left:'50%',top:top+'%',transform:'translate(-50%,-50%)'},
    {left:((50+x)/2)+'%',top:((top+y)/2-(success?10:0))+'%',transform:'translate(-50%,-50%) rotate('+(x<50?-12:12)+'deg) scale(.84)',offset:.5},
    {left:x+'%',top:y+'%',transform:'translate(-50%,-50%) scale(.12)',opacity:.25}
  ],{duration:success?250:185,easing:'ease-in'}).onfinish=()=>node.remove();
}
function shake(){
  board.classList.remove('shake');void board.offsetHeight;board.classList.add('shake');
}
board.addEventListener('animationend',e=>{if(e.target===board)board.classList.remove('shake')});

function drawSeal(boss){
  const t=L().ui;
  $('#seal').innerHTML=boss.won?`<strong>${store.data.lang==='zh'?'拒签！':'DENIED!'}</strong>`:boss.sequence.map((k,i)=>
   '<b class="'+(i<boss.index?'passed':i===boss.index?'next':'')+'">'+TYPES[k].arrow+'</b>').join('');
  txt($('#boss h2'),boss.won?t.weekendQ:t.oneLast);
  txt($('#boss p'),boss.won?t.parcelOpened:t.followArrows);
}

function report(name,data){
  if(['hit','wrong','skill','step','misstep','bonus','crack'].includes(name))
    crew.cue(name==='hit'&&data.perfect?'perfect':name,shift.time);
  const t=L(), zh=store.data.lang==='zh';
  switch(name){
    case 'memo':readMail(data);break;
    case 'draft':openDraft(data);break;
    case 'protected':
      send(data,false);say(zh?'盾挡住了！':'Saved!');flash('SHIELD!');audio.shield();break;
    case 'jobEnd':notice(data);break;
    case 'spawn':{
      const node=drawBox(data,store.data.lang);
      boxes.set(data.id,node);$('#parcels').prepend(node);
      if(data.mod==='group'){
        for(const offset of [-1,1]){
          const copy=node.querySelector('svg:not(.bundle)').cloneNode(true);
          copy.querySelector('defs')?.remove();
          copy.classList.add('bundle');
          copy.style.transform='translate('+offset*29+'%,-16%) rotate('+offset*12+'deg) scale(.79)';
          node.prepend(copy);
        }
        notice(zh?'完美踩线 = 一击三连清！':'Perfect hit = all 3 boxes!',1.7);
      }else if(data.mod==='cat')notice(zh?'纸箱里混进小猫了！向上 ↑':'Cat on board! Send up ↑',1.48);
      else if(data.mod==='heavy')notice(t.ui.heavyTip,1.6);
      else if(data.mod==='express')notice(t.ui.expressTip,1.5);
      else if(data.mod==='flip')notice(t.ui.flipTip,1.5);
      break;
    }
    case 'crack':{
      const el=boxes.get(data.id);
      if(el){
        refreshBox(el,data,store.data.lang);
        el.classList.remove('cracked');void el.offsetHeight;el.classList.add('cracked');
      }
      flash(zh?'敲裂！再拍一次！':'CRACK! 1 MORE!');
      audio.crack();
      stars(50,62,5);
      break;
    }
    case 'flip':{
      const el=boxes.get(data.id);
      if(el){
        refreshBox(el,data,store.data.lang);
        el.classList.add('flipped');
      }
      audio.flip();
      break;
    }
    case 'earlyWrong':
      notice(t.ui.wrongEarly,0.8);
      audio.chime([240],0.04,'triangle');
      break;
    case 'tooEarly':
      if(shift.time<10)notice(t.ui.waitGold,0.65);
      break;
    case 'phase':{
      const msgs=zh?['','易碎件往下送 ↓','特殊件往上送 ↑',mode==='endless'?'新货车到达！开始加速':'最后冲刺！坚持住！']:
        ['','Fragile parcels go down ↓','Special parcels go up ↑',mode==='endless'?'Next load! Picking up speed':'Last truck! Hang in there!'];
      if(msgs[data])notice(msgs[data],1.8);
      audio.chime([523,659,784]);break;
    }
    case 'warn':notice((zh?'即将触发：':'Up next: ')+(t.events[data]?.[0]||EVENTS[data][0]),1.32);break;
    case 'event':{
      const lines=zh?{nap:'终于能喘口气！',check:'快假装很忙！',rush:'怎么全是猫粮？！',gold:'亮闪闪！',fish:'加餐时间！',boost:'火力全开！'}:
        {nap:'My turn next!',check:'Act busy!',rush:'More kibble?!',gold:'Shiny!',fish:'Tuna time!',boost:'Power up!'};
      say(lines[data]||'');audio.chime([392,587,784]);break;
    }
    case 'bonus':notice(data);audio.chime([660,880,990]);break;
    case 'hit':{
      const {item,gain,perfect,early,extra,count}=data;
      if(item.mod==='cat' && item.catBreed){
        const isNew=store.recordCat(item.catBreed);
        if(isNew){
          const cname=t.cats[item.catBreed]?.[0]||item.catBreed;
          showToast(`🐱 ${zh?'解锁图鉴':'Cat-alog'}: ${cname}!`);
        }
        if(store.data.totalCats>=10)awardBadge('catWhisperer');
      }
      if(item.order){
        const m=t.memos[item.order.key];
        say(item.order.line||m?.l0||'Done!');
      }else if(count===3)say(zh?'三连暴击！':'Triple stamp!');
      else if(item.mod==='cat')say(zh?'抓到你啦！':'Got you!');
      else if(shift.combo===15)say(zh?'狂热时刻！':'FEVER TIME!');
      else if(shift.combo%10===0)say(zh?'手速起飞！':'Hot paws!');
      else if(shift.energy===100&&!$('#skill').classList.contains('charged'))say(t.ui.pawStorm+'!');

      send(item,true);
      const label=extra||(perfect?'PERFECT!':early?'EARLY':'GOOD');
      flash(`${label} +${gain}`,early?'early':'');
      stars(...destinations[item.type],perfect?10:4);
      audio.stamp(shift.combo,perfect,early);
      if(perfect && !reduced.matches){
        hitstopUntil=performance.now()+26;
        board.classList.add('hitstop');
      }
      if(shift.combo>=30)awardBadge('smoothOp');
      pulse($('#score'));pulse($('#combo'));break;
    }
    case 'wrong':
      say(shift.lives===1?(zh?'最后一颗心！':'Last heart!'):(zh?'哎呀！':'Oops!'));
      send(data.item,false);shake();
      flash(data.why+' '+TYPES[data.item.type].arrow,'bad');
      audio.wrong();break;
    case 'skill':
      for(const item of data.items){
        if(item.mod==='cat'&&item.catBreed)store.recordCat(item.catBreed);
        send(item,true);
      }
      pawStormFX();stars(50,60,15);flash(`${t.ui.pawStorm.toUpperCase()}! +${data.gain}`);
      audio.pawStorm();break;
    case 'bossWarn':
      notice(t.ui.bossIncoming,2.0);
      audio.chime([330,392,494],0.06,'triangle');break;
    case 'boss':
      $('#effects').replaceChildren();$('#boss').hidden=false;$('#notice').hidden=true;
      drawSeal(data);audio.chime([262,330,392,523]);break;
    case 'misstep':shake();audio.chime([160],0.1,'triangle');break;
    case 'step':
      drawSeal(data);audio.chime(data.won?[659,784,1046]:[392+data.index*110]);stars(50,35);break;
    case 'end':settle(data);break;
  }
}

const controls={};
for(const dir of directions){
  const type=TYPES[dir];controls[dir]=[];
  for(const region of ['#targets','#pad']){
    const btn=document.createElement('button');
    btn.dataset.dir=dir;btn.dataset.arrow=type.arrow;
    btn.setAttribute('aria-label',type.arrow+type.label);
    if(region==='#pad')btn.textContent=type.arrow+' '+type.label;
    $(region).append(btn);controls[dir].push(btn);
    btn.onclick=()=>sortParcel(dir);
  }
}
function sortParcel(dir){
  if(state!=='playing')return;
  for(const btn of controls[dir]){
    btn.classList.add('press');setTimeout(()=>btn.classList.remove('press'),160);
  }
  shift.sort(dir);render();
}
function skill(){
  if(state!=='playing'||!shift.canSkill)return;
  const zh=store.data.lang==='zh';
  if(shift.mission||shift.queue.some(item=>item.order))notice(zh?'老板专单必须亲手分拣！':'By paw only! Finish the job first.',1);
  else if(shift.energy!==100)notice(zh?`充能 ${shift.energy}% · 完美命中充能更快`:`Charge ${shift.energy}% • Perfect hits charge faster`,1.1);
  else if(!shift.queue.length)notice(zh?'等包裹上带再放！':'Wait for a parcel first',0.85);
  else shift.useSkill();
  render();
}
$('#skill').onclick=$('#mobileSkill').onclick=skill;

function tease(who){
  if(state!=='playing'||shift.boss)return;
  const zh=store.data.lang==='zh';
  crew.cue(who,shift.time);
  if(who==='pet'){
    const boosted=shift.petBonus();
    say(boosted?(zh?'士气大涨！+5%':'Purr power! +5%'):(zh?'呼噜呼噜～':'Prrrrr!'));
    if(boosted)flash('+5% ⚡');
    audio.purr();
    if(shift.petCount>=5)awardBadge('headPat');
  }else{
    const slowedCheck=shift.pokeBonus();
    say(slowedCheck?(zh?'老板走神了！+1.5秒':'Distracted! +1.5s'):(zh?'快装作很忙！':'He saw that!'));
    if(slowedCheck)flash('+1.5s 💨');
    audio.poke();
    if(shift.pokeCount>=5)awardBadge('hrViolation');
  }
}
$('#pet').onclick=()=>tease('pet');
$('#prod').onclick=()=>tease('prod');

const bindings={ArrowLeft:'left',ArrowRight:'right',ArrowDown:'down',ArrowUp:'up',KeyA:'left',KeyD:'right',KeyS:'down',KeyW:'up'};
window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
  const key=e.code;
  if(state==='mail'){
    if(['Digit1','Digit2','Numpad1','Numpad2'].includes(key)){
      e.preventDefault();if(!e.repeat)answerMail(Number(key.slice(-1))-1);
    }else if(bindings[key]||key==='Space')e.preventDefault();
    return;
  }
  if(state==='draft'){
    if(['Digit1','Digit2','Digit3','Numpad1','Numpad2','Numpad3'].includes(key)){
      e.preventDefault();if(!e.repeat)chooseCard(Number(key.slice(-1))-1);
    }else if(bindings[key]||key==='Space')e.preventDefault();
    return;
  }
  if(state==='playing'&&(bindings[key]||['KeyP','Escape','Space'].includes(key))){
    e.preventDefault();if(e.repeat)return;
    if(key==='KeyP'||key==='Escape')pause();
    else if(key==='Space')skill();
    else sortParcel(bindings[key]);
  }else if(!e.repeat&&state==='pause'&&key==='KeyP'){e.preventDefault();resume()}
  else if(!e.repeat&&state==='home'&&['Space','Enter'].includes(key)&&document.activeElement===document.body){e.preventDefault();start()}
});

const timer=$('#timer b'), scoreEl=$('#score'), msg=$('#event'), paceEl=$('#pace');

function render(){
  const g=shift;if(!g)return;
  const t=L(), zh=store.data.lang==='zh';
  crew.render(g,reduced.matches);

  // Sync dynamic hearts (supports 3 or 4 hearts via Emergency Tuna card)
  if(renderedMaxLives!==g.maxLives){
    renderedMaxLives=g.maxLives;
    $('#lives').innerHTML='<svg><use href="#life"/></svg>'.repeat(g.maxLives);
  }
  all('#lives svg').forEach((el,i)=>el.classList.toggle('lost',g.lives<=i));

  const chasing=g.mission?.task==='cover'||g.mission?.task==='vip';
  $('#laserDot').hidden=!chasing;
  if(chasing&&!reduced.matches){
    $('#laserDot').style.left=72+6*Math.sin(7*g.time)+'%';
    $('#laserDot').style.top=17+5*Math.sin(9*g.time)+'%';
  }
  const packed=g.mail?.key==='boxed'||g.delivery?.key==='boxed'||g.queue.some(i=>i.order?.key==='boxed');
  board.classList.toggle('bossAway',!!packed);
  $('#prod').disabled=!!packed;

  const timed=Number.isFinite(g.rules.limit);
  const seconds=timed?Math.max(0,Math.ceil(g.rules.limit-g.time)):Math.floor(g.time);
  $('#talk').hidden=g.time>=talkUntil||!!g.boss;
  $('#tracks').style.setProperty('--offset',g.travel%1);
  $('#tracks').hidden=!!g.boss;
  if(seconds!==tickSecond && state==='playing'){
    tickSecond=seconds;
    if(timed && seconds>0 && seconds<=10 && !g.boss?.won)audio.chime([seconds>5?560:760],0.03,'triangle');
  }
  txt(timer,pad2(Math.floor(seconds/60))+':'+pad2(seconds%60));
  const urgent=timed && seconds<=10;
  $('#timer').classList.toggle('urgent',urgent);
  txt(scoreEl,String(g.score).padStart(5,'0'));

  // Context / PB Pace pill
  if(mode==='sprint' && prevBestBeforeRun>0){
    const expected=Math.round(prevBestBeforeRun*(g.time/30));
    const diff=g.score-expected;
    paceEl.hidden=false;
    paceEl.className=diff>=0?'ahead':'behind';
    txt(paceEl,(diff>=0?t.ui.pbAhead:t.ui.pbBehind)+diff);
  }else if(mode==='story'){
    paceEl.hidden=false;paceEl.className='tag';
    txt(paceEl,t.days[DAYS[g.day-1].key].short);
  }else if(mode==='endless'){
    paceEl.hidden=false;paceEl.className='tag';
    txt(paceEl,zh?`第${g.wave}波`:`${t.ui.wave} ${g.wave}`);
  }else if(mode==='daily'){
    paceEl.hidden=false;paceEl.className='tag';
    txt(paceEl,`${g.sorted}/40`);
  }else{
    paceEl.hidden=true;
  }

  $('#sunset').style.opacity=Math.max(0,(g.time-40)/60);
  board.classList.toggle('fever',g.fever && !g.boss);
  $('#feverTag').hidden=!g.fever;

  if(state==='playing')audio.setMusic({playing:true,home:false,fever:g.fever,slow:g.slow,urgent});

  for(const item of g.queue){
    const el=boxes.get(item.id), age=item.age;
    if(!el)continue;
    el.style.top=(18+22.5*age)+'%';
    el.style.width=(9.3+age*4.05)+'%';
    el.style.opacity=Math.min(age*6,1);
    el.style.zIndex=2+Math.round(age*100);
    el.classList.toggle('active',item===g.front&&g.onGold);
  }
  board.classList.toggle('ready',g.canSort||g.canEarly);
  board.classList.toggle('gold',g.onGold);

  const f=g.front;
  const teach=f&&(f.id<=4||f.mod==='cat'||f.order||(g.day===1&&f.id<=6));
  const shownDir=f?(f.mod==='flip'&&!f.flipped?null:f.type):null;
  for(const dir of directions){
    const lit=!!((g.canSort||g.canEarly)&&teach&&shownDir===dir);
    for(const btn of controls[dir])btn.classList.toggle('hint',lit);
  }
  $('#combo').hidden=g.combo<2;
  txt($('#combo strong'),g.combo);
  txt($('#combo small'),'× '+g.multiplier);
  $('#skill b').style.width=g.energy+'%';
  txt($('#mobileSkill b'),g.energy+'%');
  for(const btn of [$('#skill'),$('#mobileSkill')]){
    btn.classList.toggle('charged',g.energy===100&&g.canSkill);
    btn.disabled=!g.canSkill;
  }
  if(g.time>=noticeUntil)$('#notice').hidden=true;

  $('#shield').hidden=!g.shields;
  txt($('#shield b'),g.shields>1?g.shields:'');

  let eventText='', eventLine='';
  const e=g.event;
  if(e){
    const [eTitle,eHint]=t.events[e.type]||EVENTS[e.type];
    const duration=EVENTS[e.type][2];
    const leftSec=duration?' '+Math.max(1,Math.ceil(e.at+duration-g.time))+'s':'';
    const detail={
      check:`${e.streak}/5 • +100`,
      fish:`${e.catch}/3 • ${g.lives<g.maxLives?'+1 ♥':'+60'}`,
      gold:`Perfect +30 • +${e.earned}`,
      boost:g.energy===100?'MAX • +15':eHint,
      rush:`← ${e.remaining+g.queue.filter(i=>i.mod==='food').length}`
    }[e.type]||eHint;
    eventText=eTitle+leftSec+'<small>'+detail+'</small>';
    eventLine=eTitle+leftSec+' / '+detail;
  }else if(g.slow)eventLine=eventText=zh?'猫爪风暴 · 慢动作':'Paw Storm • Slow motion';

  const delivery=g.queue.find(item=>item.order);
  if(delivery||g.mission){
    const job=g.mission;
    const headline=delivery?(delivery.order.key==='boxed'?(zh?'箱中老板':'Boss in a Box'):(zh?'老板午饭':'Lunch Run')):
      job.task==='cover'?(zh?'代理店长':'Acting Manager'):
      job.task==='vip'?(zh?'VIP 加急':'VIP Rush'):
      job.task==='audit'?(zh?'突击抽检':'Safety Audit'):(zh?'双完美对赌':'Double or Nothing');
    const task=delivery?`${t.types[delivery.type]} ${TYPES[delivery.type].arrow}`:
      job.task==='perfect'?`${job.perfect}/2 Perfect • ${job.left}`:`${job.left} ${zh?'箱剩余':'left'}`;
    eventText=headline+'<small>'+task+'</small>';
    eventLine=headline+' / '+task;
  }
  if(msg.innerHTML!==eventText)msg.innerHTML=eventText;
  msg.hidden=!eventText;
  if(msg.dataset.type!==(e?.type||''))msg.dataset.type=e?.type||'';
  txt($('#mobileEvent'),eventLine||`${t.modes[g.mode].title} · ${g.sorted}`);

  if(g.boss){
    const pct=Math.max(0,((g.rules.limit-g.time)/(g.boss.duration||5))*100);
    $('.meter i').style.width=pct+'%';
  }
  if(mobile.matches){
    const label=f?(f.mod==='cat'?(zh?'救猫':'Rescue'):f.mod==='flip'&&!f.flipped?'???':t.types[f.type]):'';
    let hint=(g.canSort||g.canEarly)&&f?(g.onGold?(zh?'就是现在！':'Now! '):'')+(f.mod==='flip'&&!f.flipped?'???':TYPES[f.type].arrow+' '+label):
      !$('#notice').hidden?tip:t.ui.waitGold;
    if(g.boss)hint=g.boss.won?t.ui.parcelOpened:g.boss.sequence.slice(g.boss.index).map(k=>TYPES[k].arrow).join(' ');
    txt($('#mobileHint'),hint);
  }
}

function loop(now){
  if(state==='playing'){
    if(now<hitstopUntil){
      last=now;
      requestAnimationFrame(loop);
      return;
    }
    board.classList.remove('hitstop');
    let delta=Math.max(0,(now-last)/1000);last=now;
    if(delta>1){pause();requestAnimationFrame(loop);return}
    while(state==='playing'&&delta>0){
      const part=Math.min(1/60,delta);shift.tick(part);delta-=part;
    }
    render();
  }
  requestAnimationFrame(loop);
}

applyLocale();
home();
requestAnimationFrame(loop);
