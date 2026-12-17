'use strict';
// Core shift simulation (DOM-independent): 5-Day Story, Sprint, Daily Seed, Endless Roguelite.
const _meta = typeof module !== 'undefined' ? require('./meta.js') : globalThis;
const TYPES = {
  left:  { label:'Regular', arrow:'←', key:'A', points:10, paint:['#F4B66E','#C98042','#FFDA98'] },
  right: { label:'Chilled', arrow:'→', key:'D', points:10, paint:['#59C9F5','#218DC8','#ADEFFF'] },
  down:  { label:'Fragile', arrow:'↓', key:'S', points:15, paint:['#FF8475','#D44842','#FFC5A4'] },
  up:    { label:'Special', arrow:'↑', key:'W', points:20, paint:['#554750','#282436','#847783'] }
};
const EVENTS = {
  nap:   ['Catnap', 'Belt at half speed', 5],
  check: ['Boss Check', '5 in a row', 9],
  rush:  ['Kibble Rush', 'Kibble goes left', 0],
  fish:  ['Snack Break', 'Sort 3 for a heart', 8],
  gold:  ['Gold Rush', '+30 per Perfect', 7],
  boost: ['Power Paws', 'Double charge', 7]
};
const TIMES = { early:1.34, open:1.6, gold:2.0, tolerance:0.15, end:2.4 };
const directions = Object.keys(TYPES);
const MODES = {
  story:   { title:'Story',   tag:'5-Day Week', desc:'Work Mon–Fri, unlock new parcel chaos, and clock out for the weekend!', limit:90, cutoff:82, key:'story', fair:false },
  sprint:  { title:'Sprint',  tag:'30s · Fair', desc:'Same 30 boxes every run. Race your personal best pace.', limit:30, cutoff:27.6, key:'sprint', fair:true },
  daily:   { title:'Daily',   tag:'Daily Seed', desc:'Same 40 boxes for everyone today. Share your emoji pay slip!', limit:58, cutoff:54, key:'daily', fair:true },
  endless: { title:'Endless', tag:'Roguelite',  desc:'Survive escalating truck waves and draft 1 of 3 perks every 30s.', limit:Infinity, cutoff:Infinity, key:'endless', fair:false }
};
const SPRINT = [0,1,0,2,1,3,2,0,1,2,3,0,3,1,2,0,0,1,3,2,1,3,0,2,1,2,3,1,0,3];
const MEMOS = {
  boxed:{
    subject:'I shipped myself.',
    text:'I climbed in to check the padding. Someone taped the box shut. Ginger, I can hear the conveyor.',
    answers:[
      {label:'Rescue the boss',hint:'↑ Special · +120 pts',dir:'up',bonus:120,line:'You saw nothing.'},
      {label:'Send him to Hawaii',hint:'← Regular · 1 shield',dir:'left',shield:true,line:'Aloha, boss!'}
    ]
  },
  lunch:{
    subject:'My lunch is in transit.',
    text:'My tuna sandwich is on its way to a very confused accountant. Can you intercept it?',
    answers:[
      {label:'Put it on ice',hint:'→ Chilled · +1 heart or 80 pts',dir:'right',heal:true,line:'Lunch saved!'},
      {label:'Deliver as ordered',hint:'← Regular · +110 pts',dir:'left',bonus:110,line:'Enjoy, Dave!'}
    ]
  },
  dot:{
    subject:'The red dot is back.',
    text:'It was on my desk. Now it’s on the wall. You’re in charge until I catch it.',
    answers:[
      {label:'Cover the shift',hint:'Next 3 boxes · +40 per hit',task:'cover',line:'I run this place!'},
      {label:'Take a breather',hint:'Half speed for 5 seconds',slow:5,line:'Nice and easy.'}
    ]
  },
  overtime:{
    subject:'One tiny favor…',
    text:'I promised the board two perfect deliveries. Apparently they meant today. Help me out?',
    answers:[
      {label:'Double or nothing',hint:'2 Perfects in 3 boxes · +180 pts',task:'perfect',line:'Deal!'},
      {label:'Ask for a raise',hint:'Get 60 points now',bonus:60,line:'Paid in tuna!'}
    ]
  },
  vip:{
    subject:'VIP express rush!',
    text:'A billionaire cat wants 3 boxes delivered right now. Big tip if you handle the speed.',
    answers:[
      {label:'Accept VIP rush',hint:'Next 3 boxes · +60 each + Shield',task:'vip',line:'VIP coming through!'},
      {label:'Standard queue',hint:'Calm belt 4s · +40 pts',slow:4,bonus:40,line:'Safety first.'}
    ]
  },
  audit:{
    subject:'Surprise safety audit!',
    text:'The warehouse inspector is peering through the window. Impress them or bribe them?',
    answers:[
      {label:'Show off skills',hint:'3 hits in a row · +170 pts',task:'audit',line:'Watch this!'},
      {label:'Offer tuna bribes',hint:'+1 shield right away',instantShield:true,line:'Smooth talking!'}
    ]
  }
};

