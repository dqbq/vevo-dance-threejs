// Song component: streams "VEVO by Renu Debnath" from the original
// YouTube upload (no MP3 hosted in this repo). The dance syncs to the
// player's clock; the first 30 seconds loop to match the choreography.
(function () {
  var VIDEO_ID = 'K8AedbtCcuA';
  var player = null;
  var ready = false;

  var bar = document.createElement('div');
  bar.id = 'song-bar';
  bar.innerHTML =
    '<button id="song-toggle" type="button" disabled>⏳ Gan load hocche…</button>' +
    '<span id="song-title">VEVO — Renu Debnath</span>' +
    '<div id="song-player"></div>';
  document.body.appendChild(bar);

  var btn = bar.querySelector('#song-toggle');
  var overlay = document.createElement('button');
  overlay.id = 'song-overlay';
  overlay.type = 'button';
  overlay.textContent = '▶ Gan shoho dekho';
  document.body.appendChild(overlay);
  overlay.addEventListener('click', function () {
    if (!ready) { overlay.textContent = '⏳ Gan load hocche…'; return; }
    overlay.remove();
    btn.click();
  });
  btn.addEventListener('click', function () {
    if (!ready) return;
    player.unMute();
    player.setVolume(100);
    if (player.getPlayerState() === YT.PlayerState.PLAYING) {
      player.pauseVideo();
      btn.textContent = '▶ Gan chalao';
    } else {
      player.playVideo();
      btn.textContent = '⏸ Gan thamau';
    }
  });

  window.onYouTubeIframeAPIReady = function () {
    player = new YT.Player('song-player', {
      width: '160',
      height: '90',
      videoId: VIDEO_ID,
      playerVars: { start: 0, rel: 0, playsinline: 1 },
      events: {
        onReady: function () {
          ready = true;
          btn.disabled = false;
          btn.textContent = '▶ Gan chalao';
        },
        onStateChange: function (e) {
          if (e.data === YT.PlayerState.ENDED) {
            player.seekTo(0, true);
            player.playVideo();
          }
        }
      }
    });
  };

  var tag = document.createElement('script');
  tag.src = 'https://www.youtube.com/iframe_api';
  document.head.appendChild(tag);

  // Seconds into the song while it plays, else null (silent loop).
  // Past 30s, restart the song so the beat sync stays exact.
  window.songTime = function () {
    if (!ready || player.getPlayerState() !== YT.PlayerState.PLAYING) return null;
    var t = player.getCurrentTime();
    if (t >= 30) {
      player.seekTo(0, true);
      return 0;
    }
    return t;
  };
})();
