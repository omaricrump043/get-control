const root = document.querySelector('#screen');
const key = 'get-control-web-v1';
const actions = {
    'At night':'Before you get ready for bed, put your vape outside the bedroom and set water on your nightstand.',
    'After meals':'Leave the vape behind and take a short walk as soon as you finish eating.',
    'Driving':'Put water or sugar-free gum within reach before leaving. Check in when parked.',
    'Stress':'Step away, take a few slow breaths, and walk for two minutes.',
    'Around friends':'Tell people you’re quitting and ask them to skip offering you a hit.',
    'Boredom':'Grab water or sugar-free gum and pick one short task to finish.'
};
const missions = {
    'At night': ['Leave your vape outside the bedroom before you start getting ready for bed.', 'If you get an urge in bed, sip water or get up and stretch for a minute.', 'Set a glass of water on your nightstand before brushing your teeth.'],
    'After meals': ['Clear your plate before reaching for your vape.', 'Take a two-minute walk after eating or rinse your mouth with water.', 'Before your next meal, leave the vape in another room and put a glass of water by your plate.'],
    Driving: ['Before you start the car, leave the vape behind.', 'Bring water or sugar-free gum for the trip.', 'When you park, step out and walk for a minute before deciding what to do next.'],
    Stress: ['Set the vape down and step away when you feel an urge.', 'Sip a glass of water or slowly relax your hands.', 'Pick somewhere to step away to next time, like outside your door.'],
    'Around friends': ['Ask a friend to skip offering you a hit.', 'Keep a glass of water in your hand when others start vaping.', 'Practice saying “I’m going to get some air” and step outside for two minutes.'],
    Boredom: ['Stand up and change rooms when you catch yourself reaching for the vape.', 'Refill your water, play one song, or clear a small surface.', 'Leave gum or a water bottle where you normally keep your vape.']
};
const goals=['Quit on a date','Change one routine'];
const glyphs=['☾','◒','↗','ϟ','◎','◇'];
const navIcons={today:'⌂',craving:'ϟ',progress:'▥',settings:'⚙'};
const art='<div class="orbital" aria-hidden="true"><img class="brand-hero" src="/icon.svg" alt=""></div>';
let step=0, draft;
let breathStarted=0;
const read = () => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
let data = read() || {device:crypto.randomUUID(), logs:{}, habits:{}};
let savedStorage = true;
function save() {
    try { localStorage.setItem(key, JSON.stringify(data)); }
    catch { savedStorage = false; }
}
save();
let view = data.plan ? 'today' : 'home';
let paid = false;
let account = {};
let authIntent = 'restore';
let showUnlock = false;
let pendingEmail = '';
let demoCode = '';
let authPending = false;
let timer = 0;
let notice = '';
let logDate;
let busy = false;
const dayKey = (day = new Date()) => [day.getFullYear(), String(day.getMonth()+1).padStart(2,'0'),String(day.getDate()).padStart(2,'0')].join('-');
const active = () => paid;
const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const money = value => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(value);
const button = (action,label,classes='') => `<button type="button" class="${classes}" data-action="${action}">${label}</button>`;
const card = (title,body) => `<section class="card"><h2>${title}</h2>${body}</section>`;
const title = (heading,body) => `<h1 tabindex="-1">${heading}</h1><p>${body}</p>`;
const meter=(value,max,label)=>'<div class="segments" role="progressbar" aria-label="'+label+'" aria-valuemin="0" aria-valuemax="'+max+'" aria-valuenow="'+value+'">'+Array.from({length:max},(_,i)=>'<span class="'+(i<value?'lit':'')+'"></span>').join('')+'</div>';
const questions = [
    {field:'reason', prompt:'Why do you want to quit?', detail:'Pick the reason you want to remember when an urge hits.', choices:['Feel more in control','Spend less','Feel better day to day','Stop hiding it']},
    {field:'frequency', prompt:'How often do you reach for it?', detail:'Think about a typical day.', choices:['A few times a day','Several times a day','Throughout the day','It varies']},
    {field:'trigger', prompt:'When is it hardest to say no?', detail:'We’ll build your first routine around this moment.', choices:Object.keys(actions), icons:glyphs},
    {field:'obstacle', prompt:'What usually throws you off?', detail:'We’ll give you a fallback for this.', choices:['The urge comes on fast','I reach for it without thinking','Other people are vaping','One slip turns into more']},
    {field:'replacement', prompt:'What could you reach for instead?', detail:'This becomes the first habit your plan suggests.', choices:['Sugar-free gum','Sunflower seeds','Two-minute movement break','A glass of water']},
    {field:'goal', prompt:'How do you want to start?', detail:'Pick a quit date or start by changing one routine.', choices:goals},
    {field:'baseline', prompt:'About how many puffs a day?', detail:'If you know your usual count, we’ll use it to show optional weekly goals.'},
    {field:'spend', prompt:'What do you spend on vaping?', detail:'We’ll use this to estimate what you could save in a year.'}
];
function portrait(index, onward=false) {
    return '<div class="portrait person-'+index+(onward?' onward':'')+'" aria-hidden="true"></div>';
}
function portraitCarousel(onward=false,first=0){
    const slides=Array.from({length:4},(_,i)=>portrait((first+i)%4,onward));
    return '<div class="portrait-carousel" aria-hidden="true">'+slides.join('')+'</div>';
}
function wizard(){
    const {field,prompt,detail,choices,icons}=questions[step];
    const baseline='<label>Usual daily puff count (optional)<input name="baseline" type="number" min="1" max="9999" inputmode="numeric" value="'+escape(draft.baseline??'')+'"></label>';
    const tiles=choices ? '<div class="choices">'+choices.map((value,i)=>
        '<button class="choice" type="button" data-action="choose" data-field="'+field+'" data-value="'+escape(value)+'" aria-pressed="'+(draft[field]===value)+'"><span class="symbol" aria-hidden="true">'+(icons?.[i]||['✦','◎','ϟ','↗'][i])+'</span>'+value+'</button>').join('')+'</div>' : '';
    const date=field==='goal'&&draft.goal===goals[0]?'<label>Target quit date<input type="date" name="date" value="'+escape(draft.date)+'" required></label>':'';
    const spend='<label>Monthly vaping cost in USD (optional)<input name="spend" type="number" min="0" max="50000" step=".01" inputmode="decimal" placeholder="0.00" value="'+escape(draft.spend??'')+'"></label>';
    return '<section class="wizard">'+portraitCarousel(false,step%4)+'<div class="row">'+button('step-back','← Back','quiet')+'<small>Step '+(step+1)+' of '+questions.length+'</small></div>'+meter(step+1,questions.length,'Plan setup')+'<h1 tabindex="-1">'+prompt+'</h1><p>'+detail+'</p><form id="plan">'+(choices?tiles+date:field==='baseline'?baseline:spend)+'<button class="primary full" '+(choices&&!draft[field]?'disabled':'')+'>'+(field==='spend'?'See my plan':'Continue')+'</button></form></section>';
}
function puffCard(date){
    const count=data.logs[date]??0;
    const scale=Math.max(10,Math.ceil(count/10)*10);
    return '<section class="card puff-card"><h2>Puff counter</h2>'+(data.deviceName?'<small>'+escape(data.deviceName)+'</small>':'')+'<div class="count">'+count+'</div><p>Puffs logged '+(date===dayKey()?'today':'on this date')+'</p>'+meter(Math.round(10*count/scale),10,'Puff display scale')+'<div class="row scale"><span>0</span><span>'+scale+' puffs · display scale</span></div><div class="puff-actions">'+button('puff','＋ Log a puff','primary')+(count?button('undo','Undo','quiet'):'')+'</div></section>';
}
function awards(){
    const counts=Object.values(data.habits).map(list=>list.length);
    const fullDays=counts.filter(n=>n===3).length;
    const badges=[['First move','Complete one activity',counts.some(Boolean)],['Full day','Complete all three in one day',fullDays>=1],['Three days','Complete three full days',fullDays>=3]];
    return card('Awards','<div class="awards">'+badges.map(([name,detail,earned])=>'<div class="award '+(earned?'earned':'')+'"><span class="symbol" aria-hidden="true">✦</span><strong>'+name+'</strong><small>'+(earned?'Earned':detail)+'</small></div>').join('')+'</div>');
}
const monthlyCost = plan => plan.costPeriod==='month' ? plan.spend : Math.round(plan.spend*52/12*100)/100;
const annualSavings = plan => plan.spend==null?'':card('Potential yearly savings',
    '<div class="savings-amount">'+money(plan.costPeriod==='month'?plan.spend*12:plan.spend*52)+'</div><p>Over a year if you stop buying vapes, based on '+money(monthlyCost(plan))+' per month.</p>');