class Shift {
  constructor(report=()=>{}, mode='story', opts={}) {
    this.mode = mode;
    this.rules = {...MODES[mode]};
    this.day = mode==='story' ? Math.max(1, Math.min(5, opts.day || 5)) : 0;
    this.dayCfg = mode==='story' ? _meta.DAYS[this.day - 1] : null;
    if (this.dayCfg) {
      this.rules.limit = this.dayCfg.limit;
      this.rules.cutoff = this.dayCfg.cutoff;
    }
    this.seedDate = mode==='daily' ? (opts.seedDate || _meta.todayKey()) : '';
    this.rand = mode==='daily' ? _meta.mulberry32(_meta.hashStr('kitty-daily-' + this.seedDate)) : Math.random;
    this.perks = this.rules.fair ? [] : [...(opts.perks || [])];
    this.foundCats = [...(opts.foundCats || [])];
    this.cards = [];
    this.cushions = 0;
    this.maxLives = 3;
    Object.assign(this, {
      report, time:0, lives:3, score:0, energy:0, combo:0, record:0,
      perfect:0, earlyHits:0, sorted:0, cats:0, errors:0, queue:[], next:0, serial:0, split:0,
      specialAt:0, heartSent:false, catSent:false, slowUntil:0, event:null,
      boss:null, bossWarned:false, done:false, phase:0, travel:0,
      wave:1, nextDraftAt:30, draft:null, history:[], rescuedBreeds:[],
      lastPet:-99, lastPoke:-99, petCount:0, pokeCount:0, totalSpawnCap: mode==='sprint'?30:mode==='daily'?40:Infinity
    });
    this.shields = this.hasPerk('excuse') ? 1 : 0;
    this.jobs = 0;
    this.mailTimes = mode==='story' ? [...this.dayCfg.mailTimes] : mode==='endless' ? [8] : [];
    this.mailDeck = ['boxed'];
    this.mail = null;
    this.delivery = null;
    this.mission = null;
    this.deck = [];
    if (mode==='sprint') {
      this.phase = 3;
      this.schedule = [{at:7,type:'check'},{at:19,type:'gold'}];
    } else if (mode==='daily') {
      this.phase = 3;
      this.schedule = [12, 28].map(at => ({at, type:this.drawEvent(at)}));
      this.dailySeq = Array.from({length:40}, () => Math.floor(this.rand()*4));
    } else if (mode==='story') {
      this.schedule = this.dayCfg.eventTimes.map(at => ({at, type:this.drawEvent(at)}));
    } else {
      this.schedule = [{at:11, type:this.drawEvent(11)}];
    }
  }

  pick(list){ return list[Math.floor(this.rand()*list.length)] }
  hasPerk(id){ return this.perks.includes(id) }
  cardCount(id){ return this.cards.filter(c=>c===id).length }

  drawEvent(at, previous){
    const allowed = this.dayCfg ? this.dayCfg.eventPool : Object.keys(EVENTS);
    if (!this.deck.length) this.deck = [...allowed];
    const choices = this.deck.filter(k => k!==previous && (at>15 || !['check','rush'].includes(k)));
    const type = this.pick(choices.length ? choices : this.deck);
    this.deck.splice(this.deck.indexOf(type), 1);
    return type;
  }

  pickCatBreed(){
    const allCats = _meta.CATS;
    const unseen = allCats.filter(c => !this.foundCats.includes(c.id) && !this.rescuedBreeds.includes(c.id));
    const chosen = unseen.length ? this.pick(unseen) : this.pick(allCats);
    return chosen.id;
  }

