const API_KEY = 'AIzaSyAC0QCKtEfBDqZf9083y4C4-sQSoLyfeWQ';
let player, currentVideoId, currentVolume = 100, volumeBeforeDuck = 100;
let baseVolume = 100;
let playlists = JSON.parse(localStorage.getItem('playlists')||'{}');
let micActive = false, isSpeaking = false, audioContext, analyser, micStream;
let fadeTimeout;

// Volumen objetivo al hacer ducking (baja LA MUSICA A este valor, no le resta puntos)
const DUCK_TARGET = 30;

// --- PARA PAGINACIÓN ---
let currentQuery = '';
let nextPageToken = '';

// --- ELEMENTOS ---
const videoTab = document.getElementById('videoTab');
const micTab = document.getElementById('micTab');
const navVideo = document.getElementById('navVideo');
const navMic = document.getElementById('navMic');

// --- NAV ---
navVideo.onclick = () => switchTab('video');
navMic.onclick = () => switchTab('mic');

function switchTab(tab){
  document.querySelectorAll('.tab').forEach(t=>t.classList.remove('active'));
  document.querySelectorAll('nav button').forEach(b=>b.classList.remove('active'));
  if(tab==='video'){ videoTab.classList.add('active'); navVideo.classList.add('active'); }
  if(tab==='mic'){ micTab.classList.add('active'); navMic.classList.add('active'); }
}

// --- YOUTUBE SEARCH ---
document.getElementById('btnSearch').onclick = () => searchVideos(true);
document.getElementById('btnLoadMore').onclick = () => searchVideos(false); // BOTÓN CARGAR MÁS

