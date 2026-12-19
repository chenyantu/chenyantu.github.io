'use strict';
// Progression data, seeded PRNG, bilingual i18n, payroll/grading, and local persistence.
function hashStr(str){
  let h=2166136261>>>0;
  for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619)}
  return h>>>0;
}
function mulberry32(seed){
  let a=seed>>>0;
  return ()=>{
    a|=0;a=a+0x6D2B79F5|0;
    let t=Math.imul(a^a>>>15,1|a);
    t=t+Math.imul(t^t>>>7,61|t)^t;
    return ((t^t>>>14)>>>0)/4294967296;
  };
}
function todayKey(){
  const d=new Date();
  const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),day=String(d.getDate()).padStart(2,'0');
  return `${y}-${m}-${day}`;
}

const DAYS=[
  {day:1,key:'mon',limit:60,cutoff:52,bossAt:54.5,bossLen:3,speedMult:0.9,intervalScale:1.12,
    mailTimes:[],eventTimes:[16,35],eventPool:['nap','gold','boost'],
    maxDirs:3,unlockAt:[0,18,36,999],allowGroup:false,allowCat:false,allowHeavy:false,allowExpress:false,allowFlip:false,guided:true,rewardBase:45},
  {day:2,key:'tue',limit:70,cutoff:62,bossAt:64.5,bossLen:3,speedMult:0.96,intervalScale:1.05,
    mailTimes:[14],eventTimes:[12,29,48],eventPool:['nap','gold','fish','rush','boost'],
    maxDirs:4,unlockAt:[0,14,32,52],allowGroup:true,allowCat:false,allowHeavy:false,allowExpress:false,allowFlip:false,guided:false,rewardBase:65},
  {day:3,key:'wed',limit:75,cutoff:67,bossAt:69.5,bossLen:4,speedMult:1.0,intervalScale:1.0,
    mailTimes:[10,42],eventTimes:[11,26,43,58],eventPool:['nap','check','fish','gold','rush','boost'],
    maxDirs:4,unlockAt:[0,14,30,52],allowGroup:true,allowCat:true,allowHeavy:true,allowExpress:false,allowFlip:false,guided:false,rewardBase:85},
  {day:4,key:'thu',limit:85,cutoff:77,bossAt:79.5,bossLen:4,speedMult:1.04,intervalScale:0.96,
    mailTimes:[9,35,61],eventTimes:[11,25,40,56,69],eventPool:['nap','check','fish','gold','rush','boost'],
    maxDirs:4,unlockAt:[0,15,35,58],allowGroup:true,allowCat:true,allowHeavy:true,allowExpress:true,allowFlip:true,guided:false,rewardBase:105},
  {day:5,key:'fri',limit:90,cutoff:82,bossAt:84.6,bossLen:5,speedMult:1.08,intervalScale:0.94,
    mailTimes:[8,34,64],eventTimes:[11,24,38,53,72],eventPool:['nap','check','fish','gold','rush','boost'],
    maxDirs:4,unlockAt:[0,18,40,64],allowGroup:true,allowCat:true,allowHeavy:true,allowExpress:true,allowFlip:true,guided:false,rewardBase:140}
];

const PERKS=[
  {id:'grip',cost:80,icon:'🐾'},
  {id:'espresso',cost:100,icon:'☕'},
  {id:'excuse',cost:120,icon:'🛡️'},
  {id:'overtimePay',cost:140,icon:'💰'},
  {id:'magnet',cost:110,icon:'🐟'},
  {id:'steelStamp',cost:130,icon:'🔨'}
];

const OUTFITS=[
  {id:'classic',cost:0,icon:'🧢'},
  {id:'crown',cost:160,icon:'👑'},
  {id:'chef',cost:120,icon:'👨‍🍳'},
  {id:'shades',cost:140,icon:'😎'}
];

const CATS=[
  {id:'mochi',fur:'#fff5e4',ear:'#ffb199',patch:'#f39c4c',eye:'#351b12'},
  {id:'loaf',fur:'#3e3a42',ear:'#ff9f95',patch:'#fff6e6',eye:'#ffe169'},
  {id:'noodle',fur:'#f5e2c4',ear:'#6c4b3c',patch:'#6c4b3c',eye:'#4cc3f7'},
  {id:'shadow',fur:'#2b2633',ear:'#826270',patch:'#4a4257',eye:'#ffd83d'},
  {id:'wrinkles',fur:'#f5b9a8',ear:'#e28e7b',patch:'#e59d8d',eye:'#3e6b6b'},
  {id:'crumbs',fur:'#ffad42',ear:'#ff8d6b',patch:'#d65c1b',eye:'#351b12'},
  {id:'cloud',fur:'#e9edf2',ear:'#f7b2ba',patch:'#b8c4d4',eye:'#4495d6'},
  {id:'cardboard',fur:'#d6a063',ear:'#a86d37',patch:'#8c5222',eye:'#2c170e'}
];