  checkInbox(){
    if (!this.mailTimes.length || this.time < this.mailTimes[0] || this.event || this.draft ||
        this.front?.age > 1.32 || this.split || this.front?.mod==='group') return;
    const at = this.mailTimes.shift();
    if (this.mode==='endless') this.mailTimes.push(at + 39);
    if (!this.mailDeck.length) this.mailDeck = Object.keys(MEMOS).filter(k => k!==this.lastMail);
    const key = this.pick(this.mailDeck);
    this.mailDeck.splice(this.mailDeck.indexOf(key), 1);
    this.lastMail = key;
    this.mail = {...MEMOS[key], key};
    this.report('memo', this.mail);
  }

  checkDraft(){
    if (this.mode!=='endless' || this.draft || this.mail || this.event ||
        this.time < this.nextDraftAt || this.front?.age > 1.28 || this.split) return;
    this.wave++;
    this.nextDraftAt += 30;
    const pool = _meta.CARDS.filter(c => {
      if (c.id==='heavyDuty' && this.cardCount('heavyDuty')>0) return false;
      if (c.id==='tuna' && this.maxLives>=4 && this.lives>=4) return false;
      return true;
    });
    const bag = [...pool];
    const options = [];
    while (options.length < 3 && bag.length) {
      const idx = Math.floor(this.rand()*bag.length);
      options.push(bag.splice(idx, 1)[0]);
    }
    this.draft = { wave: this.wave, options };
    this.report('draft', this.draft);
  }

  pickCard(index){
    if (!this.draft) return null;
    const card = this.draft.options[index] || this.draft.options[0];
    this.draft = null;
    if (!card) return null;
    this.cards.push(card.id);
    if (card.id==='armor') this.shields += 2;
    if (card.id==='tuna') {
      this.maxLives = Math.min(4, this.maxLives + 1);
      this.lives = Math.min(this.maxLives, this.lives + 1);
    }
    if (card.id==='distract') { this.shields += 1; this.score += 150; }
    if (card.id==='cushion') this.cushions += 1;
    this.report('cardPicked', card);
    return card;
  }

  reply(index){
    if (!this.mail) return;
    const {key, answers} = this.mail, choice = answers[index];
    this.mail = null;
    if (!choice) return;
    if (choice.dir) {
      this.delivery = {...choice, key};
    } else if (choice.task) {
      this.mission = { task:choice.task, left:3, perfect:0, hits:0 };
    } else {
      if (choice.slow) this.slowUntil = Math.max(this.slowUntil, this.time + choice.slow);
      if (choice.bonus) this.score += choice.bonus;
      if (choice.instantShield) this.shields++;
    }
    return choice;
  }

  completeDelivery(item){
    const option = item.order;
    if (option.shield) this.shields++;
    if (option.heal && this.lives < this.maxLives) { this.lives++; return [0,'+1 HEART']; }
    return [option.bonus || (option.heal ? 80 : 0), option.shield ? 'SHIELD!' : option.heal ? 'FULL HP' : 'DELIVERED!'];
  }

  trackJob(success, perfect){
    const job = this.mission;
    if (!job) return 0;
    job.left--;
    if (success) job.hits++;
    if (perfect) job.perfect++;
    const t = job.task;
    let bonus = 0;
    if (t==='cover') bonus = success ? 40 : 0;
    else if (t==='vip') bonus = success ? 60 : 0;
    else if (t==='perfect') bonus = job.perfect >= 2 ? 180 : 0;
    else if (t==='audit') bonus = (!job.left && job.hits === 3) ? 170 : 0;
    const finished = !job.left || (t==='perfect' && job.perfect >= 2);
    if (finished) {
      const passed = t==='perfect' ? job.perfect>=2 : job.hits===3;
      if (passed) {
        this.jobs++;
        if (t==='vip') this.shields++;
      }
      const msg = t==='cover' ? 'The dot escaped!' :
        t==='vip' ? (passed ? 'VIP thrilled! +Shield' : 'VIP done!') :
        t==='audit' ? (passed ? 'Audit Aced! +170' : 'Audit over!') :
        (passed ? 'Deal closed! +180' : 'Nice try. No penalty!');
      this.report('jobEnd', msg);
      this.mission = null;
    }
    return bonus;
  }