const fallback = {
    'The urge comes on fast':'Open Craving and start the two-minute timer before deciding what to do next.',
    'I reach for it without thinking':'Move the vape away from its usual spot and leave your replacement there instead.',
    'Other people are vaping':'Try saying “No thanks, I’m taking a break,” and step away if you need a minute.',
    'One slip turns into more':'Log what happened and go back to your plan at the next urge. One entry is enough.'
};
function planSnapshot(plan){
    return [plan.reason&&['Your reason',plan.reason],plan.frequency&&['Your starting point',plan.frequency],plan.replacement&&['Your first replacement',plan.replacement]].filter(Boolean)
        .map(([label,answer])=>'<div class="row plan-answer"><small>'+label+'</small><strong>'+escape(answer)+'</strong></div>').join('');
}
const replacements = [
    ['gum','Sugar-free gum','Keep a piece handy and chew it when your usual trigger hits.'],
    ['seeds','Sunflower seeds','Set out a small portion of shelled seeds or another crunchy snack.'],
    ['move','Two-minute movement break','Walk or march gently for one minute, then keep walking or do slow sit-to-stands for one minute.'],
    ['water','A glass of water','Set a glass or bottle within reach and take a few slow sips when the urge hits.']
];
function quitPhase(plan, day=dayKey()) {
    if(plan.goal===goals[1]) return {label:'Practice one routine',index:-1};
    if(day<plan.date) return {label:'Prepare',index:0};
    if(day===plan.date) return {label:'Quit day',index:1};
    return {label:'Stay vape-free',index:2};
}
function roadmap(plan) {
    const phase=quitPhase(plan);
    const formatDate=new Date(plan.date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'});
    const entries=phase.index<0 ? [
        ['This week','Pick one usual vaping moment and practice a replacement there each day.'],
        ['At the end of the week','Review your puff log and the habits you used. When you’re ready, edit your plan to pick a quit date.']
    ] : [
        ['Before '+formatDate,'Practise a replacement at your biggest trigger. Move your vape away from the place you usually use it.'],
        [formatDate+' · Quit day','Remove your vape and supplies. Start your day with your replacement nearby.'],
        ['After '+formatDate,'Keep the replacement that works for you. If you vape, log what happened and resume with the next decision.']
    ];
    return card('Your quit roadmap','<ol class="roadmap">'+entries.map(([label,detail],i)=>'<li'+(i===Math.max(0,phase.index)?' aria-current="step"':'')+'><strong>'+label+'</strong><p>'+detail+'</p></li>').join('')+'</ol>');
}
function habitTracker(day,preferred) {
    const entries=data.replacements?.[day]||[];
    const habits=[...replacements].sort((a,b)=>Number(b[1]===preferred)-Number(a[1]===preferred));
    const trackedDays=Array.from({length:7},(_,i)=>{
        const date=new Date();
        date.setDate(date.getDate()-6+i);
        const count=data.replacements?.[dayKey(date)]?.length||0;
        const label=date.toLocaleDateString('en-US',{weekday:'short'});
        return '<li class="'+(count?'logged':'')+'" aria-label="'+label+', '+count+' habits logged"><span>'+label+'</span><strong>'+count+'</strong></li>';
    });
    return card('Habit tracker','<p>Log what you actually tried. Pick the replacement that fits the moment.</p><ul class="habit-week">'+trackedDays.join('')+'</ul>'+habits.map(([id,label,detail])=>{
        const done=entries.includes(id);
        return '<article class="mission"><div><h3>'+label+'</h3><p>'+detail+'</p></div><button data-action="replacement" data-id="'+id+'" aria-pressed="'+done+'" aria-label="'+(done?'Undo ':'Log ')+label+'">'+(done?'✓ Logged':'Log habit')+'</button></article>';
    }).join(''));
}
function dailyPlan(plan,tasks) {
    const phase=quitPhase(plan);
    const instructions=missions[plan.trigger];
    const prepare=phase.index>=1?'Keep your replacement handy and remove your vape and supplies from the places you reach for them.':instructions[2];
    const moment=phase.index>=1?'When the urge hits, try your replacement first. Open Craving for a timed pause.':instructions[0]+' '+instructions[1];
    const replacement=plan.replacement?' Your first swap: '+escape(plan.replacement)+'.':'';
    const review=phase.index>=1?'Check your puff log. If you vaped, identify the trigger and get your replacement ready for the next one.':'Check your puff log and choose the replacement you’ll keep nearby tomorrow.';
    const steps=[['Before your trigger',prepare],['When the urge hits',moment+replacement],['Check in tonight',review]];
    const next=steps.findIndex((_,i)=>!tasks.includes(i));
    return card(phase.label,'<div class="row"><small>'+tasks.length+' of 3 steps done</small><small>'+escape(plan.trigger)+'</small></div>'+meter(tasks.length,3,'Daily plan')+steps.map(([name,instruction],i)=>'<article class="mission '+(i===next?'next-step':'')+'"><div><h3>'+name+'</h3><p>'+instruction+'</p></div><button data-action="task" data-task="'+i+'" aria-label="'+(tasks.includes(i)?'Undo ':'Complete ')+name+'" aria-pressed="'+tasks.includes(i)+'">'+(tasks.includes(i)?'✓ Done':'Mark done')+'</button></article>').join('')+(Object.hasOwn(fallback,plan.obstacle)?'<p class="fallback">'+fallback[plan.obstacle]+'</p>':'')+button('craving','I have a craving','quiet full'));
}
function accountScreen(){
    const heading=authIntent==='buy'?'Verify your email to continue to checkout':'Sign in to Get Control';
    const intro=title(heading,'We’ll send a one-time sign-in code.');
    if(!pendingEmail) return intro+'<form id="request-code"><label>Email address<input name="email" type="email" autocomplete="email" required maxlength="254"></label><label class="inline"><input name="optIn" type="checkbox">Email me quit tips and offers (optional)</label><button class="primary full">Send my code</button></form>'+button(data.plan?'offer':'home','Back','quiet full');
    return intro+'<p>Code sent to <strong>'+escape(pendingEmail)+'</strong>.</p>'+
        (demoCode?'<p>Local demo code: <strong>'+escape(demoCode)+'</strong></p>':'')+
        '<form id="verify-code"><label>Six-digit code<input name="code" required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6"></label><button class="primary full">Verify and continue</button></form>'+button('change-email','Use a different email or request a new code','quiet full');
}
function calendarDistance(start,end){
    return Math.round((Date.parse(end)-Date.parse(start))/86400000);
}
function pace(plan){
    const start=plan.startedOn||dayKey();
    const today=dayKey();
    const dated=plan.goal===goals[0];
    const total=dated?Math.max(1,calendarDistance(start,plan.date)+1):7;
    const day=Math.max(1,calendarDistance(start,today)+1);
    if(!dated||!plan.baseline) return card('Plan timeline','<p>Day '+day+(dated&&day<=total?' of '+total:'')+(dated&&day>total?' · follow-through':'')+'</p>'+meter(Math.min(7,Math.ceil(day/total*7)),7,'Plan calendar progress')+button('plan','Edit my plan','quiet'));
    const weeks=Math.ceil((total-1)/7);
    const weekNow=Math.floor((day-1)/7);
    const goal=today>=plan.date?0:Math.ceil(plan.baseline*(1-weekNow/weeks));
    const points=Array.from({length:Math.min(weeks,8)},(_,i)=>{
        const week=Math.floor(i*weeks/Math.min(weeks,8));
        return ['Week '+(week+1),Math.ceil(plan.baseline*(1-week/weeks))];
    });
    points.push(['Quit day',0]);
    const line=points.map(([,target],index)=>{
        const x=8+index*284/Math.max(1,points.length-1);
        const y=87-target/plan.baseline*74;
        return index===0?'M '+x+' '+y:'H '+x+' V '+y;
    }).join(' ');
    const chart='<svg class="pace-line" viewBox="0 0 300 98" role="img" aria-label="Planned puff targets step down toward zero"><path d="M 8 87 H 292" class="pace-axis"/><path d="'+line+'" class="pace-path"/></svg>';
    return card('Your puff goals','<p>Day '+day+(day<=total?' of '+total:' · follow-through')+' · Optional daily goals based on the baseline and quit date you picked.</p><div class="row"><span>Today’s optional goal</span><strong>'+goal+' puffs</strong></div>'+chart+'<ol class="pace-chart">'+
        points.map(([label,target])=>'<li><span>'+label+'</span><meter min="0" max="'+plan.baseline+'" value="'+target+'"></meter><strong>'+target+'</strong></li>').join('')+
        '</ol><p>If this pace feels too fast, adjust your quit date.</p>'+button('plan','Edit my plan','quiet'));
}
function validCheckIn(date){
    return data.checkIns?.[date]==='free' && !(data.logs[date]>0);
}
function deviceCard(){
    return card('Your vape','<form id="device"><label>Device name<input name="deviceName" maxlength="40" value="'+escape(data.deviceName??'')+'" placeholder="e.g. Mint disposable"></label><button>'+ (data.deviceName?'Save device':'Add a vape') +'</button></form>');
}
function checkInCard(plan){
    const today=dayKey(), current=data.checkIns?.[today];
    const recent=Object.keys(data.checkIns||{}).filter(date=>date<=today);
    const freeDays=recent.filter(validCheckIn).length;
    let streak=0;
    const cursor=new Date();
    if(!current) cursor.setDate(cursor.getDate()-1);
    while(data.checkIns?.[dayKey(cursor)]){
        streak++;
        cursor.setDate(cursor.getDate()-1);
    }
    const rank=streak>=7?'Gold':streak>=3?'Silver':streak?'Bronze':'Unranked';
    const next=streak>=7?'Seven-day badge earned':streak>=3?'Gold at 7 days':streak?'Silver at 3 days':'Check in to earn Bronze';
    return card('Daily check-in','<div class="score-grid"><div><strong>'+streak+'</strong><small>Check-in streak</small></div><div><strong>'+freeDays+'</strong><small>Vape-free days logged</small></div><div><strong>'+rank+'</strong><small>'+next+'</small></div></div>'+ 
        '<p>How did today go? You can update your answer later.</p>'+
        '<div class="checkin-actions"><button data-action="check-in" data-outcome="free" aria-pressed="'+(current==='free')+'" '+(data.logs[today]>0?'disabled':'')+'>Vape-free today</button><button data-action="check-in" data-outcome="used" aria-pressed="'+(current==='used')+'">I vaped today</button></div>'+
        (current==='used'?'<p>Check-in saved. Pick up with your next step.</p>':'')+
        (data.logs[today]>0?'<small>Your puff log has entries for today.</small>':'')+
        (plan.spend==null?'':'<div class="savings-jar"><span class="jar-icon" aria-hidden="true">$</span><div><h3>Savings jar</h3><strong>'+money(monthlyCost(plan)*12/365*freeDays)+'</strong><small>Estimated from your usual spending and '+freeDays+' vape-free check-ins.</small></div></div>'));
}
function breatheScreen(){
    return title('This wave will pass','Take five slow, comfortable breaths.')+
        '<section class="card breathing"><div id="breath-orb" class="breath-orb" aria-hidden="true"></div><p id="breath-step">Ready when you are</p>'+
        '<p id="breath-cue" role="status">Let your shoulders drop.</p>'+button('breathe','Start five breaths','primary full')+button('craving','Back to craving tools','quiet full')+'</section>';
}
function updateBreathing(){
    if(!breathStarted||view!=='sos')return;
    const elapsed=(Date.now()-breathStarted)/1000;
    const cue=root.querySelector('#breath-cue'), step=root.querySelector('#breath-step'), orb=root.querySelector('#breath-orb');
    if(!cue||!step||!orb)return;
    if(elapsed>=60){
        breathStarted=0;step.textContent='5 of 5 breaths complete';cue.textContent='Check how the urge feels now.';orb.dataset.phase='rest';return;
    }
    const beat=elapsed%12;
    const phase=beat<4?'in':beat<6?'hold':'out';
    const text={in:'Breathe in',hold:'Pause gently',out:'Breathe out'}[phase];
    if(cue.textContent!==text) cue.textContent=text;
    step.textContent='Breath '+(Math.floor(elapsed/12)+1)+' of 5';
    orb.dataset.phase=phase;
}
function savePuffs(date,count){
    data.logs[date]=count;
    if(count>0 && data.checkIns?.[date]==='free') data.checkIns[date]='used';
    save();
}
function settingsScreen() {
    const profile = account.signedIn
        ? '<div class="row"><span>Sign-in email</span><strong class="settings-email">'+escape(account.email)+'</strong></div>'+
          '<form id="profile"><label>Profile name<input name="name" autocomplete="name" maxlength="60" value="'+escape(account.name ?? '')+'"></label><button>Save name</button></form>'
        : '<p>Sign in to see your profile and purchase status.</p>'+button('sign-in','Sign in','full');
    const billing = paid
        ? '<p><strong>Full Quit Plan · Unlocked</strong></p><p>$9.99 USD one-time purchase. No recurring billing. Check your email for your Stripe receipt.</p>'
        : '<p>Full Quit Plan · $9.99 USD once</p>'+button(data.plan?'offer':'plan',data.plan?'See purchase options':'Make my plan','full');
    return title('Settings','Manage your profile, purchase, and data.')+card('Account',profile)+card('Plan & billing',billing)+
        card('Privacy & data',button('privacy','Manage backups and email preferences','full'))+
        (account.signedIn?button('sign-out','Sign out','quiet full'):'')+
        (!paid||!data.plan?button(data.plan?'today':'home','Back','quiet full'):'');
}
function unlockBanner() {
    return '<section class="unlock-banner" role="status"><span aria-hidden="true">✓</span>'+
        '<div><strong>Your quit plan is unlocked</strong><p>You’ve taken a first step toward quitting. Start with today’s plan.</p></div>'+
        button('dismiss-unlock','Dismiss','quiet')+'</section>';
}
function render(focus = false) {
    const plan = data.plan;
    const selected = logDate || dayKey();
    const tasks = data.habits[dayKey()] || [];
    const paidViews = ['today','progress','craving','sos','offer'];
    let current = view;
    if (paidViews.includes(view)) {
        if (!plan) current = 'home';
        else if (!active()) current = 'offer';
        else if (view==='offer') current = 'today';
    }
    const tabs = plan && ['today','craving','progress','settings'].includes(current) ? `<nav class="tabs" aria-label="Sections">${[['today','Today'],['craving','Craving'],['progress','Progress'],['settings','Settings']].map(([slug,label])=>`<button data-action="${slug}" ${slug===current?'aria-current="page"':''}><span aria-hidden="true">${navIcons[slug]}</span>${label}</button>`).join('')}</nav>` : '';
    const screens = {
        home: () => '<section class="hero portrait-hero">'+portrait(0)+title('Quit vaping.<br><em>Take back control.</em>','When vaping starts running your day, start with one moment you can change.')+button('plan','Make my plan ↗','primary full')+button(account.signedIn?'settings':'sign-in',account.signedIn?'Settings':'Sign in','quiet full')+'</section>',
        plan: wizard,
        offer: () => title('Your plan is ready','Unlock your personalized quit plan, guided activities, and progress tracking.') +
            card('Unlock your plan',(data.returnedCheckout && account.signedIn
                ? button('check-payment','Check payment status','primary full')
                : button('buy','Pay $9.99 once','primary full'))+'<small>One payment. No subscription.</small>'+
                button(account.signedIn?'settings':'sign-in',account.signedIn?'Settings':'Already have an account? Sign in','quiet full'))+
            annualSavings(plan)+portraitCarousel(true)+'<small class="portrait-note">Illustrative scenes with fictional people.</small>'+
            (planSnapshot(plan)?card('Built from your answers',planSnapshot(plan)):'')+button('plan','Edit my answers','quiet full'),
        today: () => (showUnlock?unlockBanner():'')+'<div class="dashboard-hero">'+art+title('Today','Your next step is highlighted below.')+'</div>'+dailyPlan(plan,tasks)+habitTracker(dayKey(),plan.replacement)+puffCard(dayKey())+checkInCard(plan)+pace(plan)+roadmap(plan)+deviceCard()+
            button('plan','Edit my plan','quiet full'),
        settings: settingsScreen,
        account: accountScreen,
        sos: breatheScreen,
        craving: () => title('Ride out the urge','Put the vape down and give yourself a little time.')+
            (plan?.reason?card('Your reason','<p>'+escape(plan.reason)+'</p>'):'')+card('Try this now','<p>'+(plan ? actions[plan.trigger]:'Take a few slow breaths, sip water, or go for a short walk.')+'</p><output id="clock" class="count"></output>'+button('timer',timer?'Restart pause':'Start a two-minute pause','primary full'))+
            button('sos','SOS · Breathe with me','primary full')+
            (plan?button('today','Back to Today','full'):button('home','Back','full')),
        progress: () => title('Progress','Review and edit what you’ve logged.')+puffCard(selected)+
            (!active() ? card('Keep your history','<p>Unlock to log and edit puffs and revisit past days. Your existing data can still be backed up.</p>'+button('offer','See full plan')) : 
                card('Edit puff history',`<label>Log date<input id="log-date" type="date" value="${selected}" max="${dayKey()}"></label><form id="correct"><label>Correct this day’s total<input name="count" type="number" min="0" max="9999" required inputmode="numeric" value="${data.logs[selected]??0}"></label><button>Save total</button></form>`) +
                (plan.spend == null ? '' : card('Spending baseline',`<div class="count">${money(monthlyCost(plan))}</div><p>Your estimated monthly vaping cost.</p>`)))+
            checkInCard(plan)+pace(plan)+annualSavings(plan)+awards()+(active()?card('Recent practice',Array.from({length:7},(_,i)=> { const date=new Date();date.setDate(date.getDate()-i);const id=dayKey(date);return `<div class="row"><span>${date.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})}</span><span>${(data.habits[id]||[]).length} / 3 done</span></div>`; }).join('')):''),
        privacy: () => title('Privacy & data','Your email and access status are saved to your account. Your plan and logs are saved in this browser. Stripe handles card details. Back up your data before clearing browser storage or changing devices.')+
            button('export','Download private backup','full')+(account.optedIn?button('opt-out','Stop marketing emails','quiet full'):'')+`<label>Restore a Get Control backup<input id="backup" type="file" accept="application/json"></label>`+
            button('settings','Back to Settings','full')
    };
    root.innerHTML = '<p role="status" id="status">'+escape(notice || (!savedStorage?'Browser storage is unavailable. Allow storage before continuing.':''))+'</p>'+screens[current]()+tabs+(tabs?button('sos','SOS','sos-float'):'');
    document.body.classList.toggle('has-tabs',Boolean(tabs));
    if (focus) { root.querySelector('h1')?.focus({preventScroll:true}); window.scrollTo(0,0); }
    tick();
    updateBreathing();
}
async function api(path, extras = {}) {
    const response = await fetch(path,{...extras,headers:{'x-gc-device':data.device,...extras.headers}});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    return result;
}
function useAccount(result) {
    account=result; paid=result.paid;
}
const post = (path,body={}) => api(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
async function verify() {
    try {
        const result=await api('/api/account');
        if(result.signedIn){
            const receipt=data.receipt ? '?id='+encodeURIComponent(data.receipt) : '';
            const access=await api('/api/access'+receipt);
            useAccount(access);
            if (data.returnedCheckout) {
                delete data.returnedCheckout;
                delete data.checkoutRequest;
                save();
                if (access.checkoutConfirmed) {
                    showUnlock=true;
                    if (data.plan) view='today';
                } else if (!paid) {
                    notice='We couldn’t confirm a completed payment. Your plan is still saved.';
                }
            }
            if(active()&&view==='offer') view='today';
        } else useAccount(result);
    } catch (error) { notice=error.message; }
    render();
}
async function startCheckout(){
    if(!data.plan) return go('plan');
    if(!savedStorage) throw new Error('Enable browser storage before paying so you can return to your plan.');
    const config=await api('/api/config');
    if(config.demo&&!confirm('Local test checkout. Simulate a successful payment?'))return;
    data.checkoutRequest ||= crypto.randomUUID(); save();
    const {url,id}=await api('/api/checkout',{method:'POST',headers:{'x-gc-request':data.checkoutRequest}});
    data.receipt=id;delete data.returnedCheckout;save();location.assign(url);
}
async function accountAction(intent){
    if(!account.signedIn){authIntent=intent;pendingEmail='';demoCode='';return go('account');}
    if(busy)return;
    busy=true;
    try {
        if(intent==='buy') await startCheckout();
    } catch(error){notice=error.message;render();}
    finally {busy=false;}
}
function go(screen) { if(screen!=='sos') breathStarted=0; view=screen; notice=''; render(true); }
function tick() {
    const clock = document.querySelector('#clock');
    if (clock && timer) {
        const seconds=Math.max(0,Math.ceil((timer-Date.now())/1000));
        clock.textContent=seconds ? Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0') : 'Pause complete';
        if (!seconds) timer=0;
    }
}
setInterval(()=>{tick();updateBreathing();},250);
document.addEventListener('visibilitychange',()=>{
    if (!document.hidden && account.signedIn && data.returnedCheckout) void verify();
});
document.addEventListener('submit',async event=>{
    event.preventDefault();
    const input=new FormData(event.target);
    if(['request-code','verify-code'].includes(event.target.id)){
        if(authPending)return;
        authPending=true;
        const submit=event.submitter;
        if(submit) submit.disabled=true;
        try {
            if(event.target.id==='request-code'){
                const email=String(input.get('email')).trim();
                const reply=await post('/api/email-code',{email,optIn:input.has('optIn')});
                pendingEmail=email;demoCode=reply.demoCode||'';go('account');
            } else {
                useAccount(await post('/api/verify-email',{email:pendingEmail,code:input.get('code')}));
                pendingEmail='';demoCode='';go(data.plan?'offer':'home');
                if(authIntent==='restore'||paid||data.returnedCheckout) await verify();
                else await accountAction(authIntent);
            }
        } catch(error){notice=error.message;const status=root.querySelector('#status');if(status)status.textContent=notice;}
        finally {authPending=false;if(submit)submit.disabled=false;}
        return;
    }
    if (event.target.id==='profile') {
        const submit=event.submitter;
        if (submit) submit.disabled=true;
        try {
            useAccount(await post('/api/profile',{name:input.get('name')}));
            notice='Profile saved.';
        } catch (error) { notice=error.message; }
        finally { if (submit) submit.disabled=false; }
        return render();
    }
    if (event.target.id==='plan') {
        if(input.get('date')) draft.date=input.get('date');
        if(input.has('baseline')) draft.baseline=input.get('baseline')===''?null:Number(input.get('baseline'));
        if(step<questions.length-1){step++;return render(true);}
        draft.spend=input.get('spend')===''?null:Number(input.get('spend'));
        draft.costPeriod='month';
        data.plan={...draft,startedOn:draft.startedOn||dayKey()}; save(); go(active()?'today':'offer');
    }
    if (event.target.id==='device'&&active()){
        data.deviceName=String(input.get('deviceName')||'').trim().slice(0,40);save();render();
    }
    if (event.target.id==='correct' && active()) {
        const date=logDate||dayKey();
        savePuffs(date,Number(input.get('count')));render();
    }
});
document.addEventListener('change', async event=>{
    const el=event.target;
    if(el.name==='date'&&el.value) draft.date=el.value;
    if(el.name==='baseline') draft.baseline=el.value===''?null:Number(el.value);
    if(el.id==='log-date'&&el.value&&el.value<=dayKey()){logDate=el.value;render();}
    if (el.id==='backup' && el.files[0]) {
        try {
            if (el.files[0].size > 1_000_000) throw new Error();
            const imported=JSON.parse(await el.files[0].text());
            const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '');
            if (!/^[0-9a-f-]{36}$/.test(imported.device) || !Object.hasOwn(actions,imported.plan?.trigger) ||
                !['Quit on a date','Change one routine'].includes(imported.plan.goal) || !validDate(imported.plan.date) ||
                questions.some(({field,choices})=>choices && imported.plan[field]!==undefined && !choices.includes(imported.plan[field])) ||
                (imported.deviceName!==undefined&&(typeof imported.deviceName!=='string'||imported.deviceName.length>40)) ||
                (imported.plan.baseline!=null&&(!Number.isInteger(imported.plan.baseline)||imported.plan.baseline<1||imported.plan.baseline>9999)) ||
                (imported.plan.startedOn!==undefined&&!validDate(imported.plan.startedOn)) ||
                (imported.checkIns!==undefined&&(!imported.checkIns||typeof imported.checkIns!=='object'||!Object.entries(imported.checkIns).every(([day,value])=>validDate(day)&&['free','used'].includes(value)))) ||
                (imported.plan.costPeriod!==undefined && imported.plan.costPeriod!=='month') ||
                (imported.replacements!==undefined && (!imported.replacements || typeof imported.replacements!=='object' ||
                    !Object.entries(imported.replacements).every(([day,items])=>validDate(day)&&Array.isArray(items)&&new Set(items).size===items.length&&items.every(id=>replacements.some(([item])=>id===item))))) ||
                (imported.plan.spend!==null && (!Number.isFinite(imported.plan.spend) || imported.plan.spend<0 || imported.plan.spend>50000)) ||
                !Object.entries(imported.logs).every(([d,v])=>validDate(d)&&Number.isInteger(v)&&v>=0&&v<=9999) ||
                !Object.entries(imported.habits).every(([d,v])=>validDate(d)&&Array.isArray(v)&&v.length<=3&&new Set(v).size===v.length&&v.every(i=>[0,1,2].includes(i)))) throw new Error();
            if (!confirm('Replace the plan and logs on this device with this backup?')) return;
            data=imported; paid=false; save(); go('today'); await verify();
        } catch { notice='That file isn’t a valid Get Control backup.'; render(); }
    }
});
document.addEventListener('click', async event=>{
    const control=event.target.closest('[data-action]');
    if (!control) return;
    const action=control.dataset.action;
    if(action==='sos') return go('sos');
    if(action==='breathe'){
        breathStarted=Date.now();control.textContent='Restart breathing session';updateBreathing();return;
    }
    if(action==='check-in'&&active()){
        const date=dayKey(), outcome=control.dataset.outcome;
        if(outcome==='free'&&data.logs[date]>0)return;
        data.checkIns ||= {};
        data.checkIns[date]=outcome;save();render();
        root.querySelector('[data-outcome="'+outcome+'"]')?.focus();return;
    }
    if(action==='plan'){
        step=0;draft=data.plan?{...data.plan,spend:data.plan.spend==null?null:monthlyCost(data.plan)}:{trigger:'',goal:'',date:dayKey(),spend:null};return go('plan');
    }
    if(action==='step-back'){
        if(step>0){step--;return render(true);}
        return go(data.plan?'today':'home');
    }
    if(action==='choose'){
        draft[control.dataset.field]=control.dataset.value;render();
        [...root.querySelectorAll('.choice')].find(tile=>tile.dataset.value===control.dataset.value)?.focus();
        return;
    }
    if(action==='replacement'&&active()){
        const id=control.dataset.id, date=dayKey();
        if(!replacements.some(([item])=>item===id)) return;
        data.replacements ||= {};
        const entries=new Set(data.replacements[date]||[]);
        if(entries.has(id)) entries.delete(id); else entries.add(id);
        data.replacements[date]=[...entries];save();render();
        root.querySelector('[data-id="'+id+'"]')?.focus();return;
    }
    if(action==='task'&&active()){
        const i=Number(control.dataset.task), date=dayKey(), list=new Set(data.habits[date]||[]);
        if(list.has(i))list.delete(i);else list.add(i);
        data.habits[date]=[...list];save();render();root.querySelector('[data-task="'+i+'"]')?.focus();return;
    }
    if (['home','offer','today','progress','craving','privacy','settings'].includes(action)) return go(action);
    if (action==='timer') { timer=Date.now()+120000; render(); }
    if(action==='buy') return accountAction(action);
    if(action==='check-payment') return verify();
    if(action==='sign-in') return accountAction('restore');
    if(action==='change-email'){pendingEmail='';demoCode='';return go('account');}
    if(action==='dismiss-unlock') {
        showUnlock=false;
        return render(true);
    }
    if(action==='sign-out'){
        try {
            useAccount(await post('/api/sign-out'));
            delete data.checkoutRequest;
            delete data.receipt;
            delete data.returnedCheckout;
            showUnlock=false;
            save();
            return go('home');
        } catch(error){notice=error.message;return render();}
    }
    if(action==='opt-out'){
        try{useAccount(await post('/api/email-preferences'));notice='Marketing emails turned off.';}
        catch(error){notice=error.message;}
        return render();
    }
    if (action==='puff' || action==='undo') {
        if (!active()) return;
        const date=view==='progress'?logDate||dayKey():dayKey();
        savePuffs(date,Math.min(9999,Math.max(0,(data.logs[date]||0)+(action==='puff'?1:-1)))); render(); root.querySelector('[data-action='+action+']')?.focus();
    }
    if (action==='export') {
        const link=document.createElement('a');
        link.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
        link.download='get-control-private-backup.json'; link.click(); setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    }

});
const params=new URLSearchParams(location.search);
if (params.has('session_id')) {
    data.receipt=params.get('session_id'); data.returnedCheckout=true; delete data.checkoutRequest; save(); history.replaceState(null,'','/');
}
if (params.get('checkout')==='cancelled') {
    view=data.plan?'offer':'home'; notice='Checkout canceled. Your plan is still saved.';
    delete data.checkoutRequest; save(); history.replaceState(null,'','/');
}
if(data.plan&&!data.plan.startedOn){data.plan.startedOn=dayKey();save();}
render();
function shouldShowOpening() {
    if (data.plan || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    try {
        if (sessionStorage.getItem('gc-opening-seen')) return false;
        sessionStorage.setItem('gc-opening-seen','1');
    } catch { return false; }
    return true;
}
if (shouldShowOpening()) {
    const opening=document.createElement('div');
    opening.className='opening'; opening.setAttribute('aria-hidden','true');
    opening.innerHTML='<img src="/icon.svg" alt=""><strong>GET CONTROL</strong>';
    document.body.append(opening);
    opening.addEventListener('animationend',()=>opening.remove(),{once:true});
}
await verify();
