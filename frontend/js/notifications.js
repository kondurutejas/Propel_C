import {api,escapeHTML as esc,safeURL} from './api.js';
export function showToast({title='Notification',message='',items=[],type='info',duration=6000,onClick=null,actionLabel='Open'}={}){
 const container=document.getElementById('toast-container');if(!container)return()=>{};const toast=document.createElement('div');toast.className='toast';toast.classList.add('toast-'+(['success','error'].includes(type)?type:'info'));const list=items.length?`<ul class="toast-list">${items.map(i=>`<li>${esc(i)}</li>`).join('')}</ul>`:'';toast.innerHTML=`<div class="toast-body"><strong>${esc(title)}</strong>${message?`<p>${esc(message)}</p>`:''}${list}</div><button class="toast-close" aria-label="Dismiss notification">×</button>`;const close=()=>{if(toast.classList.contains('leaving'))return;toast.classList.add('leaving');const a=toast.getAnimations();if(a.length)Promise.all(a.map(x=>x.finished)).then(()=>toast.remove(),()=>toast.remove());else toast.remove();};toast.querySelector('button').onclick=e=>{e.stopPropagation();close();};if(onClick){
   const action=document.createElement('button');
   action.className='toast-action';action.textContent=actionLabel;
   toast.querySelector('.toast-body').append(action);
   toast.onclick=()=>{onClick();close();};
 }container.append(toast);if(duration>0)setTimeout(close,duration);return close;
}
// A short welcome, once per browser session for each page.
export function showWelcome(page, { title, message }) {
  try { const key = 'propel_welcomed:' + page; if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch { /* storage blocked: show it anyway */ }
  showToast({ title, message, duration: 6000 });
}
export function showJobAlert(job){showToast({title:job.title,message:job.company,onClick:()=>{const u=safeURL(job.url);if(u)window.open(u,'_blank','noopener');}});}
export function showLevelUp(name){showToast({title:'Progress updated',message:name});}
export class NotificationPanel{
 constructor(){this.panel=document.getElementById('notification-panel');this.list=document.getElementById('notif-list');this.badge=document.getElementById('notification-badge');this.btn=document.getElementById('btn-notifications');this.notifications=[];this.btn.onclick=()=>{const open=this.panel.classList.toggle('hidden')===false;this.btn.setAttribute('aria-expanded',String(open));if(open)this.load();};document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!this.panel.classList.contains('hidden')){this.panel.classList.add('hidden');this.btn.setAttribute('aria-expanded','false');this.btn.focus();}});document.getElementById('notif-clear').onclick=()=>this.clearAll();window.addEventListener('propel-auth',()=>this.load());this.load();}
 async load(){const token=api.token;this.notifications=[];this.render();if(!api.isLoggedIn()){this.notifications=[];this.render();return;}try{const rows=await api.getNotifications();if(api.token!==token)return;this.notifications=rows;this.render();}catch{if(api.token!==token)return;this.list.textContent='Could not load notifications.';}}
 async clearAll(){if(api.isLoggedIn())try{await api.request('POST','/notifications/clear/');}catch(e){showToast({title:'Could not clear notifications',message:e.message});return;}this.notifications=[];this.render();window.dispatchEvent(new Event('propel-alert-dismissed'));}
 addNotification(n){this.notifications.unshift(n);this.render();}
 render(){const unread=this.notifications.filter(n=>!n.is_read).length;this.badge.textContent=unread;this.badge.classList.toggle('hidden',!unread);this.list.innerHTML=this.notifications.map(n=>`<div class="notif-item${n.is_read?'':' unread'}"><div class="notif-content"><p>${esc(n.message)}</p><span>${new Date(n.created_at).toLocaleString()}</span></div></div>`).join('')||'<p class="notif-empty">No notifications</p>';}
}
