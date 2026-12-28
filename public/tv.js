const socket = io();
const $ = id => document.getElementById(id);
let roomCode = null;
function connectRoom(){ socket.emit('room:create', {}, result => { if(!result?.ok) return; roomCode=result.room.code; $('roomCode').textContent=roomCode; const url=`${location.origin}/join.html`; $('qr').src=`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(url+'?code='+roomCode)}`; }); }
socket.on('room:update', room => { if(room.code!==roomCode)return; window.voiceRaceRoom = room; window.dispatchEvent(new CustomEvent('voice-race-room',{detail:room})); $('count').textContent=room.players.length; $('players').innerHTML=room.players.length?room.players.map((p,i)=>`<div class="player-chip">${['🏎️','🚗','🏁'][i%3]} <b>${escapeHtml(p.name)}</b></div>`).join(''):'<p class="muted">Әзірге ойыншы жоқ</p>'; $('start').disabled=!room.players.length||room.status!=='lobby'; $('status').textContent=room.status==='lobby'?'Ойыншылардың қосылуын күтеміз':room.status==='countdown'?'ЖАРЫС БАСТАЛУҒА ДАЙЫНДАЛУДА':'ЖАРЫС ЖҮРУДЕ'; });
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
$('start').addEventListener('click',()=>socket.emit('race:start',{code:roomCode}));
socket.on('race:countdown',()=>{$('status').textContent='3... 2... 1...';});socket.on('race:started',()=>{$('status').textContent='🏁 ЖАРЫС БАСТАЛДЫ!'; window.dispatchEvent(new Event('voice-race-started'));});socket.on('race:finished',r=>{$('status').textContent=r.winner?`🏆 ЖЕҢІМПАЗ: ${r.winner.name}`:'ЖАРЫС АЯҚТАЛДЫ';});
connectRoom();
