(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  let homeTitle;
  function read(key) {
    try { return localStorage.getItem('reading.' + key); } catch { return null; }
  }
  function write(key, value) {
    try { localStorage.setItem('reading.' + key, value); } catch {}
  }
  let timer;
  function toast(message) {
    const box = $('#toast');
    box.textContent = message;
    box.classList.add('visible');
    clearTimeout(timer);
    timer = setTimeout(() => box.classList.remove('visible'), 1900);
  }
  const theme = $('#theme');
  function setTheme(dark) {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    theme.title = dark ? '切换到浅色模式' : '切换到深色模式';
    theme.setAttribute('aria-label', theme.title);
  }
  theme.onclick = () => {
    setTheme(document.documentElement.dataset.theme !== 'dark');
    write('theme', document.documentElement.dataset.theme);
  };
  $('#top-link').onclick = event => {
    event.preventDefault();
    window.scrollTo(0, 0);
    $('.logo').focus({preventScroll: true});
  };

  window.addEventListener('storage', e => {
    if (e.key === 'reading.theme' && !document.body.classList.contains('writing')) setTheme(e.newValue === 'dark');
  });

  // Keep old article-list links working, including category filters.
  function route() {
    const [name, ...rest] = location.hash.slice(1).split('/');
    const view = name === 'articles' || name === 'archive' ? 'articles' : 'home';
    let category = '';
    try { category = decodeURIComponent(rest.join('/')); } catch {}
    if (!all('.filters button').some(b => b.dataset.category === category)) category = '';
    return { view, category };
  }
  function render() {
    const {view, category} = route();
    document.body.dataset.view = view;
    const articles = view === 'articles';
    document.title = articles ? homeTitle.replace(/^首页/, '文章') : homeTitle;
    $('#heading').textContent = articles ? '文章' : '最新文章';
    all('[data-route]').forEach(a => {
      if (a.dataset.route === view) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    });
    $('#front').hidden = view !== 'home';
    all('.filters button').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.category === category));
    });
    $('#cards').hidden = articles;
    $('#timeline').hidden = !articles;
    const entries = all(articles ? '.entry' : '.card');
    entries.forEach(entry => { entry.hidden = !!category && entry.dataset.category !== category; });
    if (articles) {
      let year;
      for (const node of $('#timeline').children) {
        if (node.tagName === 'H3') {
          year = node;
          year.hidden = true;
        } else if (!node.hidden) year.hidden = false;
      }
    }
    $('.empty').hidden = entries.some(entry => !entry.hidden);
    $('.empty p').textContent = category ? '这个分类下暂时没有文章。' : '还没有文章。';
    $('.empty a').href = category ? '#' + view : '#home';
    $('.empty a').textContent = category ? '查看全部分类' : '回到首页';
    $('.empty a').hidden = !category && view === 'home';
  }
  function initIndex() {
    all('.filters button').forEach(button => {
      button.onclick = () => {
        const category = button.dataset.category;
        const hash = '#' + route().view + (category ? '/' + encodeURIComponent(category) : '');
        if (location.protocol === 'file:') location.hash = hash;
        else navigate(new URL(hash, active));
      };
    });
    render();
    if (local) window.mountFeatured(() => { if (isIndex(active)) return navigate(active, false, true); });
  }

  function initCarousel() {
    const hero = $('#featured');
    if (!hero || !$('.pager')) return;
    const slides = all('.slide'), dots = all('.indicators i');
    let current = 0, start;
    const step = delta => {
      current = (current + delta + slides.length) % slides.length;
      slides.forEach((item, i) => {
        item.hidden = current !== i;
        dots[i].classList.toggle('on',current === i);
      });
    };
    all('[data-step]').forEach(button => button.onclick = () => step(Number(button.dataset.step)));
    hero.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        step(event.key === 'ArrowLeft' ? -1 : 1);
        if (event.target.matches('.slide')) slides[current].focus();
      }
    });
    hero.addEventListener('touchstart', e => { start = e.touches.length === 1 ? e.touches[0] : null; }, {passive:true});
    hero.addEventListener('touchend', e => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.clientX;
      const dy = e.changedTouches[0].clientY - start.clientY;
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) step(dx < 0 ? 1 : -1);
      start = null;
    }, {passive:true});
  }

  const finder = $('#finder'), input = $('input', finder), results = $('#results');
  function search() {
    const query = input.value.trim().toLowerCase();
    const posts = window.blogPosts;
    const matches = posts.filter(p => [p.title, p.work && '《' + p.work + '》', p.category, p.summary, p.plain]
      .some(text => text && text.toLowerCase().includes(query)));
    $('.search-caption').textContent = !query ? '全部文章 · ' + posts.length
      : matches.length ? '找到 ' + matches.length + ' 篇文章' : '没有匹配的文章，试试其他关键词。';
    results.replaceChildren();
    matches.forEach(p => {
      const a = document.createElement('a'), title = document.createElement('b'), excerpt = document.createElement('p');
      a.href = p.url;
      a.className = 'result';
      title.textContent = p.title;
      const i = p.plain.toLowerCase().indexOf(query);
      const snippet = query && i >= 0 && !p.summary.toLowerCase().includes(query)
        ? (i > 10 ? '…' : '') + p.plain.slice(Math.max(0, i-10),i+48) : p.summary;
      excerpt.textContent = [p.category, p.work && '《' + p.work + '》', snippet].filter(Boolean).join(' · ');
      a.append(title,excerpt);
      results.append(a);
    });
  }
  $('#search').onclick = () => {
    input.value = '';
    search();
    finder.showModal();
    input.focus();
  };
  finder.addEventListener('click', e => {
    if (e.target !== finder) return;
    const r = finder.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) finder.close();
  });
  finder.addEventListener('click', e => { if (e.target.closest('.result')) finder.close(); });
  input.addEventListener('input', search);
  input.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Escape') { e.preventDefault(); finder.close(); }
    if (e.key === 'Enter') {
      e.preventDefault();
      $('.result')?.click();
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); $('.result')?.focus(); }
  });
  results.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); e.target.nextElementSibling?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); (e.target.previousElementSibling || input).focus(); }
  });
  window.addEventListener('keydown', e => {
    if (document.body.classList.contains('writing') || $('dialog[open]') || e.isComposing) return;
    if ((e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key === 'k')) && !finder.open) {
      e.preventDefault();
      $('#search').click();
    }
  });

  function initPost(restoredScroll) {
    const prose = $('.prose');
    const toc = $('.reader-toc');
    const headings = all('h1,h2,h3,h4,h5,h6', prose);
    const links = [];
    for (const [index, heading] of headings.entries()) {
      const label = heading.cloneNode(true);
      all('.spoiler', label).forEach(span => span.textContent = '［剧透］');
      if (!label.textContent.trim()) continue;
      heading.id ||= 'section-' + (index + 1);
      const link = document.createElement('a');
      link.href = '#' + encodeURIComponent(heading.id);
      link.textContent = label.textContent.trim();
      link.style.setProperty('--depth', Math.max(0, Math.min(3, Number(heading.tagName[1]) - 2)));
      $('nav', toc).append(link);
      links.push({link, heading});
    }
    toc.hidden = !links.length;
    toc.open = matchMedia('(min-width: 1200px)').matches;
    all('.spoiler').forEach(span => {
      span.tabIndex = 0;
      span.title = '点击显示剧透';
      span.setAttribute('role','button');
      span.setAttribute('aria-label', span.title);
      span.onclick = e => {
        e.preventDefault();
        const shown = span.classList.toggle('revealed');
        span.title = shown ? '点击隐藏剧透' : '点击显示剧透';
        span.setAttribute('aria-label', shown ? span.textContent + '，点击隐藏剧透' : span.title);
      };
      span.onkeydown = e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); span.click(); }
      };
    });
    const sizes = ['','20px','22px','16px'];
    let size = Math.max(0, sizes.indexOf(read('font')));
    const resize = () => $('.prose').style.setProperty('--read-size', sizes[size]);
    resize();
    $('#font').onclick = () => {
      size = (size+1) % sizes.length;
      write('font', sizes[size]);
      resize();
      toast(size ? '正文字号 ' + sizes[size] : '默认字号');
    };
    const progress = $('#progress'), resume = $('.resume-reading');
    const key = 'position.' + $('main').dataset.readingSlug;
    const remembered = Number(read(key));
    const start = () => prose.getBoundingClientRect().top + scrollY;
    const end = () => Math.max(start(), prose.getBoundingClientRect().bottom + scrollY - innerHeight * .75);
    let canSave = false, waiting = false, frame;
    function dismiss() {
      resume.hidden = true;
      waiting = false;
    }
    if (!location.hash && !restoredScroll && remembered > .01 && remembered < .98) {
      resume.hidden = false;
      waiting = true;
      $('span', resume).textContent = '上次读到 ' + Math.round(remembered * 100) + '%';
      $('.resume-start').onclick = () => { dismiss(); write(key, ''); };
      $('.resume-continue').onclick = () => {
        dismiss();
        window.scrollTo(0, start() + (end() - start()) * remembered);
      };
    }
    const measure = () => {
      const first = start(), last = end();
      const fraction = last > first ? (scrollY - first) / (last - first) : Number(scrollY + innerHeight >= last);
      progress.style.width = Math.max(0, Math.min(100, fraction * 100)) + '%';
      let section;
      for (const entry of links) {
        if (entry.heading.getBoundingClientRect().top > 110) break;
        section = entry;
      }
      for (const entry of links) {
        if (entry === section) entry.link.setAttribute('aria-current','location');
        else entry.link.removeAttribute('aria-current');
      }
    };
    const savePosition = () => {
      if (!canSave || waiting) return;
      const first = start(), length = end() - first;
      const fraction = length > 0 ? (scrollY - first) / length : 0;
      if (scrollY >= first) write(key, fraction > .01 && fraction < .98 ? String(fraction) : '');
    };
    function scroll() {
      if (scrollY >= start()) {
        canSave = true;
        if (waiting) dismiss();
      }
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { measure(); savePosition(); });
    }
    const jump = hash => {
      let id;
      try { id = decodeURIComponent(hash.slice(1)); } catch { return; }
      const target = id && document.getElementById(id);
      if (target && prose.contains(target)) target.scrollIntoView({block:'start'});
    };
    const observer = new ResizeObserver(measure);
    observer.observe(prose);
    measure();
    window.addEventListener('scroll', scroll, {passive:true});
    window.addEventListener('pagehide', savePosition);
    toc.addEventListener('click', event => {
      if (event.target.closest('a') && !matchMedia('(min-width: 1200px)').matches) toc.open = false;
    });
    all('pre').forEach(pre => {
      const code = pre.textContent;
      const copy = document.createElement('button');
      copy.textContent = '复制';
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(code);
          toast('已复制到剪贴板');
        } catch {
          const selection = window.getSelection();
          selection.selectAllChildren($('code', pre) || pre);
          toast('已选中代码，请手动复制');
        }
      };
      pre.append(copy);
    });
    return {jump, destroy() {
      savePosition();
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('scroll', scroll);
      window.removeEventListener('pagehide', savePosition);
    }};
  }

  // Keep the header (including the live audio element) mounted across page changes.
  const page = $('#page'), editorStyle = $('#writer-css');
  const local = editorStyle && location.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(location.hostname);
  const root = new URL('./', location.href);
  const isIndex = url => url.pathname === root.pathname || url.pathname === root.pathname + 'index.html';
  const isWriter = url => local && url.pathname === root.pathname + 'write';
  const isManager = url => local && url.pathname === root.pathname + 'manage';
  const isPost = url => url.pathname.startsWith(root.pathname) && /^post-[^/]+\.html$/.test(url.pathname.slice(root.pathname.length));
  let active = new URL(location.href), view, navigation = 0, staleIndex = false, writerScript;
  let backToList = !!history.state?.fromIndex;
  document.addEventListener('blog:changed', () => { staleIndex = true; });

  function loadScript(path) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = path;
      script.onload = () => { script.remove(); resolve(); };
      script.onerror = () => { script.remove(); reject(Error('无法载入页面脚本')); };
      document.head.append(script);
    });
  }
  function loadWriter() {
    if (!writerScript) writerScript = loadScript('writer.js').catch(err => { writerScript = null; throw err; });
    return writerScript;
  }
  function updateURL(value) {
    const url = new URL(value, root);
    if (active.href === location.href) history.replaceState(history.state, '', url);
    active = url;
  }
  function mount(kind, restoredScroll = 0) {
    const writing = kind === 'write';
    document.body.dataset.page = kind;
    document.body.classList.toggle('writing', writing);
    if (editorStyle) editorStyle.media = writing ? 'all' : 'not all';
    setTheme(!writing && read('theme') === 'dark');
    if (local) all('.write-link, .edit-post, .manage-link').forEach(a => a.hidden = false);
    const manager = $('.site-head .manage-link');
    if (kind === 'manage') manager.setAttribute('aria-current','page');
    else manager?.removeAttribute('aria-current');
    all('[data-route]').forEach(a => a.removeAttribute('aria-current'));
    if (writing) {
      view = window.mountWriter({navigate, updateURL, indexChanged: () => document.dispatchEvent(new Event('blog:changed'))});
    } else if (kind === 'manage') {
      view = window.mountArticleManager();
    } else if (kind === 'post') {
      view = initPost(restoredScroll);
    } else {
      homeTitle = document.title;
      initIndex();
      initCarousel();
    }
  }

  async function navigate(value, restoring = false, reload = false) {
    const url = new URL(value, root);
    const id = ++navigation;
    const restoreY = restoring ? history.state?.y || 0 : 0;
    const fromIndex = restoring ? !!history.state?.fromIndex : isIndex(active);
    const reuseIndex = !reload && isIndex(url) && isIndex(active);
    try {
      let doc;
      if (!reuseIndex) {
        const response = await fetch(url, {cache:'no-store'});
        if (!response.ok) throw Error('页面无法打开，请检查本机服务或文章是否已撤回。');
        doc = new DOMParser().parseFromString(await response.text(), 'text/html');
        const expected = isWriter(url) ? 'write' : isManager(url) ? 'manage' : isIndex(url) ? 'index' : 'post';
        if (!doc.querySelector('#page') || doc.body.dataset.page !== expected) throw Error('页面内容不完整，请刷新重试。');
        if (expected === 'write') await loadWriter();
        if (staleIndex && expected !== 'write') {
          await loadScript('assets/index.js');
          staleIndex = false;
        }
      }
      if (id !== navigation) return;
      if (view?.canLeave && !await view.canLeave()) {
        if (restoring && id === navigation) history.pushState({}, '', active);
        return;
      }
      if (id !== navigation) return;
      if (!restoring) {
        history.replaceState({...history.state, y:scrollY}, '', active);
        if (url.href !== active.href) history.pushState({fromIndex}, '', url);
      }
      active = url;
      backToList = fromIndex;
      finder.close();
      if ($('#music:not([hidden])')) $('#music-close').click();
      if (reuseIndex) render();
      else {
        view?.destroy();
        view = null;
        clearTimeout(timer);
        $('#toast').classList.remove('visible');
        page.replaceChildren(...doc.querySelector('#page').childNodes);
        document.title = doc.title;
        $('meta[name=description]')?.remove();
        const meta = doc.querySelector('meta[name=description]');
        if (meta) document.head.append(meta);
        mount(doc.body.dataset.page, restoreY);
        const main = $('main');
        main.tabIndex = -1;
        main.focus({preventScroll:true});
      }
      if (!reuseIndex || restoring || !url.hash.includes('/')) window.scrollTo(0, restoreY);
      if (isPost(url) && url.hash) view?.jump(url.hash);
    } catch (error) {
      if (id !== navigation) return;
      if (restoring) history.pushState({}, '', active);
      toast(error.message || '页面载入失败，请重试。');
    }
  }

  if (location.protocol === 'http:' || location.protocol === 'https:') {
    history.scrollRestoration = 'manual';
    document.addEventListener('click', event => {
      const link = event.target.closest('a[href]');
      if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.altKey ||
          event.shiftKey || link.hasAttribute('download') || link.target && link.target !== '_self') return;
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin || !(isIndex(url) || isPost(url) || isWriter(url) || isManager(url))) return;
      if (url.hash && isPost(url) && url.pathname === active.pathname) {
        event.preventDefault();
        if (url.href !== active.href) {
          history.replaceState({...history.state, y:0}, '', url);
          active = url;
        }
        view?.jump(url.hash);
        return;
      }
      event.preventDefault();
      if (link.classList.contains('return') && backToList && history.length > 1) history.back();
      else navigate(url);
    });
    window.addEventListener('popstate', () => {
      if (isPost(active) && active.pathname === location.pathname) {
        active = new URL(location.href);
        navigation++;
        if (location.hash) view?.jump(location.hash);
        else window.scrollTo(0, history.state?.y || 0);
      } else if (active.href !== location.href) navigate(location.href, true);
      else navigation++; // Cancel the pending page change on a rapid Back/Forward.
    });
  } else {
    window.addEventListener('hashchange', () => { if ($('#feed')) render(); });
  }

  if (document.body.dataset.page === 'write') {
    loadWriter().then(() => {
      if (document.body.dataset.page === 'write' && !view) mount('write');
    }).catch(err => toast(err.message));
  } else {
    mount(document.body.dataset.page);
    if (location.hash) view?.jump(location.hash);
  }
})();