const BADGES=[
  {id:'clockedOut',reward:40,icon:'⏰'},
  {id:'weekendHero',reward:120,icon:'🎉'},
  {id:'purrfect30',reward:100,icon:'✨'},
  {id:'catWhisperer',reward:80,icon:'🐱'},
  {id:'smoothOp',reward:70,icon:'🔥'},
  {id:'headPat',reward:40,icon:'💛'},
  {id:'hrViolation',reward:40,icon:'💨'},
  {id:'deckBuilder',reward:80,icon:'🃏'}
];

const CARDS=[
  {id:'oiled',tag:'safe',icon:'🛢️'},
  {id:'raise',tag:'score',icon:'📈'},
  {id:'armor',tag:'defense',icon:'🛡️'},
  {id:'catnip',tag:'skill',icon:'🌿'},
  {id:'tuna',tag:'heal',icon:'🍣'},
  {id:'doubleShift',tag:'risk',icon:'⚡'},
  {id:'precision',tag:'skill',icon:'🎯'},
  {id:'heavyDuty',tag:'utility',icon:'🔨'},
  {id:'kibbleMag',tag:'score',icon:'🧲'},
  {id:'distract',tag:'utility',icon:'🔴'},
  {id:'cushion',tag:'defense',icon:'🛋️'},
  {id:'turbo',tag:'risk',icon:'🚀'}
];