  petBonus(){
    if (this.done || this.boss) return false;
    this.petCount++;
    if (this.time - this.lastPet >= 8 && this.canSkill && this.energy < 100) {
      this.lastPet = this.time;
      this.energy = Math.min(100, this.energy + 5);
      return true;
    }
    return false;
  }

  pokeBonus(){
    if (this.done || this.boss) return false;
    this.pokeCount++;
    if (this.time - this.lastPoke >= 10 && this.event?.type==='check') {
      this.lastPoke = this.time;
      this.event.at += 1.5;
      return true;
    }
    return false;
  }

  get multiplier(){ return this.combo>=30?3:this.combo>=20?2.5:this.combo>=10?2:this.combo>=5?1.5:1 }
  get fever(){ return this.combo >= 15 }
  get canSkill(){ return !this.done && (this.mode==='sprint'||this.mode==='daily'||this.time<this.rules.cutoff) }
  get slow(){ return this.canSkill && this.mode!=='sprint' && (this.time<this.slowUntil || this.event?.type==='nap') }
  get front(){ return this.queue[0] }
  get canEarly(){ return !!this.front && this.front.age >= TIMES.early && this.front.age < TIMES.open }
  get canSort(){ return !!this.front && this.front.age >= TIMES.open }
  get tolerance(){
    return TIMES.tolerance * (this.hasPerk('grip') ? 1.3 : 1) * (1 + this.cardCount('precision')*0.25);
  }
  get onGold(){ return this.canSort && Math.abs(this.front.age - TIMES.gold) <= this.tolerance + 1e-8 }

  get interval(){
    if (this.mode==='sprint') return 0.94;
    if (this.mode==='daily') return 0.98;
    if (this.mode==='endless') return [1.42, 1.18, 0.98, 0.88][this.phase];
    const base = [1.78, 1.38, 1.08, 0.86][this.phase];
    return base * (this.dayCfg ? this.dayCfg.intervalScale : 1);
  }

  get beltSpeed(){
    let s = 1;
    if (this.dayCfg) s *= this.dayCfg.speedMult;
    if (this.mode==='endless') s *= 1 + Math.min(0.65, Math.max(0, this.time - 60) / 180);
    s *= Math.pow(0.85, this.cardCount('oiled'));
    s *= Math.pow(1.12, this.cardCount('doubleShift'));
    s *= Math.pow(1.15, this.cardCount('turbo'));
    if (this.slow) s *= 0.5;
    // Gentle guided slowdown for the very first 4 parcels on Day 1 (Monday)
    if (this.dayCfg?.guided && this.front && this.front.id <= 4 && this.front.age >= 1.72 && this.front.age < 2.25) {
      s *= 0.34;
    }
    return Math.max(0.32, s);
  }

