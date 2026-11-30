
const $ = (selector, root = document) => root.querySelector(selector);
const app = $('#app'), sheet = $('#sheet');
const palette = ['#1375db','#f39b29','#7756ba','#168568','#cc577b','#51738f'];
const icons = ['🛒','🥛','🥕','🍎','🍞','🚌','🏠','💡','📚','🧾'];
const paths = {
  home:'M3 10l9-7 9 7v10h-6v-7H9v7H3z', calendar:'M3 6h18v15H3z M3 10h18 M7 3v5m10-5v5',
  expenses:'M5 3h14v18l-3-2-4 2-4-2-3 2z M8 8h8m-8 4h8', categories:'M2 8l10-5 10 5-10 5z M2 12l10 5 10-5 M2 16l10 5 10-5',
  edit:'M4 16L16 4l4 4L8 20l-5 1z M14 6l4 4', copy:'M9 7h11v14H9z M5 17H3V3h12v2',
  menu:'M12 4h.01M12 12h.01M12 20h.01', back:'M20 12H4m7-7-7 7 7 7'
};
const svg = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}" ${name==='menu'?'stroke-width="4"':''}/></svg>`;
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const pad = n => String(n).padStart(2,'0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const format = s => `${s.slice(8)}-${months[+s.slice(5,7)-1]}-${s.slice(2,4)}`;
function validDate(s) {
  if (typeof s!=='string' || !/^20\d\d-\d\d-\d\d$/.test(s)) return false;
  return iso(new Date(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8),12))===s;
}
function parseDate(s) {
  const m = /^(\d{2})-([a-z]{3})-(\d{2})$/i.exec(s.trim());
  if (!m) return '';
  const value = `20${m[3]}-${pad(months.findIndex(n=>n.toLowerCase()===m[2].toLowerCase())+1)}-${m[1]}`;
  return validDate(value) ? value : '';
}
const rupees = p => '₹'+(p/100).toLocaleString('en-IN',{maximumFractionDigits:2});
const fresh = () => ({version:1, theme:'#00796b', categories:[{id:'grocery',name:'Grocery',icon:'🛒',color:palette[0]},{id:'milk',name:'Milk',icon:'🥛',color:palette[1]}],expenses:[]});
let db, data, page='home', period='monthly', chart='pie', day=today(), homeFilter='', calFilter='', listFilter='';
let formState, origin='home', toastTimer;
const appPath = new URL('.',location.href).pathname;
const bus = 'BroadcastChannel' in window ? new BroadcastChannel('spendwise-updates-v1:'+appPath) : null;
function readData() {
  return new Promise((resolve,reject)=>{
    const read=db.transaction('local').objectStore('local').get('data');
    read.onsuccess=()=>resolve(read.result || fresh()); read.onerror=()=>reject(read.error);
  });
}
function change(update) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('local','readwrite'), table=tx.objectStore('local'), read=table.get('data');
    let next,problem;
    read.onsuccess=()=>{try{next=read.result || fresh();next=update(next)||next;table.put(next,'data');}catch(e){problem=e;tx.abort();}};
    tx.oncomplete=()=>{data=next;bus?.postMessage('updated');resolve();};
    tx.onabort=()=>reject(problem||tx.error||new Error('Could not save changes.'));
  });
}
function toast(message){ $('#notice').textContent=message;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#notice').textContent='',3200); }
const cat = id => data.categories.find(c=>c.id===id);
const action = (name,label,icon,id='') => `<button type="button" class="icon" data-do="${name}" data-id="${esc(id)}" aria-label="${esc(label)}" title="${esc(label)}">${svg(icon)}</button>`;
const button=(label,cmd,cls='')=>`<button type="button" class="${cls}" data-do="${cmd}">${label}</button>`;
function options(selected,all=false){
  return (all?'<option value="">All categories</option>':'')+data.categories.map(c=>`<option value="${esc(c.id)}" ${selected===c.id?'selected':''}>${esc(c.name)}</option>`).join('');
}
const filter = value=>`<label class="filter row">Category<select id="filter">${options(value,true)}</select></label>`;
function nav(){return `<nav aria-label="Main navigation">${['home','calendar','expenses','categories'].map(n=>`<button data-page="${n}" class="${n===page?'active':''}" ${n===page?'aria-current="page"':''}>${svg(n)}${n[0].toUpperCase()+n.slice(1)}</button>`).join('')}</nav>`;}
function toggle(names,selected){return `<div class="segment">${names.map(n=>`<button data-do="${n}" class="${n===selected?'active':''}" aria-pressed="${n===selected}">${n[0].toUpperCase()+n.slice(1)}</button>`).join('')}</div>`;}
const periodBar = yearly=>`<div class="period"><button data-do="prev" aria-label="Previous period">‹</button><button class="label" data-do="choose-period">${yearly?day.slice(0,4):months[+day.slice(5,7)-1]+' '+day.slice(0,4)} ▾</button><button data-do="next" aria-label="Next period">›</button></div>`;
const matching=(prefix,id)=>data.expenses.filter(e=>e.date.startsWith(prefix)&&(!id||e.category===id)).sort((a,b)=>b.date.localeCompare(a.date));
const sum=rows=>rows.reduce((n,e)=>n+e.amount,0);
function home(){
  const yearly=period==='yearly',rows=matching(day.slice(0,yearly?4:7),homeFilter), total=sum(rows);
  const groups=data.categories.map(c=>({...c,value:sum(rows.filter(e=>e.category===c.id))})).filter(c=>c.value).sort((a,b)=>b.value-a.value);
  let graphic='<p class="empty">Add an expense to see your spending report.</p>';
  if(total){
    let start=0;
    const segments=groups.map(c=>{const from=start;start+=c.value/total*100;return `${c.color} ${from}% ${start}%`;});
    const keys=groups.map(c=>`<div class="legend"><span><i class="dot" style="background:${c.color}"></i>${esc(c.name)} <small>${Math.round(c.value/total*100)}%</small></span><b>${rupees(c.value)}</b></div>${chart==='bar'?`<div class="bar" style="background:${c.color};width:${100*c.value/groups[0].value}%"></div>`:''}`).join('');
    graphic=`<div class="row">${chart==='pie'?`<div class="pie" aria-hidden="true" style="background:conic-gradient(${segments.join(',')})"></div>`:''}<div class="keys">${keys}</div></div>`;
  }
  return toggle(['monthly','yearly'],period)+periodBar(yearly)+filter(homeFilter)+`<section class="card report"><div class="between">${toggle(['pie','bar'],chart)}<div class="amount">${rupees(total)}<small>Total spent</small></div></div><div class="chart">${graphic}</div></section>`+button('＋ Add expense','add','primary');
}
function entry(e){
  const c=cat(e.category);
  return `<article class="entry"><span class="emoji">${esc(c.icon)}</span><div class="info"><strong>${format(e.date)}</strong><small>${esc(c.name)}</small></div><b>${rupees(e.amount)}</b>${action('edit','Edit '+c.name+' '+format(e.date),'edit',e.id)}${action('copy','Copy '+c.name+' '+format(e.date),'copy',e.id)}</article>`;
}
function calendar(){
  const prefix=day.slice(0,7), rows=matching(prefix,calFilter),year=+day.slice(0,4),month=+day.slice(5,7);
  const offset=new Date(year,month-1,1).getDay(),len=new Date(year,month,0).getDate();
  const totals=new Map();for(const e of rows)totals.set(e.date,(totals.get(e.date)||0)+e.amount);
  const cells=Array.from({length:len},(_,i)=>{const date=prefix+'-'+pad(i+1);return `<button data-day="${date}" data-spent="${totals.has(date)}" class="day ${date===day?'selected':''}" aria-label="${format(date)}, ${rupees(totals.get(date)||0)}">${i+1}<small>${rupees(totals.get(date)||0)}</small></button>`;}).join('');
  return periodBar(false)+filter(calFilter)+`<div class="between total">Monthly total <strong>${rupees(sum(rows))}</strong></div><div class="grid">${'Sun Mon Tue Wed Thu Fri Sat'.split(' ').map(n=>'<b class="weekday">'+n+'</b>').join('')}${'<span></span>'.repeat(offset)}${cells}</div><h2>${format(day)}</h2>${rows.filter(e=>e.date===day).map(entry).join('')||'<p class="empty">No expenses for this day.</p>'}`+button('＋ Add expense','add','primary');
}
function navigate(n){page=n;render();window.scrollTo(0,0);}
function openForm(mode,id){
  origin=page;
  const old=data.expenses.find(e=>e.id===id);
  const category=(page==='calendar'?calFilter:page==='home'?homeFilter:listFilter)||'milk';
  formState=old?{...old}:{id:crypto.randomUUID(),category,date:page==='calendar'?day:today(),amount:0,comment:'',litres:'',rate:''};
  if(mode==='copy'){formState.sourceDate=old.date;formState.date=today();formState.id=crypto.randomUUID();}
  if(mode==='edit')formState.original=JSON.stringify(old);
  navigate(mode);
}
function field(label,html){return `<label class="field">${label}${html}</label>`;}
function form(){
  const e=formState,milk=e.category==='milk';
  const dateInput=`<span class="datewrap"><input id="dateText" aria-label="Expense date" required value="${esc(e.dateText??format(e.date))}" placeholder="DD-MMM-YY"><input class="datepick" id="picker" aria-label="Choose date" type="date" min="2000-01-01" max="2099-12-31" value="${e.date}"></span>`;
  const number=(id,value,step,min)=>`<input required type="number" inputmode="decimal" id="${id}" step="${step}" min="${min}" max="99999999" value="${esc(value)}">`;
  return `<form id="expenseForm">${page==='copy'?`<p class="total">Copied from ${format(e.sourceDate)}</p>`:''}${field('Category',`<select id="formCategory">${options(e.category)}</select>`)}<div class="hero"><strong id="liveAmount">${rupees(e.amount)}</strong><span id="formula"></span></div>${field(page==='copy'?'New date':'Date',dateInput)}${milk?field('Litres received',number('litres',e.litres||'','0.001','0.001'))+field('Rate per litre (₹)',number('rate',e.rate||'','0.01','0.01')):field('Amount (₹)',number('price',e.amount?e.amount/100:'','0.01','0.01'))}${field('Comment',`<textarea id="comment" maxlength="1000" rows="2">${esc(e.comment)}</textarea>`)}<button class="primary">${page==='edit'?'Save changes':page==='copy'?'Save as new expense':'Save expense'}</button></form>`;
}
function collect(){
  const e=formState;e.dateText=$('#dateText').value;e.comment=$('#comment').value;
  if(e.category==='milk'){e.litres=$('#litres').value;e.rate=$('#rate').value;e.amount=milkCost(e.litres,e.rate);}
  else e.amount=Math.round(Number($('#price').value)*100);
  $('#liveAmount').textContent=rupees(e.amount);$('#formula').textContent=e.category==='milk'&&e.litres&&e.rate?`${e.litres} L × ₹${e.rate} per litre`:'';
}
const milkCost=(l,r)=>Math.round(Math.round(Number(l)*1000)*Math.round(Number(r)*100)/1000);
function theme(color){
  document.body.style.setProperty('--accent',color);
  const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  document.body.style.setProperty('--ink',rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722>.179?'#101513':'#fff');
  $('meta[name="theme-color"]').content=color;
}
function render(){
  theme(data.theme);
  const titles={home:'SpendWise',calendar:'Calendar',expenses:'All Expenses',categories:'Categories',add:'Add Expense',edit:'Edit Expense',copy:'Copy Expense'};
  const isForm=['add','edit','copy'].includes(page);
  let content;
  if(isForm) content=form();
  else if(page==='home')content=home();
  else if(page==='calendar')content=calendar();
  else if(page==='expenses')content=filter(listFilter)+(matching('',listFilter).map(entry).join('')||'<p class="empty">No expenses yet.</p>')+button('＋ Add expense','add','primary');
  else content=data.categories.map(c=>`<div class="entry"><span class="emoji">${esc(c.icon)}</span><b class="info">${esc(c.name)}</b></div>`).join('')+button('＋ Add category','category','primary');
  app.innerHTML=`<header><div class="row">${isForm?action('back','Go back','back'):''}<h1>${titles[page]}</h1></div>${isForm?'':action('menu','Options','menu')}</header>${content}${isForm?'':nav()}`;
  if(isForm)collect();
}


function modal(title,body){
  sheet.className=title==='Options'?'options':'';
  sheet.innerHTML=`<div class="between"><h2>${title}</h2>${button('Close','close')}</div>${body}`;
  if(!sheet.open)sheet.showModal();
}
function close(){sheet.close();}
function colorDialog(){
  modal('Theme color',`<p class="listhead">Preset colors</p><div class="choice">${['#00796b','#1375db','#7749ae','#bd305b','#a83226','#ef9b25','#f4cf24','#424eb4'].map(c=>`<button class="swatch" aria-label="Choose ${c}" style="background:${c}" data-color="${c}"></button>`).join('')}</div>${field('Custom color',`<input type="color" id="custom" value="${data.theme}">`)}${field('Hex color',`<input id="hex" value="${data.theme}" maxlength="7">`)}${button('Apply color','apply','primary')}`);
}
function movePeriod(step){
  const d=new Date(+day.slice(0,4),+day.slice(5,7)-1,1,12);
  if(page==='home'&&period==='yearly')d.setFullYear(d.getFullYear()+step);
  else d.setMonth(d.getMonth()+step);
  if(validDate(iso(d)))day=iso(d);render();
}
function exportData(){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=`SpendWise-${format(today())}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);close();
}
function validateBackup(d){
  const fail=()=>{throw Error('This file is not a valid SpendWise v1 backup.');};
  const id=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(s);
  const color=s=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s);
  if(d?.version!==1||!color(d.theme)||!Array.isArray(d.categories)||!Array.isArray(d.expenses))fail();
  const cats=new Set(),ids=new Set(),names=new Set();
  for(const c of d.categories){
    if(!c||!id(c.id)||cats.has(c.id)||typeof c.name!=='string'||!c.name.trim()||c.name.length>40||names.has(c.name.trim().toLowerCase())||typeof c.icon!=='string'||c.icon.length>16||!color(c.color))fail();
    cats.add(c.id);names.add(c.name.trim().toLowerCase());
  }
  if(!cats.has('milk')||!cats.has('grocery'))fail();
  for(const e of d.expenses){
    if(!e||!id(e.id)||ids.has(e.id)||!cats.has(e.category)||!validDate(e.date)||!Number.isSafeInteger(e.amount)||e.amount<=0||typeof e.comment!=='string'||e.comment.length>1000)fail();
    if(e.category==='milk'&&(!(+e.litres>0)||!(+e.rate>0)||milkCost(e.litres,e.rate)!==e.amount))fail();
    ids.add(e.id);
  }
  return d;
}
let pendingBackup;
const commands={
  prev:()=>movePeriod(-1),next:()=>movePeriod(1),back:()=>navigate(origin),
  add:()=>openForm('add'),edit:id=>openForm('edit',id),copy:id=>openForm('copy',id),
  close,menu:()=>modal('Options',`<div class="menu">${['Settings','Theme color','Export','Import'].map((n,i)=>button(n,['settings','theme','export','import'][i])).join('')}</div>`),
  theme:colorDialog, export:exportData, import:()=>{close();$('#restore').click();},
  settings:()=>modal('Settings',`<div class="card"><b>SpendWise 1.0</b><p>Expenses are saved on this device. Export a backup to keep a separate copy.</p></div>${button('Theme color','theme','wide')}`),
  'choose-period':()=>{const yearly=page==='home'&&period==='yearly';modal(yearly?'Choose year':'Choose month',`<form id="jump">${field(yearly?'Year':'Month',yearly?`<input required type="number" min="2000" max="2099" value="${day.slice(0,4)}" id="jumpValue">`:`<input required type="month" min="2000-01" max="2099-12" value="${day.slice(0,7)}" id="jumpValue">`)}<button class="primary">Show report</button></form>`);},
  category:()=>modal('Add category',`<form id="catForm">${field('Category name','<input id="catName" maxlength="40" required autocomplete="off">')}${field('Icon',`<select id="catIcon">${icons.map(i=>`<option>${i}</option>`).join('')}</select>`)}<button class="primary">Add category</button></form>`),
  apply:async()=>{const color=$('#hex').value.trim();if(!/^#[a-f0-9]{6}$/i.test(color))throw Error('Enter a six-digit hex color, such as #00796B.');await change(d=>{d.theme=color;});close();render();},
  restore:async()=>{if(!pendingBackup)return;await change(()=>pendingBackup);pendingBackup=null;homeFilter=calFilter=listFilter='';close();navigate('home');toast('Backup restored');}
};
document.addEventListener('click',async event=>{
  const el=event.target.closest('button');if(!el)return;
  try{
    if(el.dataset.page){navigate(el.dataset.page);return;}
    if(el.dataset.day){day=el.dataset.day;render();return;}
    if(el.dataset.color){$('#custom').value=$('#hex').value=el.dataset.color;return;}
    const cmd=el.dataset.do;
    if(['monthly','yearly'].includes(cmd)){period=cmd;render();}
    else if(['pie','bar'].includes(cmd)){chart=cmd;render();}
    else if(cmd&&Object.hasOwn(commands,cmd)){el.disabled=true;try{await commands[cmd](el.dataset.id);}finally{el.disabled=false;}}
  }catch(e){toast(e.message);}
});
document.addEventListener('input',event=>{
  if(event.target.closest('#expenseForm'))collect();
  if(event.target.id==='custom')$('#hex').value=event.target.value;
  if(event.target.id==='hex'&&/^#[0-9a-f]{6}$/i.test(event.target.value))$('#custom').value=event.target.value;
});
document.addEventListener('change',async event=>{
  const el=event.target;
  if(el.id==='picker'&&validDate(el.value)){$('#dateText').value=format(el.value);collect();}
  if(el.id==='filter'){if(page==='home')homeFilter=el.value;else if(page==='calendar')calFilter=el.value;else listFilter=el.value;render();}
  if(el.id==='formCategory'){collect();formState.category=el.value;formState.amount=0;render();}
  if(el.id==='restore'&&el.files[0]){
    try{pendingBackup=validateBackup(JSON.parse(await el.files[0].text()));modal('Restore backup?',`<p class="card">Replace the expenses and categories on this device with ${pendingBackup.expenses.length} expenses and ${pendingBackup.categories.length} categories from this backup?</p>${button('Restore backup','restore','primary')}`);}
    catch(e){pendingBackup=null;toast(e.message);}finally{el.value='';}
  }
});
document.addEventListener('submit',async event=>{
  event.preventDefault();const f=event.target;const submit=f.querySelector('button:not([type="button"])');if(submit.disabled)return;submit.disabled=true;
  try{
    if(f.id==='jump'){const v=$('#jumpValue').value;const next=v+(v.length===4?'-01-01':'-01');if(!validDate(next))throw Error('Select a valid period.');day=next;close();render();}
    if(f.id==='catForm'){
      const name=$('#catName').value.trim(),icon=$('#catIcon').value;
      if(!name)throw Error('Enter a category name.');
      await change(d=>{if(d.categories.some(c=>c.name.toLowerCase()===name.toLowerCase()))throw Error('This category already exists.');d.categories.push({name,icon,id:crypto.randomUUID(),color:palette[d.categories.length%palette.length]});});
      close();render();toast('Category added');
    }
    if(f.id==='expenseForm'){
      collect();const e=formState,date=parseDate(e.dateText);
      if(!date)throw Error('Enter a valid date in DD-MMM-YY format.');
      if(!Number.isSafeInteger(e.amount)||e.amount<1)throw Error('Enter an amount of at least ₹0.01.');
      const record={id:e.id,date,category:e.category,amount:e.amount,comment:e.comment};
      if(e.category==='milk')Object.assign(record,{litres:Number(e.litres),rate:Number(e.rate)});
      await change(d=>{
        if(!d.categories.some(c=>c.id===record.category))throw Error('Category is no longer available.');
        if(page==='edit'){const index=d.expenses.findIndex(x=>x.id===record.id);if(JSON.stringify(d.expenses[index])!==e.original)throw Error('This expense changed. Reopen it to edit.');d.expenses[index]=record;}
        else d.expenses.push(record);
      });
      day=date;navigate(origin);toast('Expense saved');
    }
  }catch(e){toast(e.message);}finally{submit.disabled=false;}
});
async function init(){
  db=await new Promise((resolve,reject)=>{const req=indexedDB.open('SpendWise-'+appPath,1);req.onupgradeneeded=()=>req.result.createObjectStore('local');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
  data=await readData();render();
  if(bus)bus.onmessage=async()=>{data=await readData();if(!sheet.open&&!['add','edit','copy'].includes(page))render();};
  if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>toast('Offline installation is unavailable.'));
}
init().catch(()=>{app.textContent='SpendWise could not open device storage. Allow site storage and reload.';});