const I18N={
  en:{
    title:'Kitty Express: No Overtime!',
    brand:'KITTY EXPRESS',
    best:'Best',
    clockIn:'Clock In',
    howToPlay:'How to Play',
    locker:'Locker',
    settings:'Settings',
    chooseShift:'Choose a Shift',
    mainMenu:'Main Menu',
    playAgain:'Play Again',
    nextDay:'Next Day ▶',
    clockOut:'Clock Out',
    resume:'Resume',
    restart:'Restart',
    share:'Copy Pay Slip',
    copied:'Copied!',
    onBreak:'On Break',
    soundOn:'Sound On',
    soundOff:'Sound Off',
    bgmVol:'Music Volume',
    sfxVol:'SFX Volume',
    language:'Language',
    perksEquipped:'Desk Perks',
    noPerks:'Fair Rules (Perks Off)',
    modes:{
      story:{title:'Story',tag:'5-Day Week',desc:'Work Mon–Fri, unlock new parcel chaos, and clock out for the weekend!'},
      sprint:{title:'Sprint',tag:'30s · Fair',desc:'Same 30 boxes every run. Race your personal best pace.'},
      daily:{title:'Daily Shift',tag:'Daily Seed',desc:'Same 40 boxes for everyone today. Share your emoji pay slip!'},
      endless:{title:'Endless',tag:'Roguelite',desc:'Survive escalating truck waves and draft 1 of 3 perks every 30s.'}
    },
    days:{
      mon:{short:'Mon',name:'Mon · Orientation',desc:'Warm-up shift. Learn the gold zone & Paw Storm.'},
      tue:{short:'Tue',name:'Tue · Sale Surge',desc:'Adds Bulk ×3 bundles, Heart Stickers, and Boss Mail.'},
      wed:{short:'Wed',name:'Wed · Catastrophic',desc:'Rescuable Cats in boxes, Heavy ×2 crates & Boss Checks!'},
      thu:{short:'Thu',name:'Thu · Inbox Chaos',desc:'Fast Express parcels & Mislabelled flip boxes arrive!'},
      fri:{short:'Fri',name:'Fri · No Overtime!',desc:'All chaos active + 5-arrow Final Parcel showdown!'}
    },
    types:{left:'Regular',right:'Chilled',down:'Fragile',up:'Special'},
    events:{
      nap:['Catnap','Belt at half speed'],
      check:['Boss Check','5 in a row'],
      rush:['Kibble Rush','Kibble goes left'],
      fish:['Snack Break','Sort 3 for a heart'],
      gold:['Gold Rush','+30 per Perfect'],
      boost:['Power Paws','Double charge']
    },
    memos:{
      boxed:{subject:'I shipped myself.',text:'I climbed in to check the padding. Someone taped the box shut. Ginger, I can hear the conveyor.',
        a0:'Rescue the boss',h0:'↑ Special · +120 pts',l0:'You saw nothing.',
        a1:'Send him to Hawaii',h1:'← Regular · 1 shield',l1:'Aloha, boss!'},
      lunch:{subject:'My lunch is in transit.',text:'My tuna sandwich is on its way to a very confused accountant. Can you intercept it?',
        a0:'Put it on ice',h0:'→ Chilled · +1 heart or 80 pts',l0:'Lunch saved!',
        a1:'Deliver as ordered',h1:'← Regular · +110 pts',l1:'Enjoy, Dave!'},
      dot:{subject:'The red dot is back.',text:'It was on my desk. Now it’s on the wall. You’re in charge until I catch it.',
        a0:'Cover the shift',h0:'Next 3 boxes · +40 per hit',l0:'I run this place!',
        a1:'Take a breather',h1:'Half speed for 5 seconds',l1:'Nice and easy.'},
      overtime:{subject:'One tiny favor…',text:'I promised the board two perfect deliveries. Apparently they meant today. Help me out?',
        a0:'Double or nothing',h0:'2 Perfects in 3 boxes · +180 pts',l0:'Deal!',
        a1:'Ask for a raise',h1:'Get 60 points now',l1:'Paid in tuna!'},
      vip:{subject:'VIP express rush!',text:'A billionaire cat wants 3 boxes delivered right now. Big tip if you handle the speed.',
        a0:'Accept VIP rush',h0:'Next 3 boxes · +60 each + Shield',l0:'VIP coming through!',
        a1:'Standard queue',h1:'Calm belt 4s · +40 pts',l1:'Safety first.'},
      audit:{subject:'Surprise safety audit!',text:'The warehouse inspector is peering through the window. Impress them or bribe them?',
        a0:'Show off skills',h0:'3 hits in a row · +170 pts',l0:'Watch this!',
        a1:'Offer tuna bribes',h1:'+1 shield right away',l1:'Smooth talking!'}
    },
    perks:{
      grip:['Grip Pads','Wider Perfect timing window (+30%).'],
      espresso:['Catnip Espresso','Paw Storm charges +35% faster.'],
      excuse:['Excuse Slip','Start every shift with 1 free Shield.'],
      overtimePay:['Overtime Pay','Perfect hits earn +25% pts & +20% Fish Coins.'],
      magnet:['Tuna Magnet','Higher chance of Heart & Cat parcels.'],
      steelStamp:['Steel Stamp','Crack Heavy ×2 crates in a single hit!']
    },
    outfits:{
      classic:['Courier Cap','Standard-issue Kitty Express teal cap.'],
      crown:['Top Cat Crown','Shiny gold crown for overtime slayers.'],
      chef:['Tuna Chef','Puffy toque for peak lunch interception.'],
      shades:['Sunset Shades','Cool glasses & beanie. Peak Fever style.']
    },
    cats:{
      mochi:['Mochi','Calico · Climbed in looking for warm bubble wrap.'],
      loaf:['Sir Loaf','Tuxedo · Refuses to leave until politely applauded.'],
      noodle:['Noodle','Siamese · Packed himself to avoid a vet visit.'],
      shadow:['Shadow','Void · Only visible when the box blinks back.'],
      wrinkles:['Wrinkles','Sphynx · Mistook the parcel heat lamp for a spa.'],
      crumbs:['Crumbs','Ginger Jr. · Ginger’s cousin trying to sneak snacks.'],
      cloud:['Cloud','Ragdoll · 90% fluff, 10% postage weight.'],
      cardboard:['Cardboard','Tabby · Claims legal ownership of all empty boxes.']
    },
    badges:{
      clockedOut:['Clocked Out!','Finish any Story workweek day on time.'],
      weekendHero:['Weekend Hero','Beat Friday & defeat Mr. Whiskers!'],
      purrfect30:['Purrfect 30','Score 30/30 Perfect hits in Sprint mode.'],
      catWhisperer:['Cat Whisperer','Rescue 10 cats across all shifts.'],
      smoothOp:['Smooth Operator','Reach a 30+ combo streak.'],
      headPat:['Head Pat Fan','Pet Ginger 5 times in a single shift.'],
      hrViolation:['HR Violation','Poke Mr. Whiskers 5 times in one shift.'],
      deckBuilder:['Deck Builder','Draft 3 shift cards in Endless mode.']
    },
    cards:{
      oiled:['Oiled Rollers','Belt -15% speed, score ×0.9.'],
      raise:['Union Raise','Perfect multiplier +0.5× permanently!'],
      armor:['Cardboard Armor','Gain +2 Shields immediately.'],
      catnip:['Catnip Surge','+40% Paw Storm charge & +2s slow time.'],
      tuna:['Emergency Tuna','+1 Max Heart (up to 4) & heal +1 Heart!'],
      doubleShift:['Double Shift','+35 flat pts per hit, belt +12% faster.'],
      precision:['Precision Stamp','Perfect window +25%, Good hits give 60% pts.'],
      heavyDuty:['Heavy Duty','Heavy ×2 boxes shatter in 1 hit (+50 pts).'],
      kibbleMag:['Kibble Magnet','+120 bonus on Cat Rescues & Event clears.'],
      distract:['Laser Bribe','Instant +1 Shield & +150 pts.'],
      cushion:['Combo Cushion','Next mistake only halves combo instead of 0.'],
      turbo:['Turbo Overtime','Score ×1.35 for the run, belt +15% faster.']
    },
    ui:{
      tabs:['Perks','Outfits','Cat-alog','Badges'],
      equip:'Equip',equipped:'Equipped',buy:'Buy',owned:'Owned',locked:'Locked',
      slots:'Equipped',
      draftTitle:'Truck Unloaded!',
      draftSub:'Pick 1 workplace perk for Wave',
      ready:'READY',go:'CLOCK IN!',resuming:'RESUME',
      waitGold:'Wait for gold zone',
      earlyTip:'Early! Wait for gold line',
      wrongEarly:'Too early! Wait for gold',
      heavyTip:'Heavy ×2! Hit twice or 1 Perfect!',
      expressTip:'Express! Fast box overtaking!',
      flipTip:'Mislabelled box! Watch the flip!',
      bossIncoming:'Final parcel incoming!',
      oneLast:'One Last Parcel',
      followArrows:'Press the arrows in order!',
      weekendQ:'Weekend overtime?',
      parcelOpened:'Parcel opened! +300',
      pbAhead:'PB +',pbBehind:'PB ',
      wave:'Wave',
      dailyDone:'Daily Shift Complete!',
      streak:'Daily streak',
      fever:'FEVER!',
      fishEarned:'Fish Coins Earned',
      gradeLabel:'Performance',
      stats:{time:'Time on shift',sorted:'Parcels sorted',perfect:'Perfect hits',early:'Early saves',
        combo:'Best combo',cats:'Cats rescued',jobs:'Boss jobs done',errors:'Mistakes',wave:'Truck wave',best:'Best score'},
      endings:{
        endless:['Off the Clock!','You lasted {t}s through Wave {w}. The boss can take it from here.'],
        daily:['Daily Shift Done!','{p} perfect hits out of {s} boxes. Ready to brag!'],
        sprintPerfect:['Purrfect Run!','{p} perfect hits out of 30 boxes. Flawless!'],
        sprintDone:['Sprint Complete!','{p} perfect hits out of 30 boxes.'],
        quit:['I Quit!','Ginger turned in the cap. Time to sell fish.'],
        overtime:['Overtime!','The boss has “just one more thing” for you.'],
        weekend:['Weekend Unlocked!','Friday defeated! Ginger clocks out into glorious sunshine!'],
        earlyOut:['Out Early!','Full hearts, a tin of tuna, and a head start home.'],
        topCat:['Top Cat!','Your picture is up on the break room wall.'],
        onTime:['Right on Time!','Another shift done. Time for a nap.']
      },
      helpHtml:`<p>Wait until the front parcel enters the <strong>gold zone</strong>, then tap its bin or press Arrows / WASD. <strong>Hit the center line for double points!</strong></p>
        <p>Pressing the right key slightly early counts as an <strong>EARLY save</strong> (keeps your heart!). Only wrong bins or missed boxes cost a heart.</p>
        <p><strong>Special Boxes:</strong> <em>Bulk ×3</em> clears all 3 on Perfect · <em>Heavy ×2</em> needs 2 hits (or 1 Perfect) · <em>⚡ Express</em> overtakes on the belt · <em>? Flip</em> reveals its real bin mid-belt · <em>↑ Cats</em> give rescue bonuses & fill your Cat-alog!</p>
        <p>Tap <strong>Paw Storm (Space)</strong> at 100% to clear the belt. Pet Ginger for morale (+5% charge) or poke Mr. Whiskers during checks!</p>`,
      mailFrom:'FROM MR. WHISKERS',
      mailPaused:'Shift paused while you reply (safe resume buffer)',
      bossMail:'Boss Mail',
      pawStorm:'Paw Storm',
      skip:'Skip (Esc)'
    }
  },
  zh:{
    title:'猫咪速递：绝不加班！',
    brand:'猫咪速递',
    best:'最高分',
    clockIn:'打卡上班',
    howToPlay:'玩法说明',
    locker:'工位柜',
    settings:'设置',
    chooseShift:'选择班次',
    mainMenu:'返回主页',
    playAgain:'再来一班',
    nextDay:'下一工作日 ▶',
    clockOut:'打卡下班',
    resume:'继续上班',
    restart:'重新开班',
    share:'复制工资条战报',
    copied:'已复制！',
    onBreak:'摸鱼休息',
    soundOn:'开启声音',
    soundOff:'关闭声音',
    bgmVol:'背景音乐音量',
    sfxVol:'音效音量',
    language:'界面语言',
    perksEquipped:'工位装备',
    noPerks:'公平竞赛（禁用装备）',
    modes:{
      story:{title:'打工周',tag:'周一至周五',desc:'连战五个工作日，逐步解锁花式快递与职场危机，打败老板准点过周末！'},
      sprint:{title:'极速冲刺',tag:'30秒·公平',desc:'固定30个包裹顺序，实时对比个人最佳节奏（PB）。'},
      daily:{title:'每日班次',tag:'每日同图',desc:'每天全服统一40箱随机种子，通关生成可分享的 Emoji 工资条！'},
      endless:{title:'无尽加班',tag:'肉鸽卡牌',desc:'顶住越来越快的货车波次，每30秒三选一摸鱼强化卡牌！'}
    },
    days:{
      mon:{short:'周一',name:'周一 · 新人入职',desc:'轻松热身，熟悉金色判定区、中线完美与猫爪风暴。'},
      tue:{short:'周二',name:'周二 · 大促爆仓',desc:'加入三连捆绑箱、回血贴纸与老板邮件。'},
      wed:{short:'周三',name:'周三 · 猫患爆发',desc:'解锁钻箱小猫救援、加固双拍重箱与老板查岗！'},
      thu:{short:'周四',name:'周四 · 邮件轰炸',desc:'超车加急件与半路翻牌贴错箱登场，考验眼力！'},
      fri:{short:'周五',name:'周五 · 绝不加班！',desc:'全要素高能混合 + 5步终极急件对决，赢下双休日！'}
    },
    types:{left:'普通件',right:'冷链件',down:'易碎件',up:'特殊件'},
    events:{
      nap:['老板打盹','传送带半速摸鱼'],
      check:['老板查岗','连续分拣 5 箱'],
      rush:['猫粮狂潮','猫粮全往左送'],
      fish:['加餐时刻','分拣 3 箱回心'],
      gold:['黄金冲刺','每次完美 +30 分'],
      boost:['能量猫爪','充能速度翻倍']
    },
    memos:{
      boxed:{subject:'我不小心把自己打包了。',text:'我钻进箱子检查缓冲泡沫，结果有人顺手封箱了。姜姜，我听见传送带在响！',
        a0:'赶紧救出老板',h0:'↑ 特殊件 · +120 分',l0:'今天啥也没发生。',
        a1:'发往夏威夷',h1:'← 普通件 · 获得 1 护盾',l1:'老板度假愉快！'},
      lunch:{subject:'我的午饭发错货了！',text:'我的金枪鱼三明治正发往财务部，帮我截下来！',
        a0:'立刻冰镇保鲜',h0:'→ 冷链件 · 回 1 心或 +80 分',l0:'午饭保住了！',
        a1:'照单送给会计',h1:'← 普通件 · +110 分',l1:'财务部加餐！'},
      dot:{subject:'小红点又出现了！',text:'刚才还在我桌上，现在跑到墙上了！我抓到它之前你先代班！',
        a0:'趁机当代理店长',h0:'接下来 3 箱 · 每箱 +40 分',l0:'这里我说了算！',
        a1:'趁乱摸鱼歇会',h1:'传送带减速 5 秒',l1:'慢悠悠真舒服。'},
      overtime:{subject:'帮个小忙呗……',text:'我跟董事会吹牛说今天能出两单完美投递，拜托啦！',
        a0:'赌一把双完美',h0:'3 箱内 2 次完美 · +180 分',l0:'成交！',
        a1:'先谈涨薪',h1:'立刻到手 +60 分',l1:'鱼干结账！'},
      vip:{subject:'VIP 加急大单！',text:'土豪波斯猫加价催送 3 个箱子，顶住压力就有丰厚小费！',
        a0:'接下 VIP 急单',h0:'下 3 箱每箱 +60 分 + 护盾',l0:'VIP 优先通道！',
        a1:'按规矩慢慢来',h1:'减速 4 秒 · 稳拿 +40 分',l1:'安全第一。'},
      audit:{subject:'突击安全抽检！',text:'仓储督察正趴在窗外偷看！露一手还是用罐头打点一下？',
        a0:'炫技零失误',h0:'连对 3 箱 · +170 分',l0:'看我表演！',
        a1:'递上金枪鱼罐头',h1:'立刻获得 1 层护盾',l1:'懂事儿！'}
    },
    perks:{
      grip:['防滑肉垫','扩大完美（Perfect）判定窗口 +30%。'],
      espresso:['猫薄荷美式','猫爪风暴充能速度提升 +35%。'],
      excuse:['免责摸鱼条','每局开局自带 1 层护盾，抵挡首次失误。'],
      overtimePay:['双倍加班费','完美命中得分 +25%，结算鱼干 +20%。'],
      magnet:['金枪鱼磁铁','提高爱心贴纸与钻箱小猫的出现率。'],
      steelStamp:['精钢印章','普通命中也能一击敲开加固重箱 ×2！']
    },
    outfits:{
      classic:['快递绿帽','猫咪速递经典标配青色快递帽。'],
      crown:['销冠王冠','准点下班之王专属闪耀小金冠。'],
      chef:['鱼干大厨','蓬松厨师帽，拦截老板午饭专业户。'],
      shades:['落日墨镜','酷炫墨镜+针织帽，高连击气场拉满。']
    },
    cats:{
      mochi:['麻薯','三花 · 钻进箱子只为蹭一口温热的泡泡纸。'],
      loaf:['吐司爵士','奶牛猫 · 不鼓掌绝对不肯从纸箱里出来。'],
      noodle:['面条','暹罗 · 为躲避洗澡把自己偷偷寄走了。'],
      shadow:['煤球','黑猫 · 只有纸箱眨眼睛时才能发现它。'],
      wrinkles:['褶子','无毛猫 · 把分拣台暖灯当成了高级汗蒸。'],
      crumbs:['碎碎','小橘 · 姜姜的表弟，专门潜入偷吃猫粮。'],
      cloud:['云朵','布偶 · 邮费称重 90% 是毛，10% 是猫。'],
      cardboard:['箱王','狸花 · 坚称仓库所有空箱都归它所有。']
    },
    badges:{
      clockedOut:['准点打卡','按时完成任意一个打工周工作日。'],
      weekendHero:['双休英雄','打通周五终极班次，击败臭脸老板！'],
      purrfect30:['完美冲刺','极速冲刺模式达成 30/30 全完美。'],
      catWhisperer:['猫咪救星','累计救出 10 只钻箱小猫。'],
      smoothOp:['黄金手感','单局达成 30 连击以上。'],
      headPat:['撸猫狂魔','单局摸姜姜 5 次以上。'],
      hrViolation:['职场刺头','单局戳老板 Mr. Whiskers 5 次以上。'],
      deckBuilder:['卡牌构筑师','在无尽加班模式中抽取 3 张摸鱼卡。']
    },
    cards:{
      oiled:['滚轴打蜡','传送带减速 15%，但得分 ×0.9。'],
      raise:['工会加薪','完美命中倍率永久 +0.5×！'],
      armor:['纸板护甲','立刻获得 +2 层防失误护盾。'],
      catnip:['猫薄荷爆发','充能 +40%，猫爪风暴减速延长 2 秒。'],
      tuna:['救急金枪鱼','生命上限 +1（最高 4）并回复 1 颗心！'],
      doubleShift:['双倍班次','每箱额外 +35 固定分，但传送带 +12% 速度。'],
      precision:['精准印章','完美判定区 +25%，普通命中降为 60% 分。'],
      heavyDuty:['重装破箱','加固重箱 ×2 一击必碎，额外 +50 分。'],
      kibbleMag:['猫粮磁铁','每次救猫与完成事件额外 +120 分。'],
      distract:['红点贿赂','立刻获得 +1 护盾与 +150 分。'],
      cushion:['连击气垫','下次失误仅连击减半，不再清零。'],
      turbo:['极限加班','本局得分 ×1.35，传送带速度 +15%。']
    },
    ui:{
      tabs:['工位装备','姜姜换装','猫咪图鉴','员工成就'],
      equip:'装备',equipped:'已装备',buy:'购买',owned:'已拥有',locked:'未解锁',
      slots:'已装备',
      draftTitle:'货车卸完！摸鱼三选一',
      draftSub:'挑选 1 张职场强化卡进入第',
      ready:'准备',go:'打卡开工！',resuming:'继续！',
      waitGold:'等待进入金色区',
      earlyTip:'略早！踩中线双倍分',
      wrongEarly:'太早啦！等进金色区',
      heavyTip:'加固重箱 ×2！连按两次或一击完美！',
      expressTip:'加急件超车！优先处理！',
      flipTip:'贴错标签！注意半路翻面！',
      bossIncoming:'最后一件加急件来了！',
      oneLast:'最后一件急件！',
      followArrows:'按顺序敲击方向键！',
      weekendQ:'周末还要加班吗？',
      parcelOpened:'强行封箱拒签！+300',
      pbAhead:'领先最佳 +',pbBehind:'落后最佳 ',
      wave:'第',
      dailyDone:'今日班次完成！',
      streak:'连续打卡',
      fever:'狂热时刻！',
      fishEarned:'本班鱼干薪水',
      gradeLabel:'绩效评级',
      stats:{time:'在岗时长',sorted:'分拣包裹',perfect:'完美命中',early:'抢拍救回',
        combo:'最高连击',cats:'救出猫咪',jobs:'老板差事',errors:'失误次数',wave:'撑过波次',best:'历史最高'},
      endings:{
        endless:['终于下班！','你扛住了 {t} 秒（第 {w} 波货车），剩下的留给老板自己干！'],
        daily:['今日班次收工！','共 {s} 箱达成 {p} 次完美，快去晒工资条吧！'],
        sprintPerfect:['神级全完美！','30 箱全部踩线完美！仓库传奇！'],
        sprintDone:['极速冲刺完成！','30 箱中达成 {p} 次完美命中。'],
        quit:['老子不干了！','姜姜摘下快递帽，决定去摆摊卖鱼干。'],
        overtime:['被迫加班！','老板笑眯眯地递来“最后亿点小活”。'],
        weekend:['周末自由啦！','成功熬完周五打败老板，姜姜冲进阳光里！'],
        earlyOut:['提前下班！','满血通关，顺走一罐金枪鱼提前跑路！'],
        topCat:['本月销冠！','姜姜的照片挂上了茶水间荣誉墙！'],
        onTime:['准点下班！','完美收工，回家睡大觉！']
      },
      helpHtml:`<p>等最前方的包裹滑入<strong>金色判定区</strong>，点击对应货框或按方向键 / WASD。<strong>踩中虚线完美命中可拿双倍分！</strong></p>
        <p>方向按对但略微提前会判定为<strong>抢拍救回（EARLY）</strong>，不扣血！只有送错方向或漏出传送带才会扣心。</p>
        <p><strong>特殊包裹：</strong><em>三连 ×3</em> 完美一击全清 · <em>加固 ×2</em> 需敲两下（完美一击碎）· <em>⚡ 加急</em> 速度更快会超车 · <em>? 翻面</em> 半路露出真标签 · <em>↑ 钻箱猫</em> 向上救援解锁图鉴！</p>
        <p>蓄满 100% 按 <strong>空格 / 猫爪风暴</strong> 清屏减速。上班时还能摸姜姜涨 5% 士气，或在查岗时戳老板干扰他！</p>`,
      mailFrom:'来自 老板 MR. WHISKERS',
      mailPaused:'阅读邮件时传送带已暂停（关闭后有安全缓冲）',
      bossMail:'老板来信',
      pawStorm:'猫爪风暴',
      skip:'跳过 (Esc)'
    }
  }
};