  spawn(){
    if (this.serial >= this.totalSpawnCap) return;
    const id = ++this.serial;
    const maxDirs = this.dayCfg ? Math.min(this.dayCfg.maxDirs, 2 + this.phase) : Math.min(4, 2 + this.phase);
    let type = this.pick(directions.slice(0, maxDirs)), mod = '', speed = 1, hp = 1, decoy = '', catBreed = '';
    const allowGroup = this.mode==='endless' || this.mode==='daily' || this.dayCfg?.allowGroup;
    const allowCat = this.mode==='endless' || this.mode==='daily' || this.dayCfg?.allowCat;
    const allowHeavy = this.mode==='endless' || this.mode==='daily' || this.dayCfg?.allowHeavy;
    const allowExpress = this.mode==='endless' || this.mode==='daily' || this.dayCfg?.allowExpress;
    const allowFlip = this.mode==='endless' || this.mode==='daily' || this.dayCfg?.allowFlip;

    if (this.delivery) {
      type = this.delivery.dir; mod = 'bossMail';
    } else if (this.mode==='sprint') {
      type = directions[SPRINT[id - 1]];
      if (id===12 || id===24) mod = 'heart';
    } else if (this.mode==='daily') {
      type = directions[this.dailySeq[id - 1]];
      if (id===10 || id===28) mod = 'heart';
      else if (id===6 || id===22) mod = 'group';
      else if (id===14 || id===33) mod = 'cat';
      else if (id===18 || id===35) mod = 'heavy';
      else if (id===16 || id===30) mod = 'express';
      else if (id===25) mod = 'flip';
    } else if (id <= 4 && this.mode!=='sprint') {
      type = ['left','right','left','left'][id - 1];
      if (id===4 && allowGroup) mod = 'group';
    } else if (this.split > 0) {
      this.split--; type = 'left';
    } else if (this.event?.type==='rush' && this.event.remaining > 0) {
      type = 'left'; this.event.remaining--; mod = 'food';
    } else if (this.phase >= 1 && !this.heartSent) {
      mod = 'heart'; this.heartSent = true;
    } else if (allowCat && this.phase >= 2 && !this.catSent) {
      mod = 'cat'; this.catSent = true; this.specialAt = id + 3 + Math.floor(this.rand()*5);
    } else if (this.specialAt && id >= this.specialAt) {
      const pool = ['heart'];
      if (allowCat) pool.push('cat');
      if (this.hasPerk('magnet')) pool.push('heart', allowCat ? 'cat' : 'heart');
      if (allowHeavy && this.phase >= 1) pool.push('heavy');
      if (allowExpress && this.phase >= 2) pool.push('express');
      if (allowFlip && this.phase >= 2) pool.push('flip');
      mod = this.pick(pool);
      this.specialAt = id + (this.hasPerk('magnet') ? 7 : 9);
    } else if (this.phase >= 1 && id > 6) {
      // Occasional organic special parcel in later days / endless
      const r = this.rand();
      if (allowHeavy && r < 0.08) mod = 'heavy';
      else if (allowExpress && this.phase >= 2 && r < 0.14) mod = 'express';
      else if (allowFlip && this.phase >= 2 && r < 0.19) mod = 'flip';
    }

    if (mod==='cat') { type = 'up'; catBreed = this.pickCatBreed(); }
    if (mod==='heavy') hp = 2;
    if (mod==='express') speed = 1.44;
    if (mod==='flip') {
      const others = directions.slice(0, maxDirs).filter(d => d !== type);
      decoy = this.pick(others.length ? others : ['left']);
    }
    const base = mod==='cat' ? 50 : mod==='heavy' ? 28 : mod==='express' ? 26 : mod==='flip' ? 24 : TYPES[type].points;
    const item = { id, type, mod, age:0, base, speed, hp, maxHp:hp, decoy, flipped:false, catBreed };
    if (mod==='bossMail') { item.order = this.delivery; this.delivery = null; }
    this.queue.push(item);
    this.report('spawn', item);
    this.next += this.interval;
  }