async function searchVideos(isNewSearch){
  const q = document.getElementById('searchInput').value;
  if(!q) return;

  if(isNewSearch){
    currentQuery = q;
    nextPageToken = '';
    document.getElementById('results').innerHTML = '';
  }

  const tokenParam = nextPageToken? `&pageToken=${nextPageToken}` : '';
  const res = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&maxResults=20&q=${currentQuery}&type=video${tokenParam}&key=${API_KEY}`);
  const data = await res.json();

  nextPageToken = data.nextPageToken || '';

  const results = document.getElementById('results');
  data.items.forEach(item=>{
    const card = document.createElement('div');
    card.className='card';
    card.innerHTML = `
      <img src="${item.snippet.thumbnails.medium.url}">
      <div>
        <h3>${item.snippet.title}</h3>
        <p>${item.snippet.channelTitle}</p>
      </div>`;
    card.onclick = ()=> playVideo(item.id.videoId, item.snippet);
    results.appendChild(card);
  });

  document.getElementById('btnLoadMore').style.display = nextPageToken? 'block' : 'none';
}

// --- YOUTUBE PLAYER ---
function onYouTubeIframeAPIReady(){}
function playVideo(id, snippet){
  document.getElementById('playerContainer').style.display='block';
  currentVideoId = id;
  if(player){ player.loadVideoById(id); }
  else {
    player = new YT.Player('player', {
      videoId:id, playerVars:{controls:1, modestbranding:1},
      events:{
        onReady: ()=> {
          currentVolume = player.getVolume();
          baseVolume = currentVolume;
        }
      }
    });
  }
  document.getElementById('videoTitle').textContent = snippet.title;
  document.getElementById('videoMeta').textContent = `${snippet.channelTitle}`;
  window.scrollTo(0,0);
}

document.getElementById('btnRewind').onclick = () => seek(-15);
document.getElementById('btnForward').onclick = () => seek(15);
function seek(seconds){
  if(!player) return;
  const newTime = player.getCurrentTime() + seconds;
  player.seekTo(newTime, true);
}

function setVolume(v){
  currentVolume = v;
  baseVolume = v; // cambio manual del usuario: este es el nuevo "normal"
  if(player) player.setVolume(v);
}
function fadeTo(target, duration=300){
  clearInterval(window.fadeInt);
  const start = currentVolume;
  const diff = target - start;
  const steps = duration/20;
  let i=0;
  window.fadeInt = setInterval(()=>{
    i++;
    const newVol = start + diff * (i/steps);
    if(player) player.setVolume(newVol);
    currentVolume = newVol;
    if(i>=steps) clearInterval(window.fadeInt);
  },20);
}

// --- LISTAS ---
document.getElementById('btnShowPlaylists').onclick = showPlaylists;
document.getElementById('btnCreatePlaylist').onclick = createPlaylist;
document.getElementById('btnAddPlaylist').onclick = openAddToPlaylist;

function showPlaylists(){
  const playlistList = document.getElementById('playlistList');
  playlistList.innerHTML='';
  Object.keys(playlists).forEach(name=>{
    const div=document.createElement('div');
    div.className='list-item';

    const span=document.createElement('span');
    span.textContent=`${name} (${playlists[name].length} videos)`;
    span.onclick=()=> playPlaylist(name);
    div.appendChild(span);

    const delBtn=document.createElement('button');
    delBtn.textContent='🗑';
    delBtn.className='btn-delete-playlist';
    delBtn.onclick=(e)=>{
      e.stopPropagation(); // que no dispare playPlaylist al tocar el tacho
      deletePlaylist(name);
    };
    div.appendChild(delBtn);

    playlistList.appendChild(div);
  });
  document.getElementById('playlistModal').classList.add('show');
}

function deletePlaylist(name){
  if(!confirm(`¿Eliminar la lista "${name}"? Esta acción no se puede deshacer.`)) return;
  delete playlists[name];
  savePlaylists();
  showPlaylists(); // refresca el modal para que desaparezca de la vista
}
function createPlaylist(){
  const name=document.getElementById('newPlaylistName').value.trim();
  if(!name || playlists[name]) return;
  playlists[name]=[];
  savePlaylists(); showPlaylists(); document.getElementById('newPlaylistName').value='';
}

function playPlaylist(name){
  const list=playlists[name];
  if(list.length===0) return;
  let i=0;
  function playNext(){
    playVideo(list[i].id, list[i].snippet);
  }
  playNext();
  player.addEventListener('onStateChange', e=>{
    if(e.data===0){ i++; if(i<list.length) playNext(); }
  });
  closeModal('playlistModal');
}

function openAddToPlaylist(){
  const addToPlaylistList = document.getElementById('addToPlaylistList');
  addToPlaylistList.innerHTML='';
  Object.keys(playlists).forEach(name=>{
    const div=document.createElement('div');
    div.className='list-item';
    div.textContent=name;
    div.onclick=()=>{
      playlists[name].push({id:currentVideoId, snippet:{title:document.getElementById('videoTitle').textContent}});
      savePlaylists(); closeModal('addToPlaylistModal');
    };
    addToPlaylistList.appendChild(div);
  });
  document.getElementById('addToPlaylistModal').classList.add('show');
}
function savePlaylists(){ localStorage.setItem('playlists', JSON.stringify(playlists)); }
function closeModal(id){ document.getElementById(id).classList.remove('show'); }

// --- MICROFONO + DUCKING AUTOMÁTICO A 30% ---
document.getElementById('micBtn').onclick = toggleMic;
async function toggleMic(){
  if(micActive){ stopMic(); return; }
  try{
    micStream = await navigator.mediaDevices.getUserMedia({audio:true});
    audioContext = new AudioContext();
    analyser = audioContext.createAnalyser();
    const source = audioContext.createMediaStreamSource(micStream);
    source.connect(analyser);
    micActive=true;
    document.getElementById('micBtn').classList.add('recording');
    document.getElementById('micStatus').textContent='Escuchando...';
    detectVoice();
  }catch(e){
    alert('No se pudo acceder al micrófono');
  }
}

function stopMic(){
  micActive=false;
  document.getElementById('micBtn').classList.remove('recording');
  document.getElementById('micStatus').textContent='Micrófono inactivo';
  if(isSpeaking){ // si estaba hablando, restaura el volumen
    clearTimeout(fadeTimeout);
    fadeTo(baseVolume, 400);
    isSpeaking = false;
  }
  if(micStream) micStream.getTracks().forEach(t=>t.stop());
  if(audioContext) audioContext.close();
}

function detectVoice(){
  const data = new Uint8Array(analyser.frequencyBinCount);
  const check = ()=>{
    if(!micActive) return;
    analyser.getByteFrequencyData(data);
    const avg = data.reduce((a,b)=>a+b)/data.length;
    const speakingNow = avg > 30;

    // FIX: guard para que no explote si todavía no se reprodujo ningún video
    if(speakingNow && !isSpeaking && player){
      isSpeaking=true;
      const duckedVolume = Math.min(baseVolume, DUCK_TARGET);
      fadeTo(duckedVolume, 200);
    }
    if(!speakingNow && isSpeaking){
      isSpeaking=false;
      clearTimeout(fadeTimeout);
      fadeTimeout = setTimeout(()=>fadeTo(baseVolume, 400), 800); // espera 0.8s y vuelve al volumen real
    }
    requestAnimationFrame(check);
  };
  check();
}

// --- PANEL SONIDOS ---
const sounds = [
  {name:'💪Animo', src:'sounds/animo.mp3'},
  {name:'👏Aplauso', src:'sounds/aplauso.mp3'},
  {name:'➰Boing', src:'sounds/boing.mp3'},
  {name:'✨Magia', src:'sounds/magia.mp3'},
  {name:'👀Ohh', src:'sounds/oh.mp3'},
  {name:'👀Ohh', src:'sounds/oh.mp3'},
  {name:'😂Risas', src:'sounds/risas.mp3'},
  {name:'😨Tun Tun Tuun', src:'sounds/tun-tun-tuun.mp3'},
  {name:'🏆Victoria', src:'sounds/victoria.mp3'},
  {name:'😱Wow', src:'sounds/wow.mp3'}
];
document.getElementById('btnSoundPanel').onclick = toggleSoundPanel;
function toggleSoundPanel(){
  document.getElementById('soundPanel').classList.toggle('show');
  const soundGrid = document.getElementById('soundGrid');
  soundGrid.innerHTML='';
  sounds.forEach(s=>{
    const btn=document.createElement('button');
    btn.textContent=s.name;
    btn.onclick=()=>new Audio(s.src).play();
    soundGrid.appendChild(btn);
  });
}

// init
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(err => {
      console.error('No se pudo registrar el service worker:', err);
    });
  });
}