function createStore(){
  const raw=(k)=>{try{return localStorage.getItem(k)}catch{return null}};
  const put=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
  const def={
    lang:'en',
    mute:false,
    bgmVol:0.48,
    sfxVol:0.8,
    coins:0,
    unlockedDay:1,
    selectedDay:1,
    dayGrades:{},
    best:{
      story:Math.max(0,Number(raw('miaosuda_best'))||0),
      sprint:Math.max(0,Number(raw('miaosuda_best_sprint'))||0),
      endless:Math.max(0,Number(raw('miaosuda_best_endless'))||0),
      daily:0
    },
    dailyBest:{},
    dailyStreak:0,
    lastDaily:'',
    perksOwned:[],
    equippedPerks:[],
    outfitsOwned:['classic'],
    outfit:'classic',
    catsFound:[],
    totalCats:0,
    badges:[]
  };
  let data=def;
  try{
    const saved=JSON.parse(raw('miaosuda_v2')||'null');
    if(saved && typeof saved==='object'){
      data={...def,...saved,best:{...def.best,...(saved.best||{})},dayGrades:{...(saved.dayGrades||{})},dailyBest:{...(saved.dailyBest||{})}};
    }
  }catch{}
  // Always open the game with sound enabled by default (user can still toggle Mute during a session).
  data.mute=false;
  if(!(data.bgmVol>0.05))data.bgmVol=0.48;
  if(!(data.sfxVol>0.05))data.sfxVol=0.8;
  function save(){put('miaosuda_v2',JSON.stringify(data))}
  function unlockBadge(id){
    if(data.badges.includes(id))return null;
    const b=BADGES.find(x=>x.id===id);
    if(!b)return null;
    data.badges.push(id);
    data.coins+=b.reward;
    save();
    return b;
  }
  function recordCat(catId){
    data.totalCats=(data.totalCats||0)+1;
    let isNew=false;
    if(catId && !data.catsFound.includes(catId)){
      data.catsFound.push(catId);
      isNew=true;
    }
    save();
    return isNew;
  }
  return {data,save,unlockBadge,recordCat};
}

