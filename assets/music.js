(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const panel = $('#music'), trigger = $('#music-toggle'), box = $('.jukebox');
  const audio = $('#music-audio'), deck = $('#deck'), list = $('#songs');
  const status = $('#music-info'), warning = $('#music-warning'), picker = $('#local-music');
  const editable = picker && location.protocol === 'http:' && ['127.0.0.1','localhost'].includes(location.hostname);
  let tracks = JSON.parse($('#playlist').textContent), current = null, busy = false;
  const modes = $('#play-modes');
  let mode = 'order', previous = [], upcoming = [];
  try {
    const saved = localStorage.getItem('music.mode');
    const choice = Array.from(modes.querySelectorAll('input')).find(input => input.value === saved);
    if (choice) { choice.checked = true; mode = saved; }
  } catch {}

  function shuffled(names) {
    for (let i = names.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [names[i], names[j]] = [names[j], names[i]];
    }
    return names;
  }
  function resetShuffle() {
    previous = [];
    upcoming = mode === 'shuffle' && current
      ? shuffled(tracks.map(t => t.name).filter(name => name !== current)) : [];
  }
  modes.onchange = event => {
    mode = event.target.value;
    try { localStorage.setItem('music.mode', mode); } catch {}
    resetShuffle();
    highlight();
  };

  function show(open) {
    panel.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
  }
  trigger.onclick = () => show(panel.hidden);
  $('#music-close').onclick = () => { show(false); trigger.focus(); };
  document.addEventListener('click', event => { if (!event.composedPath().includes(box)) show(false); });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) { show(false); trigger.focus(); }
  });

  function highlight() {
    const playing = !audio.paused && !audio.ended;
    box.classList.toggle('streaming', playing);
    for (const row of list.children) {
      const active = row.track.name === current;
      row.classList.toggle('active', active);
      row.classList.toggle('playing', active && playing);
      row.firstChild.setAttribute('aria-label', (active && playing ? '暂停 ' : '播放 ') + row.track.title);
    }
    audio.loop = mode === 'one' || (mode !== 'order' && tracks.length === 1);
    $('#prev-track').disabled = tracks.length < 2 || (mode === 'shuffle' && !previous.length);
    $('#next-track').disabled = tracks.length < 2;
    const index = tracks.findIndex(track => track.name === current);
    $('#now-position').textContent = (index + 1) + ' / ' + tracks.length;
  }

  function render() {
    if (current && !tracks.some(track => track.name === current)) stop();
    if (picker) $('#music-empty').hidden = tracks.length > 0;
    modes.hidden = !tracks.length;
    list.replaceChildren();
    for (const track of tracks) {
      const row = document.createElement('div');
      row.className = 'song';
      row.track = track;
      const btn = document.createElement('button');
      btn.className = 'song-select';
      btn.title = track.title;
      const icon = document.createElement('span');
      icon.className = 'song-play';
      const title = document.createElement('b');
      title.textContent = track.title;
      const format = document.createElement('small');
      format.textContent = track.name.split('.').pop().toUpperCase();
      btn.append(icon, title, format);
      btn.onclick = () => {
        if (current !== track.name) selectTrack(track);
        else if (audio.paused) play();
        else audio.pause();
      };
      row.append(btn);
      if (editable) {
        const remove = document.createElement('button');
        remove.className = 'circle song-remove';
        remove.title = '移除 ' + track.title;
        remove.setAttribute('aria-label', remove.title);
        remove.append($('#music-close svg').cloneNode(true));
        remove.onclick = () => removeTrack(track);
        remove.disabled = busy;
        row.append(remove);
      }
      list.append(row);
    }
    highlight();
  }

  function stop() {
    current = null;
    resetShuffle();
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    deck.hidden = true;
    warning.textContent = '';
    $('#music-label').textContent = '听音乐';
    highlight();
  }
  function unavailable() {
    if (current) warning.textContent = '无法播放这首曲子，请检查音频格式或重新添加。';
    highlight();
  }
  function play() {
    warning.textContent = '';
    if (audio.error) audio.load();
    audio.play().catch(e => { if (e.name !== 'AbortError') unavailable(); });
  }
  function selectTrack(track, manual = true) {
    current = track.name;
    if (manual) resetShuffle();
    deck.hidden = false;
    $('#now-title').textContent = $('#music-label').textContent = track.title;
    audio.src = 'music/' + track.name;
    play();
    highlight();
    const row = list.querySelector('.active');
    if (row && !panel.hidden) row.scrollIntoView({block:'nearest'});
    panel.scrollTop = 0;
  }
  function step(delta) {
    const i = tracks.findIndex(track => track.name === current);
    if (i < 0 || tracks.length < 2) return;
    if (mode !== 'shuffle') {
      selectTrack(tracks[(i + delta + tracks.length) % tracks.length], false);
      return;
    }
    let name;
    if (delta < 0) {
      if (!previous.length) return;
      upcoming.unshift(current);
      name = previous.pop();
    } else {
      if (!upcoming.length) {
        upcoming = shuffled(tracks.map(t => t.name));
        // Avoid hearing the last song of a round twice at the boundary.
        if (upcoming[0] === current) [upcoming[0], upcoming[1]] = [upcoming[1], upcoming[0]];
      }
      previous.push(current);
      if (previous.length > tracks.length * 2) previous.shift();
      name = upcoming.shift();
    }
    selectTrack(tracks.find(track => track.name === name), false);
  }
  $('#stop-track').onclick = stop;
  $('#prev-track').onclick = () => step(-1);
  $('#next-track').onclick = () => step(1);
  audio.onplay = audio.onpause = highlight;
  audio.onerror = unavailable;
  audio.onended = () => {
    if (!current) return;
    if (mode === 'order' && current === tracks[tracks.length - 1].name) highlight();
    else if (audio.loop) play();
    else step(1);
  };
  try { audio.volume = Math.min(1, Math.max(0, Number(localStorage.getItem('music.volume') ?? '.55'))); } catch {}
  audio.onvolumechange = () => { try { localStorage.setItem('music.volume', String(audio.volume)); } catch {} };

  function setBusy(value) {
    busy = value;
    for (const button of panel.querySelectorAll('.import, .song-remove')) button.disabled = value;
  }
  async function update(action, params, body) {
    const response = await fetch('api/playlist/' + action + '?' + new URLSearchParams(params), {
      method:'POST', headers:{'X-Blog-Writer':'1'}, body
    }).catch(() => { throw Error('请检查本机预览服务是否运行'); });
    const result = await response.json().catch(() => { throw Error('请重新启动本机预览服务'); });
    if (!response.ok) throw Error(result.error || '歌单保存失败');
    if (mode === 'shuffle' && current) {
      const active = new Set(result.tracks.map(t => t.name));
      const known = new Set(tracks.map(t => t.name));
      previous = previous.filter(name => active.has(name));
      upcoming = upcoming.filter(name => active.has(name));
      for (const name of active) {
        if (!known.has(name)) upcoming.splice(Math.floor(Math.random() * (upcoming.length + 1)), 0, name);
      }
    }
    tracks = result.tracks;
    render();
    document.dispatchEvent(new Event('blog:changed'));
    return result;
  }
  async function removeTrack(track) {
    if (busy || !confirm('从歌单移除《' + track.title + '》？电脑上的原文件会保留。')) return;
    setBusy(true);
    status.textContent = '正在移除…';
    try {
      if (current === track.name) stop();
      await update('remove', {name:track.name});
      status.textContent = '';
    } catch (e) { status.textContent = e.message; }
    finally { setBusy(false); }
  }
  async function addTracks(files) {
    if (busy || !files.length) return;
    setBusy(true);
    let duplicates = 0, added = 0;
    const errors = [];
    try {
      for (const [i, file] of files.entries()) {
        status.textContent = '正在添加 ' + (i + 1) + ' / ' + files.length + ' · ' + file.name;
        const ext = file.name.match(/\.[^.]+$/)?.[0] || '';
        const title = file.name.slice(0, file.name.length - ext.length);
        try {
          const result = await update('add', {ext, title}, file);
          if (result.duplicate) duplicates++;
          else added++;
        } catch (e) { errors.push(file.name + ' · ' + e.message); }
      }
      if (added) list.scrollTop = list.scrollHeight;
      status.textContent = [
        added ? '已添加 ' + added + ' 首' : '',
        duplicates ? '已跳过 ' + duplicates + ' 首重复曲目' : '',
        ...errors
      ].filter(Boolean).join('　');
    } finally { setBusy(false); }
  }

  if (editable) {
    $('.import').hidden = false;
    $('.import').onclick = () => picker.click();
    picker.onchange = () => {
      const files = Array.from(picker.files);
      picker.value = '';
      addTracks(files);
    };
  } else if (picker) {
    $('#music-empty p').textContent = '双击「预览博客.cmd」启动本机服务，即可添加音乐。';
  }
  render();
})();