  tick(dt){
    if (this.done || this.mail || this.draft) return;
    this.time = Math.min(this.rules.limit, this.time + dt);
    if (this.time >= this.rules.limit) {
      if (this.mode==='story' && !this.boss?.won) this.hurt();
      this.finish(); return;
    }
    if (this.mode==='story') {
      const bossAt = this.dayCfg ? this.dayCfg.bossAt : 85;
      if (!this.bossWarned && this.time >= bossAt - 2.2) {
        this.bossWarned = true;
        this.report('bossWarn', bossAt - this.time);
      }
      if (this.time >= bossAt) {
        if (!this.boss) {
          const len = this.dayCfg ? this.dayCfg.bossLen : 4;
          const avail = directions.slice(0, this.dayCfg ? this.dayCfg.maxDirs : 4);
          const sequence = Array.from({length:len}, () => this.pick(avail));
          this.boss = { sequence, index:0, won:false, lock:0, startAt:bossAt, duration:this.rules.limit - bossAt };
          this.report('boss', this.boss);
        }
        return;
      }
    }
    // Phase progression
    if (this.dayCfg) {
      const u = this.dayCfg.unlockAt;
      const phase = this.time >= u[3] ? 3 : this.time >= u[2] ? 2 : this.time >= u[1] ? 1 : 0;
      if (phase !== this.phase) { this.phase = phase; this.report('phase', phase); }
    } else if (this.mode==='endless') {
      const st = this.time * 1.5;
      const phase = st >= 70 ? 3 : st >= 45 ? 2 : st >= 20 ? 1 : 0;
      if (phase !== this.phase) { this.phase = phase; this.report('phase', phase); }
    }

    const next = this.schedule[0];
    if (next && !next.warned && this.time >= next.at - 1.35) {
      next.warned = true; this.report('warn', next.type);
    }
    if (next && this.time >= next.at) {
      this.event = { ...this.schedule.shift(), streak:0, remaining:5, catch:0, earned:0 };
      if (this.mode==='endless' && !this.schedule.length) {
        const at = next.at + 13;
        this.schedule.push({ at, type:this.drawEvent(at, this.event.type) });
      }
      this.report('event', this.event.type);
    }
    if (this.event) {
      const e = this.event;
      if (e.type==='rush' ? e.remaining===0 && !this.queue.some(i=>i.mod==='food')
        : this.time >= e.at + EVENTS[e.type][2]) this.event = null;
    }

    const conveyorDt = dt * this.beltSpeed;
    this.travel += conveyorDt;
    for (const item of this.queue) {
      item.age += conveyorDt * (item.speed || 1);
      if (item.mod==='flip' && !item.flipped && item.age >= 0.82) {
        item.flipped = true;
        this.report('flip', item);
      }
    }
    // Sort queue so overtaking Express parcels are always cleanly recognized as front!
    if (this.queue.length > 1) this.queue.sort((a,b) => b.age - a.age);

    if (this.front?.age >= TIMES.end) this.reject('MISSED');
    if (this.done) return;

    this.next -= conveyorDt;
    if (this.next <= 0 && this.time < this.rules.cutoff && this.serial < this.totalSpawnCap) {
      if (this.front?.mod==='group') this.next = 0;
      else this.spawn();
    }
    // Daily finishes crisply once all 40 parcels are resolved
    if (this.mode==='daily' && this.serial >= this.totalSpawnCap && this.queue.length === 0) {
      this.finish(); return;
    }
    this.checkInbox();
    this.checkDraft();
  }

  hurt(){
    if (this.cushions > 0 && this.combo > 1) {
      this.cushions--;
      this.combo = Math.floor(this.combo / 2);
    } else {
      this.combo = 0;
    }
    this.lives--; this.errors++;
    if (this.event) this.event.streak = 0;
  }

  reject(why){
    const item = this.queue.shift();
    if (!item) return;
    if (item.mod==='group') this.split = 2;
    this.trackJob(false, false);
    if (this.shields) {
      this.shields--;
      this.report('protected', item);
      return;
    }
    this.history.push('X');
    this.hurt();
    this.report('wrong', {item, why});
    if (!this.lives) this.finish();
  }

  sort(dir){
    if (this.done || this.mail || this.draft) return;
    if (this.boss) {
      const b = this.boss;
      if (b.won || this.time < b.lock) return;
      if (dir !== b.sequence[b.index]) {
        b.lock = this.time + 0.18;
        this.report('misstep'); return;
      }
      if (++b.index === b.sequence.length) {
        b.won = true; this.score += 300;
      }
      this.report('step', b);
      return;
    }
    // Forgiving EARLY zone [1.34, 1.6): right dir saves the box, wrong dir warns without losing heart!
    if (!this.canSort) {
      if (this.canEarly) {
        if (dir === this.front.type) {
          this.resolveHit(false, true);
        } else {
          this.report('earlyWrong', dir);
        }
      } else {
        this.report('tooEarly', dir);
      }
      return;
    }
    if (dir !== this.front.type) { this.reject('OOPS!'); return; }
    this.resolveHit(this.onGold, false);
  }

