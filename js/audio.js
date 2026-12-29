// Song component: 30-second VEVO audio (assets/vevo-30s.mp3), looped.
// The dance syncs to the audio clock while it plays.
(function () {
  var audio = new Audio('assets/vevo-30s.mp3?v=3');
  audio.loop = true;
  audio.preload = 'auto';
  audio.controls = true;
  audio.id = 'song-audio';

  var bar = document.createElement('div');
  bar.id = 'song-bar';
  bar.innerHTML =
    '<button id="song-toggle" type="button">▶ Gan chalao</button>' +
    '<span id="song-title">VEVO — Renu Debnath (30s)</span>';
  bar.appendChild(audio);
  document.body.appendChild(bar);

  var btn = bar.querySelector('#song-toggle');
  function syncBtn() {
    btn.textContent = audio.paused ? '▶ Gan chalao' : '⏸ Gan thamau';
  }
  btn.addEventListener('click', function () {
    if (audio.paused) audio.play(); else audio.pause();
  });
  audio.addEventListener('play', syncBtn);
  audio.addEventListener('pause', syncBtn);

  // Big tap-to-play overlay: browsers block sound autoplay,
  // so the first tap starts the song.
  var overlay = document.createElement('button');
  overlay.id = 'song-overlay';
  overlay.type = 'button';
  overlay.textContent = '▶ Gan shoho dekho';
  document.body.appendChild(overlay);
  overlay.addEventListener('click', function () {
    overlay.remove();
    audio.play();
  });
  audio.addEventListener('play', function () {
    if (overlay.parentNode) overlay.remove();
  });

  // Seconds into the song while it plays, else null (silent loop).
  window.songTime = function () {
    return audio.paused ? null : audio.currentTime % 30;
  };
})();
