// Run offline simulation checks with: node checks.cjs
const assert = require('node:assert/strict');
const {Shift,MEMOS,TIMES} = require('./shift.js');
const {DAYS,calcGrade,calcPayroll,formatShareSlip} = require('./meta.js');

function play(s,until,move=g=>g.sort(g.front.type)){
  while(!s.done && s.time<until){
    if(s.mail)s.reply(-1);
    if(s.draft)s.pickCard(0);
    s.tick(1/60);
    if(s.onGold)move(s);
  }
  return s;
}

// 1. 5-Day Story Campaign (Mon..Fri)
for(const d of DAYS){
  const s=play(new Shift(()=>{},'story',{day:d.day}),d.bossAt+0.15);
  assert.equal(s.lives,3,`Day ${d.day} full lives before boss`);
  assert(s.boss,`Day ${d.day} boss triggered`);
  assert.equal(s.boss.sequence.length,d.bossLen);
  s.boss.sequence.forEach(dir=>s.sort(dir));
  assert(s.boss.won,`Day ${d.day} boss won`);
  play(s,d.limit);
  assert(s.done);
  assert(['S','A','B'].includes(calcGrade(s)));
  assert(calcPayroll(s,calcGrade(s))>0);
}

// 2. Early-press forgiveness (no heart loss on early correct OR early wrong!)
const earlyTest=new Shift(()=>{},'story',{day:1});
while(!earlyTest.canEarly)earlyTest.tick(1/60);
const wrongDir=earlyTest.front.type==='left'?'right':'left';
earlyTest.sort(wrongDir);
assert.equal(earlyTest.lives,3,'Early wrong tap must not cost a heart');
earlyTest.sort(earlyTest.front.type);
assert.equal(earlyTest.lives,3);
assert.equal(earlyTest.earlyHits,1);
assert.equal(earlyTest.sorted,1);

// 3. Heavy x2 parcel (cracks on Good, shatters on Perfect)
const heavyTest=new Shift(()=>{},'story',{day:3});
heavyTest.queue=[{id:99,type:'left',mod:'heavy',age:TIMES.open+0.02,base:28,speed:1,hp:2,maxHp:2}];
heavyTest.sort('left');
assert.equal(heavyTest.queue.length,1,'Heavy cracks on non-perfect');
assert.equal(heavyTest.queue[0].hp,1);
heavyTest.sort('left');
assert.equal(heavyTest.queue.length,0,'Heavy clears on second tap');

// 4. Express overtaking & Flip reveal
const fastTest=new Shift(()=>{},'story',{day:4});
fastTest.queue=[
  {id:1,type:'left',mod:'',age:0.5,base:10,speed:1,hp:1,maxHp:1},
  {id:2,type:'right',mod:'express',age:0.4,base:26,speed:1.44,hp:1,maxHp:1}
];
for(let i=0;i<60;i++)fastTest.tick(1/60);
assert.equal(fastTest.front.id,2,'Express parcel overtakes to front');

// 5. Sprint determinism
for(let i=0;i<2;i++){
  const sprint=play(new Shift(()=>{},'sprint'),30);
  assert(sprint.done && sprint.sorted===30 && sprint.perfect===30);
}

// 6. Daily seeded determinism & Emoji Pay Slip
const d1=play(new Shift(()=>{},'daily',{seedDate:'2026-12-17'}),60);
const d2=play(new Shift(()=>{},'daily',{seedDate:'2026-12-17'}),60);
assert(d1.done && d2.done);
assert.equal(d1.score,d2.score,'Daily seed produces identical run');
assert(formatShareSlip(d1,calcGrade(d1),'zh').includes('猫咪速递'));

// 7. Endless Roguelite wave draft
let drafted=0;
const endless=new Shift(n=>{if(n==='draft')drafted++},'endless');
play(endless,95);
assert(drafted>=2,'Endless triggers 30s wave card drafts');
assert(endless.cards.length>=2);

// 8. All 6 Boss Mails
for(const key of Object.keys(MEMOS)){
  const g=new Shift(()=>{},'story',{day:5});
  g.schedule=[];g.mailDeck=[key];g.mailTimes=[8];
  play(g,8.05);
  assert.equal(g.mail?.key,key);
  g.reply(0);
  assert(!g.mail);
}

console.log('ALL P0/P1/P2 CHECKS PASSED!');