  resolveHit(perfect, early){
    const item = this.front;
    const instantBreak = perfect || this.hasPerk('steelStamp') || this.cardCount('heavyDuty') > 0;
    if (item.mod==='heavy' && item.hp > 1 && !instantBreak) {
      item.hp--;
      // Satisfying recoil up the belt so player has clear time for the second tap
      item.age = Math.max(TIMES.open + 0.04, item.age - 0.34);
      this.report('crack', item);
      return;
    }

    this.queue.shift();
    const count = perfect && item.mod==='group' ? 3 : 1;
    if (item.mod==='group' && !perfect) this.split = 2;
    this.combo++; this.record = Math.max(this.record, this.combo);
    this.sorted += count;
    if (perfect) this.perfect++;
    if (early) this.earlyHits++;

    const boost = this.event?.type==='boost';
    const full = this.energy === 100;
    const chargeMult = (boost ? 2 : 1) * (this.hasPerk('espresso') ? 1.35 : 1) * (1 + this.cardCount('catnip')*0.4);
    this.energy = Math.min(100, Math.round(this.energy + (perfect ? 15 : early ? 4 : 5) * chargeMult));

    const perfMult = (2 + this.cardCount('raise') * 0.5) * (this.hasPerk('overtimePay') ? 1.25 : 1);
    const hitFactor = perfect ? perfMult : early ? 0.65 : (this.cardCount('precision') ? 0.6 : 1);
    const runMult = Math.pow(0.9, this.cardCount('oiled')) * Math.pow(1.35, this.cardCount('turbo'));
    let gain = Math.round((item.base * this.multiplier * hitFactor * count + this.cardCount('doubleShift') * 35) * runMult);
    let extra = early ? 'EARLY' : '';

    if (item.mod==='cat') {
      this.cats++;
      if (item.catBreed) this.rescuedBreeds.push(item.catBreed);
      gain += this.cardCount('kibbleMag') * 120;
      extra = 'SAVED!';
    }
    if (item.mod==='heavy' && instantBreak && item.maxHp === 2) {
      gain += 30 + this.cardCount('heavyDuty') * 50;
      extra = 'SMASH!';
    }
    if (item.mod==='heart') {
      if (this.lives >= this.maxLives) { gain += 50; extra = 'FULL HP'; }
      else { this.lives++; extra = '+1 LIFE'; }
    }
    if (count === 3) extra = 'TRIPLE!';
    if (item.order) {
      const [points, label] = this.completeDelivery(item);
      gain += points; extra = label; this.jobs++;
    }
    gain += this.trackJob(true, perfect);

    const e = this.event;
    if (e?.type==='check' && ++e.streak === 5) {
      const b = 100 + this.cardCount('kibbleMag') * 120;
      gain += b; this.event = null; this.report('bonus', 'Inspection passed! +' + b);
    } else if (e?.type==='fish' && ++e.catch === 3) {
      const b = 60 + this.cardCount('kibbleMag') * 120;
      if (this.lives < this.maxLives) { this.lives++; this.report('bonus', 'Snack time! +1 heart'); }
      else { gain += b; this.report('bonus', 'Three fish! +' + b); }
      this.event = null;
    } else if (e?.type==='gold' && perfect) {
      gain += 30; e.earned += 30; extra = 'GOLD!';
    } else if (boost && full) {
      gain += 15; extra = 'POWER!';
    }

    this.history.push(item.mod==='cat'?'C':item.mod==='heavy'?'H':item.mod==='express'?'E':perfect?'P':'G');
    this.score += gain;
    this.report('hit', { item, gain, perfect, early, extra, count });
  }

  useSkill(){
    if (this.mail || this.draft || !this.canSkill || this.energy < 100 || !this.queue.length) return;
    if (this.mission || this.queue.some(item => item.order)) return;
    const items = this.queue.splice(0);
    let gain = 0;
    for (const item of items) {
      const n = item.mod==='group' ? 3 : 1;
      this.sorted += n; gain += item.base * n;
      if (item.mod==='cat') {
        this.cats++;
        if (item.catBreed) this.rescuedBreeds.push(item.catBreed);
      }
      this.history.push(item.mod==='cat'?'C':'G');
    }
    const slowDur = 5 + this.cardCount('catnip') * 2;
    this.score += gain; this.energy = 0;
    this.slowUntil = this.mode==='sprint' ? 0 : this.time + slowDur;
    this.report('skill', { items, gain });
  }

  finish(){
    if (this.done) return;
    this.done = true;
    const key = this.mode==='endless' ? 'endless' :
      this.mode==='daily' && this.lives ? 'daily' :
      this.mode==='sprint' && this.lives ? (this.perfect===30 ? 'sprintPerfect' : 'sprintDone') :
      !this.lives ? 'quit' :
      !this.boss?.won ? 'overtime' :
      this.day===5 ? 'weekend' :
      this.lives >= this.maxLives ? 'earlyOut' :
      this.record >= 20 ? 'topCat' : 'onTime';
    this.report('end', { key });
  }
}
if (typeof module !== 'undefined') module.exports = { Shift, TYPES, TIMES, MODES, EVENTS, MEMOS };