function calcGrade(g){
  if(!g.lives && g.mode!=='endless')return 'C';
  if(g.mode==='story' && !g.boss?.won)return g.errors<=2?'B':'C';
  const total=Math.max(1,g.sorted);
  const perfRatio=g.perfect/total;
  if(g.mode==='endless'){
    if(g.time>=120 && g.score>=3500)return 'S';
    if(g.time>=75 || g.score>=2000)return 'A';
    if(g.time>=40 || g.score>=900)return 'B';
    return 'C';
  }
  if(g.mode==='sprint'){
    if(g.perfect>=25 && g.errors===0)return 'S';
    if(g.perfect>=18 && g.errors<=1)return 'A';
    if(g.sorted>=24)return 'B';
    return 'C';
  }
  if(g.errors===0 && perfRatio>=0.52)return 'S';
  if(g.errors<=1 && perfRatio>=0.32)return 'A';
  if(g.errors<=2)return 'B';
  return 'C';
}

function calcPayroll(g,grade,perks=[]){
  const gradeMult={S:1.4,A:1.2,B:1.0,C:0.75}[grade]||1;
  const base=g.mode==='story'?(DAYS[(g.day||1)-1]?.rewardBase||60):g.mode==='daily'?85:g.mode==='endless'?Math.min(180,Math.floor(g.time*1.1)):50;
  let coins=Math.round((base+g.perfect*2+g.cats*8+g.jobs*12)*gradeMult);
  if(perks.includes('overtimePay'))coins=Math.round(coins*1.2);
  if(!g.lives && g.mode!=='endless')coins=Math.max(15,Math.round(coins*0.45));
  return coins;
}

