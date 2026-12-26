/* 画面の操作。スクロールの位置から場面を決め、同じ位置なら同じ画になる。 */
{
  const $ = s => document.querySelector(s),
    $$ = s => [...document.querySelectorAll(s)],
    root = document.documentElement,
    D = self.DATA;
  const nf = n => n.toLocaleString('ja-JP'),
    esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  /* ---------- 平らな部分の図 ---------- */
  const MK = [
    ['頼む', '#37d9cb'],
    ['聞く・確かめる', '#8fb7ff'],
    ['進める・決める', '#ffae3b'],
    ['直す', '#ff7f8a'],
    ['渡す・その他', '#8297aa'],
  ];
  $('#mk').innerHTML = MK.map(k => `<span><i style="background:${k[1]}"></i>${k[0]}</span>`).join('');
  $('#mix').innerHTML = [
    ['ChatGPT 2023〜25年', 72.1, 11.4, 1.9, 13, 1.6],
    ['Claude Code 2026年', 33.4, 15.4, 28.1, 13.9, 9.2],
    ['ChatGPT・Codex 2026年', 36.1, 25.48, 27.3, 4.5, 6.6],
    ['常駐のAI（Claude側）', 30.6, 8.1, 44.5, 6.4, 10.4],
    ['常駐のAI（ChatGPT側）', 17.4, 23, 51.6, 6.2, 1.9],
  ]
    .map(
      ([n, ...v]) =>
        `<div class="mx" role="img" aria-label="${n}：${v.map((x, i) => MK[i][0] + Math.round(x) + '%').join('、')}"><span>${n}</span><div>${v.map((x, i) => `<b style="flex:${x} 0 0;background:${MK[i][1]}" title="${MK[i][0]} ${Math.round(x)}%">${x >= 8 ? Math.round(x) + '%' : ''}</b>`).join('')}</div></div>`,
    )
    .join('');
  $('#kinds').innerHTML = [
    ['先へ進める合図', 173, 67, '「進めて」「お願いします」だけの返事と、「マージ（変更の取り込み）まで」の念押し。'],
    ['根本原因と再発防止', 116, 13, '不具合のたびに、「根本原因」と「再発防止」の両方を書き足した指示。'],
    ['報告の聞き直し', 6, 76, 'AIの報告を「わかりやすく解説して」と、もう一度説明してもらった指示。'],
    ['一斉配布', 208, 86, '12字以上の同じ文を、24時間以内に2つ以上のチャットへ貼った指示。'],
    ['調査と議論の前置き', 114, 11, '「詳細にリサーチ」「最新情報」「専門チームで議論」などを重ねた書き出し。'],
  ]
    .map(
      ([n, c, g, t]) =>
        `<div class="kd"><h3>${n}</h3><p>${t}</p><div role="img" aria-label="Claude Code ${c}件、ChatGPT・Codex ${g}件"><span style="width:${(c / 294) * 50}%;background:var(--teal)"></span><span style="width:${(g / 294) * 50}%;background:var(--amb)"></span><em>${c} ＋ ${g} ＝ ${c + g}件</em></div></div>`,
    )
    .join('');
  $('#rules').innerHTML = [
    ['「できない」と言う前に、3つ確かめる', '過去にできた記録、実際に試した結果、公式の文書。この3つを見てから言う。'],
    ['不具合を知らせたら、再発防止まで続ける', '原因、修正、同じ原因の箇所、再発防止まで、頼まれなくても進む。'],
    [
      '一斉配布を、1回の指示にする',
      'いちばん高い塔への答え。同じ文を、いくつものリポジトリへ人が貼って回らなくてよいようにする。',
    ],
    ['前置きを、名前のある手順にする', '調べて、議論して、採否を決める流れに名前を付け、毎回書かずに呼び出す。'],
    ['報告の先頭を、読めば判断できる形にする', '「残っていること」と「決めてほしいこと」を、必ず書く行に入れる。'],
    ['続く許可を、範囲と期限つきで1か所に残す', '39の門への答え。決めたのは残し方までで、一覧の中身はこれから書く。'],
    ['定期実行の失敗も、不具合として扱う', '止まったときも、2回続けて成果がないときも、言われる前に原因を調べる。'],
    ['条件を変えて通したら、先にそう書く', '「できた」の前に、変えた条件と変えていない条件を書く。'],
  ]
    .map(([a, b]) => `<li><h3>${a}</h3><p>${b}</p></li>`)
    .join('');

  /* ---------- 3D ---------- */
  const canvas = $('#gl'),
    coarse = matchMedia('(pointer:coarse)').matches,
    small = Math.min(innerWidth, innerHeight) < 600;
  let W = null;
  const fallback = () => {
    root.classList.add('nogl');
    W = null;
  };
  function boot() {
    const o = { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' };
    const gl = canvas.getContext('webgl2', o) || canvas.getContext('webgl', o);
    if (!gl) throw Error('webgl');
    W = createWorld(gl, D, { low: coarse || small });
  }
  if (!root.classList.contains('nogl'))
    try {
      boot();
    } catch (e) {
      console.warn(e);
      fallback();
    }
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    W = null;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    try {
      boot();
      dirty = true;
    } catch (e) {
      fallback();
    }
  });

  const S = [...$$('.sc'), $('#try')],
    NAMES = [
      '問い',
      '時の渦',
      '4件に1件',
      '5つの塔',
      '聞き直し',
      '39の門',
      'できないの壁',
      '進めての減少',
      '報告の4行',
      '帰り道',
      '自分で確かめる',
    ];
  const UNIT = [
    '1つの光が、指示1件',
    '1つの光が、指示1件',
    '1つの光が、指示1件',
    '塔の1段が、指示10件',
    '床の1枚が指示1件、柱が聞き直し',
    '門の1つが、1回（淡い色は常駐のAI）',
    '玉の1つが、1つの場面（うち5件は常駐のAI。並び順は演出）',
    '床の1枚が指示1件、柱と線が「進めて」',
    '3,344件を文字に見立てた模式図',
    '光っているのが、聞き直しの76件',
    '1つの光が、指示1件',
  ];
  $('#dots').innerHTML = NAMES.map((n, i) => `<a href="#${S[i].id}"><span>${n}</span></a>`).join('');
  const dots = $$('#dots a');
  const TY = ['個別の指示', '先へ進める合図', '根本原因と再発防止', '一斉配布', '調査と議論の前置き', '報告の聞き直し'];
  $('#fk').innerHTML += TY.map((t, i) => `<option value="${i}">${t}</option>`).join('');
  $('#fm').innerHTML += [3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(m => `<option value="${m}">${m}月</option>`).join('');

  let still = matchMedia('(prefers-reduced-motion:reduce)').matches,
    dirty = true,
    pos = scrollY,
    vel = 0,
    r = 0,
    rt = null,
    scale = 1,
    last = 0,
    slow = 0,
    geo = [],
    tops = null,
    curS = -1;
  try {
    const v = localStorage.getItem('lights-still');
    if (v !== null) still = v === '1';
  } catch (e) {}
  const ex = {
    from: 0,
    to: 0,
    q: 1,
    yaw: 0.5,
    pitch: 0,
    zoom: 1,
    mask: new Float32Array(3344).fill(1),
    maskV: 0,
    pick: D.tracked,
  };
  let goal = new Float32Array(3344).fill(1),
    touched = false,
    hits = [];
  const measure = () => {
    const vh = innerHeight;
    geo = S.map(e => {
      const t = e.offsetTop;
      return { t, h: e.offsetHeight, hold: Math.max(1, e.offsetHeight - vh) };
    });
    // 文章を上に置く場面（4、6、7）は、文章の下端と数字の札の高さを3Dの側へ渡す
    tops = S.map((e, i) => {
      if (i !== 4 && i !== 6 && i !== 7) return 0;
      const tx = e.querySelector('.tx');
      return (tx.offsetTop + tx.offsetHeight + (i === 7 ? 84 : 54)) / vh;
    });
    dirty = true;
  };
  function locate(y) {
    const vh = innerHeight;
    let i = 0;
    while (i < geo.length - 1 && y >= geo[i + 1].t) i++;
    const g = geo[i];
    return i === geo.length - 1
      ? { scene: i, u: 0, q: 0 }
      : { scene: i, u: Math.min(1, (y - g.t) / g.hold / 0.86), q: Math.max(0, Math.min(1, (y - g.t - g.hold) / vh)) };
  }

  /* ---------- 文字を3Dの位置に置く ---------- */
  const box = $('#labels'),
    els = new Map();
  function putLabels(list, w, h) {
    const seen = new Set(),
      put = [];
    for (const l of list) {
      if (l.a < 0.01) continue;
      seen.add(l.id);
      let e = els.get(l.id);
      if (!e) {
        e = document.createElement('div');
        box.append(e);
        els.set(l.id, e);
      }
      if (e._t !== l.t) {
        e.innerHTML = l.t;
        e._t = l.t;
      }
      if (e._c !== l.cls) {
        e.className = l.cls;
        e._c = l.cls;
        e._w = 0;
      }
      if (!e._w) {
        e._w = e.offsetWidth;
        e._h = e.offsetHeight;
      }
      const up = /\bup\b/.test(l.cls),
        rep = /\brep\b/.test(l.cls),
        rt = /\bright\b/.test(l.cls);
      let x = l.x * w - (rep ? 0 : rt ? 0 : e._w / 2),
        y = l.y * h - (up || rep ? e._h : rt ? e._h / 2 : 0);
      if (/\bleft\b/.test(l.cls)) {
        x = l.x * w - e._w;
        y = l.y * h - e._h / 2;
      }
      x = Math.max(8, Math.min(w - e._w - 8, x));
      if (l.id === 'tr') y = Math.max(h <= 560 ? 56 : 66, y);
      let a = l.a;
      if (
        /\bmon\b|\bme\b/.test(l.cls) &&
        put.some(b => x < b[0] + b[2] + 3 && b[0] < x + e._w + 3 && y < b[1] + b[3] && b[1] < y + e._h)
      )
        a = 0;
      else put.push([x, y, e._w, e._h]);
      e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      e.style.opacity = a.toFixed(3);
    }
    for (const [k, e] of els)
      if (!seen.has(k)) {
        e.remove();
        els.delete(k);
      }
  }

  /* ---------- 毎コマ ---------- */
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (!W || document.hidden) return;
    const end = geo[geo.length - 1],
      y = scrollY;
    if (y > end.t + end.h) return;
    const p0 = pos;
    pos = still ? y : pos + (y - pos) * (1 - Math.exp(-dt * 7));
    if (Math.abs(y - pos) < 0.3) pos = y;
    vel += (Math.abs(pos - p0) / dt / innerHeight - vel) * 0.2;
    let st = locate(pos);
    if (still) {
      if (st.q > 0.5) st = { scene: st.scene + 1, u: 0, q: 0 };
      st.q = 0;
      st.u = W.READ[st.scene];
    }
    const goalR = rt !== null ? rt : (st.scene === 8 && (st.u > 0.5 || st.q > 0)) || st.scene > 8 ? 1 : 0;
    if (r !== goalR) {
      r = still ? goalR : goalR > r ? Math.min(1, r + dt / 1.1) : Math.max(0, r - dt / 1.1);
      dirty = true;
    }
    if (ex.q < 1) {
      ex.q = still ? 1 : Math.min(1, ex.q + dt / 2.1);
      if (ex.q >= 1) ex.from = ex.to;
      dirty = true;
    }
    let ch = false;
    for (let i = 0; i < 3344; i++) {
      const g = goal[i],
        m = ex.mask[i];
      if (m !== g) {
        ex.mask[i] = still || Math.abs(g - m) < 0.01 ? g : m + (g - m) * Math.min(1, dt * 6);
        ch = true;
      }
    }
    if (ch) {
      ex.maskV++;
      dirty = true;
    }
    if (st.scene === 10 && !still && !touched) ex.yaw += dt * 0.07;
    if (still && !dirty && pos === p0) return;
    dirty = false;
    const w = innerWidth,
      h = innerHeight,
      dpr = Math.min(devicePixelRatio || 1, coarse ? 1.75 : 2) * scale,
      cw = Math.round(w * dpr),
      chh = Math.round(h * dpr);
    if (canvas.width !== cw || canvas.height !== chh) {
      canvas.width = cw;
      canvas.height = chh;
    }
    const short = h <= 560 && w / h >= 1.25,
      state = {
        ...st,
        r,
        short,
        tops,
        time: (now / 1000) % 1000,
        still,
        drift: !still,
        speed: Math.min(1, vel * 0.55) * (st.scene === 5 || st.q > 0 ? 1 : 0.25),
        ex,
      };
    W.render(state, cw, chh);
    const lab = W.labels(state, w, h);
    putLabels(lab, w, h);
    // 重い機器では、描く細かさを下げる
    slow = slow * 0.95 + dt * 0.05;
    if (!still && slow > 0.03 && scale > 0.5 && now > 4000) {
      scale *= 0.82;
      slow = 0.016;
    }
    const s = st.q > 0.5 ? st.scene + 1 : st.scene;
    if (s !== curS) {
      curS = s;
      dots.forEach((d, i) => (i === s ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')));
      $('#unitb').textContent = UNIT[s];
    }
    $('#unit').style.opacity = s === 10 && (innerWidth / innerHeight < 1.25 || innerHeight <= 560) ? 0 : 1;
    $('#prog').style.transform = `scaleX(${Math.min(1, pos / end.t)})`;
    if (st.scene === 5) {
      const n = still ? 39 : W.gateAt(st.u);
      $('#cnt').textContent = n;
      const g = D.gates[Math.max(0, n - 1)];
      $('#cntd').textContent = still
        ? '12月2日〜22日'
        : n
          ? `${g[1]}月${g[2]}日、${g[0] ? '常駐のAIへ' : 'ChatGPTへ'}`
          : '12月2日から';
    }
    $('#r0').setAttribute('aria-pressed', goalR === 0);
    $('#r1').setAttribute('aria-pressed', goalR === 1);
  }

  /* ---------- 操作 ---------- */
  const setStill = v => {
    still = v;
    $('#still').setAttribute('aria-pressed', v);
    $('#still').textContent = v ? '動きを再開' : '動きを止める';
    dirty = true;
    if (v) stop();
  };
  $('#still').addEventListener('click', () => {
    setStill(!still);
    try {
      localStorage.setItem('lights-still', still ? '1' : '0');
    } catch (e) {}
  });
  $('#r0').addEventListener('click', () => {
    rt = 0;
    dirty = true;
  });
  $('#r1').addEventListener('click', () => {
    rt = 1;
    dirty = true;
  });
  // 自動で見る：同じ道を、一定の速さで進む
  const DUR = [6, 8, 8, 10, 10, 17, 13, 12, 11, 11];
  let tour = null;
  function stop() {
    if (tour) cancelAnimationFrame(tour.id);
    tour = null;
    $('#auto').setAttribute('aria-pressed', 'false');
    $('#auto').textContent = '自動で見る';
  }
  function play() {
    if (still) setStill(false);
    const a = locate(scrollY);
    let i = a.scene >= 10 ? 0 : a.scene,
      k = a.scene >= 10 || a.q > 0 ? 0 : Math.min(1, (scrollY - geo[i].t) / geo[i].hold),
      ph = 0,
      t0 = performance.now();
    if (a.q > 0 && a.scene < 10) i++;
    $('#auto').setAttribute('aria-pressed', 'true');
    $('#auto').textContent = '止める';
    if (i >= 10) {
      i = 0;
      k = 0;
    }
    tour = {};
    const step = now => {
      if (!tour) return;
      const dt = Math.min(0.05, (now - t0) / 1000);
      t0 = now;
      const g = geo[i];
      if (ph === 0) {
        k += dt / DUR[i];
        if (k >= 1) {
          k = 0;
          ph = 1;
        }
        scrollTo(0, g.t + g.hold * (ph ? 1 : k));
      } else {
        k += dt / 2.6;
        const e = k * k * (3 - 2 * k);
        scrollTo(0, g.t + g.hold + innerHeight * Math.min(1, e));
        if (k >= 1) {
          k = 0;
          ph = 0;
          i++;
          if (i >= 10) {
            stop();
            return;
          }
        }
      }
      tour.id = requestAnimationFrame(step);
    };
    tour.id = requestAnimationFrame(step);
  }
  $('#auto').addEventListener('click', () => (tour ? stop() : play()));
  for (const e of ['wheel', 'touchstart'])
    addEventListener(
      e,
      ev => {
        if (tour && !ev.target.closest?.('#bar')) stop();
      },
      { passive: true },
    );
  addEventListener('keydown', e => {
    if (tour && !e.target.closest?.('#bar')) stop();
  });

  /* ---------- 自分で確かめる ---------- */
  const items = W ? W.items : decodeItems(D);
  function filter() {
    const s = $('#fs').value,
      k = $('#fk').value,
      m = $('#fm').value;
    hits = items.filter(t => (s === '' || t.src === +s) && (k === '' || t.k === +k) && (m === '' || t.m === +m)).map(t => t.i);
    goal = new Float32Array(3344);
    hits.forEach(i => (goal[i] = 1));
    $('#hit').textContent = nf(hits.length);
    if (!hits.includes(ex.pick)) ex.pick = hits.length ? hits[0] : -1;
    show();
  }
  function show() {
    ex.maskV++;
    dirty = true;
    const t = items[ex.pick];
    if (!t) {
      $('#card').innerHTML = '<b>当てはまる指示はありません</b><span>条件を変えてください。</span>';
      return;
    }
    const n = items.filter(o => o.k === t.k).length;
    $('#card').innerHTML =
      `<b>${t.m}月${t.d}日（${'月火水木金土日'[t.wd]}）</b>${t.src ? 'ChatGPT・Codexへ' : 'Claude Codeへ'}、${t.later ? '2件目以降の指示' : '1件目の指示、または選択肢への回答'}<br><span>${esc(TY[t.k])}（全部で${nf(n)}件）${ex.pick === D.tracked ? '。輪の中にあった、あの1件' : ''}</span>`;
  }
  for (const i of ['#fs', '#fk', '#fm']) $(i).addEventListener('change', filter);
  const walk = d => {
    if (!hits.length) return;
    const i = hits.indexOf(ex.pick);
    ex.pick = hits[(i + d + hits.length) % hits.length];
    show();
  };
  $('#prev').addEventListener('click', () => walk(-1));
  $('#next').addEventListener('click', () => walk(1));
  const zoom = f => {
    ex.zoom = Math.max(0.25, Math.min(1.6, ex.zoom * f));
    touched = true;
    dirty = true;
  };
  $('#zin').addEventListener('click', () => zoom(0.8));
  $('#zout').addEventListener('click', () => zoom(1.25));
  $$('#lay button').forEach((b, i) =>
    b.addEventListener('click', () => {
      if (ex.to === i) return;
      if (ex.q < 1) ex.from = ex.to;
      ex.to = i;
      ex.q = 0;
      ex.yaw = [0.5, 0, 0.32][i];
      ex.pitch = 0;
      ex.zoom = 1;
      touched = i > 0;
      $$('#lay button').forEach((x, j) => x.setAttribute('aria-pressed', i === j));
      dirty = true;
    }),
  );
  const pad = $('#pad');
  let drag = null;
  pad.addEventListener('pointerdown', e => {
    drag = { x: e.clientX, y: e.clientY, m: 0 };
    if (e.pointerType === 'mouse') pad.setPointerCapture(e.pointerId);
  });
  pad.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    drag.m += Math.abs(dx) + Math.abs(dy);
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (drag.m > 5) {
      touched = true;
      ex.yaw -= dx * 0.006;
      if (e.pointerType === 'mouse') ex.pitch = Math.max(-0.6, Math.min(0.8, ex.pitch + dy * 0.004));
      dirty = true;
    }
  });
  pad.addEventListener('pointerup', e => {
    if (drag && drag.m <= 6 && W && ex.q >= 1) {
      const i = W.pickAt(
        { scene: 10, u: 0, q: 0, ex },
        innerWidth,
        innerHeight,
        e.clientX / innerWidth,
        e.clientY / innerHeight,
        e.pointerType === 'mouse' ? 18 : 26,
      );
      if (i >= 0) {
        ex.pick = i;
        touched = true;
        show();
      }
    }
    drag = null;
  });
  pad.addEventListener('pointercancel', () => (drag = null));
  pad.addEventListener('keydown', e => {
    const d = { ArrowLeft: -0.12, ArrowRight: 0.12 }[e.key];
    if (d) {
      ex.yaw += d;
      touched = true;
      dirty = true;
      e.preventDefault();
    }
  });

  filter();
  ex.pick = D.tracked;
  show();
  measure();
  addEventListener('resize', () => {
    els.forEach(e => (e._w = 0));
    measure();
  });
  document.fonts?.ready.then(() => {
    els.forEach(e => (e._w = 0));
    measure();
  });
  setStill(still);
  requestAnimationFrame(frame);
}
