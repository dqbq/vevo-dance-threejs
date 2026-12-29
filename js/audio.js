// Song component: the 30-second VEVO audio (assets/vevo-30s.mp3), looped, with a minimal player UI.
// The dance syncs to the audio clock while it plays; without audio it runs on a silent clock.
(function () {
  const audio = new Audio('assets/vevo-30s.mp3?v=4');
  audio.loop = true; audio.preload = 'auto'; audio.crossOrigin = 'anonymous';
  const bar = document.createElement('div'); bar.id = 'song-bar';
  bar.innerHTML = '<button id="song-toggle" type="button">▶ Gan chalao</button><div id="song-prog"><i></i></div><span id="song-title">VEVO — Renu Debnath</span><button id="song-clean" type="button" title="Hide UI (H)">cinema</button>';
  document.body.appendChild(bar);
  const btn = bar.querySelector('#song-toggle'), prog = bar.querySelector('#song-prog i'), cleanBtn = bar.querySelector('#song-clean');
  const syncBtn = () => { btn.textContent = audio.paused ? '▶ Gan chalao' : '⏸ Gan thamau'; };
  btn.addEventListener('click', () => { if (audio.paused) audio.play(); else audio.pause(); });
  audio.addEventListener('play', syncBtn); audio.addEventListener('pause', syncBtn);
  audio.addEventListener('timeupdate', () => { prog.style.width = (audio.currentTime % 30) / 30 * 100 + '%'; });
  // Big tap-to-play card: browsers block sound autoplay, so the first tap starts the song.
  const overlay = document.createElement('button'); overlay.id = 'song-overlay'; overlay.type = 'button';
  overlay.innerHTML = '<b>VEVO <em>DANCE</em></b><span>▶ Gan shoho dekho</span><small>30s loop · sound on</small>';
  document.body.appendChild(overlay);
  overlay.addEventListener('click', () => { overlay.classList.add('gone'); setTimeout(() => overlay.remove(), 400); audio.play(); });
  audio.addEventListener('play', () => { if (overlay.parentNode) { overlay.classList.add('gone'); setTimeout(() => overlay.remove(), 400); } });
  const toggleClean = (on) => { document.body.classList.toggle('clean', on === undefined ? !document.body.classList.contains('clean') : on); };
  cleanBtn.addEventListener('click', () => toggleClean(true));
  document.addEventListener('keydown', (e) => { if (e.key === 'h' || e.key === 'H') toggleClean(); });
  if (window.OPT && OPT.clean) toggleClean(true);
  // Seconds into the song while it plays, else null (silent loop).
  window.songTime = function () { return audio.paused ? null : (audio.currentTime % 30); };
})();