function formatShareSlip(g,grade,lang='en'){
  const L=I18N[lang]||I18N.en;
  const modeLabel=g.mode==='daily'?`${L.modes.daily.title} ${g.seedDate||todayKey()}`:
    g.mode==='story'?`${L.modes.story.title} (${L.days[DAYS[(g.day||1)-1].key].short})`:
    L.modes[g.mode].title;
  const bar=(g.history||[]).slice(-18).map(h=>h==='P'?'⭐':h==='C'?'🐱':h==='H'?'🔨':h==='E'?'⚡':h==='X'?'❌':'📦').join('');
  const tail=lang==='zh'?`评级 [${grade}] · ${g.score}分 · ${g.perfect}完美 · 最高${g.record}连击`:`Grade [${grade}] · ${g.score} pts · ${g.perfect} Perfect · ${g.record} Max Combo`;
  return `🐱 ${L.title}\n📅 ${modeLabel}\n🏆 ${tail}\n${bar||'📦📦📦'}`;
}

const _metaExports={DAYS,PERKS,OUTFITS,CATS,BADGES,CARDS,I18N,hashStr,mulberry32,todayKey,createStore,calcGrade,calcPayroll,formatShareSlip};
if(typeof globalThis!=='undefined') Object.assign(globalThis,_metaExports);
if(typeof module!=='undefined') module.exports=_metaExports;
