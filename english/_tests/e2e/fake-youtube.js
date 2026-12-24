/* The simulated YouTube IFrame API (runs in the page), shared by the specs */
export const FAKE_YT = `
(() => {
  const S = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 };
  window.__yt = { created: [], calls: [] };
  class Player {
    constructor(el, opts) {
      this.opts = opts; this.t = (opts.playerVars && opts.playerVars.start) || 0; this.state = S.UNSTARTED; this.rate = 1; this.timer = 0;
      const frame = document.createElement('div');
      frame.setAttribute('data-testid', 'yt-fake-iframe');
      frame.setAttribute('data-host', opts.host || '');
      frame.textContent = 'simulated YouTube player';
      frame.style.cssText = 'color:#fff;background:#111;';
      el.replaceWith(frame);
      this.frame = frame;
      window.__yt.created.push({ host: opts.host, videoId: opts.videoId, playerVars: opts.playerVars });
      window.__yt.player = this;
      setTimeout(() => {
        opts.events.onReady({ target: this });
        if (/^NOEMBED/.test(opts.videoId)) { opts.events.onError({ target: this, data: 150 }); }
      }, 30);
    }
    set(st) { this.state = st; this.opts.events.onStateChange({ target: this, data: st }); }
    playVideo() {
      window.__yt.calls.push(['playVideo', this.t]);
      if (this.state === S.PLAYING) { return; }
      const speed = window.__ytSpeed || 1;
      this.timer = setInterval(() => {
        this.t += 0.05 * this.rate * speed;
        if (this.t >= window.__ytDuration) { this.t = window.__ytDuration; clearInterval(this.timer); this.set(S.ENDED); }
      }, 50);
      this.set(S.PLAYING);
    }
    pauseVideo() { window.__yt.calls.push(['pauseVideo', this.t]); clearInterval(this.timer); if (this.state === S.PLAYING) { this.set(S.PAUSED); } }
    seekTo(s) { window.__yt.calls.push(['seekTo', s]); this.t = s; }
    getCurrentTime() { return this.t; }
    getPlayerState() { return this.state; }
    getAvailablePlaybackRates() { return [0.75, 1, 1.25]; }
    setPlaybackRate(r) { window.__yt.calls.push(['setPlaybackRate', r]); this.rate = r; }
    destroy() { window.__yt.calls.push(['destroy']); clearInterval(this.timer); this.frame.remove(); }
  }
  window.YT = { Player, PlayerState: S };
  if (typeof window.onYouTubeIframeAPIReady === 'function') { window.onYouTubeIframeAPIReady(); }
})();`;
