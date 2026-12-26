/* 3Dの場面。1つの光＝1件の指示。同じ1件が、番号を変えずに全部の場面を移動する。
   ライブラリは使っていない（WebGL 1/2）。createWorld(gl, DATA) が、描画と、文字を置く位置の計算を返す。 */
(function (root) {
  'use strict';
  const PI = Math.PI,
    N = 3344,
    ST = 12;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x),
    mix = (a, b, t) => a + (b - a) * t,
    ss = (a, b, x) => {
      x = clamp((x - a) / (b - a), 0, 1);
      return x * x * (3 - 2 * x);
    };
  const hash = (i, k) => {
    const x = Math.sin(i * 127.1 + k * 311.7 + 1.3) * 43758.5453;
    return x - Math.floor(x);
  };
  const gauss = (i, k) => Math.sqrt(-2 * Math.log(hash(i, k) + 1e-6)) * Math.cos(2 * PI * hash(i, k + 50));
  const TEAL = [0.015, 0.56, 0.5],
    AMB = [1, 0.36, 0.035],
    PALE = [1, 0.7, 0.4],
    MOON = [0.42, 0.6, 0.78];
  const TYPES = ['個別の指示', '先へ進める合図', '根本原因と再発防止', '一斉配布', '調査と議論の前置き', '報告の聞き直し'];

  /* ---------- データ ---------- */
  function decode(D) {
    const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_',
      M = {};
    for (let i = 0; i < 64; i++) M[B[i]] = i;
    const it = [];
    for (let i = 0; i < N; i++) {
      const s = D.s,
        j = i * 3,
        day = (M[s[j]] << 6) | M[s[j + 1]],
        c = M[s[j + 2]];
      const dt = new Date(Date.UTC(2026, 2, 23) + day * 864e5);
      it.push({
        i,
        day,
        src: c & 1,
        k: (c >> 1) & 7,
        later: (c >> 4) & 1,
        nud: (c >> 5) & 1,
        m: dt.getUTCMonth() + 1,
        d: dt.getUTCDate(),
        wd: (dt.getUTCDay() + 6) % 7,
      });
    }
    return it;
  }

  /* ---------- 行列 ---------- */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => {
      const l = Math.hypot(a[0], a[1], a[2]) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    },
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++)
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  }
  function camera(c, asp) {
    const cp = Math.cos(c.pitch),
      eye = [c.t[0] + Math.sin(c.yaw) * cp * c.dist, c.t[1] + Math.sin(c.pitch) * c.dist, c.t[2] + Math.cos(c.yaw) * cp * c.dist];
    const z = norm(sub(eye, c.t));
    let x = norm(cross([0, 1, 0], z)),
      y = cross(z, x);
    const cr = Math.cos(c.roll || 0),
      sr = Math.sin(c.roll || 0);
    const x2 = [0, 1, 2].map(i => x[i] * cr + y[i] * sr),
      y2 = [0, 1, 2].map(i => y[i] * cr - x[i] * sr);
    x = x2;
    y = y2;
    const V = new Float32Array([
      x[0],
      y[0],
      z[0],
      0,
      x[1],
      y[1],
      z[1],
      0,
      x[2],
      y[2],
      z[2],
      0,
      -dot(x, eye),
      -dot(y, eye),
      -dot(z, eye),
      1,
    ]);
    const f = 1 / Math.tan(c.fov / 2),
      n = 0.08,
      F = 400,
      P = new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, -c.sx, -c.sy, (F + n) / (n - F), -1, 0, 0, (2 * F * n) / (n - F), 0]);
    return { VP: mul(P, V), eye, x, y, z, f, asp, sx: c.sx, sy: c.sy };
  }
  const project = (C, p) => {
    const m = C.VP,
      w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, w];
  };

  /* ---------- 並べ方 ---------- */
  function layouts(items, D, portrait) {
    const L = [],
      put = (o, i, x, y, z, sx, sy, sz, lum, glow, yaw = 0, ang = 0, col) => {
        const c = col || (items[i].src ? AMB : TEAL),
          j = i * ST;
        o[j] = x;
        o[j + 1] = y;
        o[j + 2] = z;
        o[j + 3] = sx;
        o[j + 4] = sy;
        o[j + 5] = sz;
        o[j + 6] = yaw;
        o[j + 7] = ang;
        o[j + 8] = c[0] * lum;
        o[j + 9] = c[1] * lum;
        o[j + 10] = c[2] * lum;
        o[j + 11] = glow;
      };
    const mk = () => new Float32Array(N * ST),
      T = D.tracked;
    // 時の渦：内側が3月、外側が12月
    const arm = (day, o = 0) => {
      const a = (day / 280) * 2 * PI * 1.85 + 0.5,
        r = 4.4 + (12.6 * day) / 280 + o;
      return [Math.cos(a) * r, 0, Math.sin(a) * r];
    };
    const gal = mk(),
      tp = arm(items[T].day + 0.7, 3.5);
    tp[1] = 1.3;
    for (const it of items) {
      const i = it.i,
        w = it.day > 250 ? 1.35 : 0.8,
        p = arm(it.day + 0.5 + gauss(i, 3) * 0.95, gauss(i, 1) * w);
      let x = p[0] + gauss(i, 6) * 0.25,
        y = gauss(i, 2) * w * 0.42,
        z = p[2] + gauss(i, 7) * 0.25;
      const d = [x - tp[0], y - tp[1], z - tp[2]],
        l = Math.hypot(...d);
      if (l < 2.1) {
        const k = (2.1 / Math.max(l, 0.05)) * (1 + hash(i, 8) * 0.5);
        x = tp[0] + d[0] * k;
        y = tp[1] + d[1] * k;
        z = tp[2] + d[2] * k;
      }
      const s = (0.085 + hash(i, 4) * 0.12) * mix(0.55, 1.35, ss(2, 9, l)),
        rep = it.k ? 1 : 0;
      put(
        gal,
        i,
        x,
        y,
        z,
        s * 1.7,
        s,
        s,
        (0.75 + hash(i, 5) * 0.3) * mix(0.5, 1, ss(3, 10, l)),
        (0.35 + hash(i, 9) * 0.35 + rep * 0.15) * mix(0.32, 1, ss(3, 10, l)),
        0,
        hash(i, 10) * 6,
      );
    }
    put(gal, T, ...tp, 0.5, 0.5, 0.5, 1.0, 0.62, 0.6, 0.7);
    // 帰り道の銀河：聞き直しの76件だけを明るくする
    const gal2 = gal.slice();
    for (const t of items) {
      const j = t.i * ST,
        on = t.k === 5 && t.src;
      if (t.i === T) continue;
      for (let k = 8; k < 11; k++) gal2[j + k] *= on ? 1.2 : 0.3;
      gal2[j + 11] = on ? 1.15 : 0.16;
      if (on) for (let k = 3; k < 6; k++) gal2[j + k] *= 1.7;
    }
    // 床：型に当たらなかった2,474件
    const clear = items.filter(t => !t.k).map(t => t.i),
      rep = items.filter(t => t.k).map(t => t.i);
    const floorAt = n => {
      const c = 62;
      return [((n % c) - (c - 1) / 2) * 0.62, 0.05, (Math.floor(n / c) - 24) * 0.62];
    };
    // 870件で「26%」
    const dig = mk(),
      H = portrait ? 5.6 : 6.4;
    clear.forEach((i, n) => put(dig, i, ...floorAt(n), 0.42, 0.07, 0.42, 0.26, 0.0));
    rep.forEach((i, n) => {
      const s = D.pitch * H * 0.86;
      put(
        dig,
        i,
        (D.digits[n * 2] / 1000) * H,
        (D.digits[n * 2 + 1] / 1000) * H + H / 2 + 1.1,
        (hash(i, 1) - 0.5) * 0.5,
        s,
        s,
        s * (1 + hash(i, 2) * 2),
        1,
        0.55,
      );
    });
    // 5つの塔：1段が10件。同じ床、同じ段の高さ
    const tow = mk(),
      ORD = [3, 1, 2, 4, 5],
      GAP = portrait ? 3.05 : 3.7,
      LH = 0.27,
      towers = [];
    clear.forEach((i, n) => put(tow, i, ...floorAt(n), 0.42, 0.07, 0.42, 0.24, 0));
    ORD.forEach((k, j) => {
      const a = items.filter(t => t.k === k).sort((p, q) => p.src - q.src || p.i - q.i),
        x = (j - 2) * GAP;
      a.forEach((t, n) => {
        const l = Math.floor(n / 10),
          th = ((n % 10) / 10) * 2 * PI + ((l % 2) * PI) / 10;
        put(tow, t.i, x + Math.sin(th) * 1.02, 0.16 + l * LH, Math.cos(th) * 1.02, 0.58, 0.21, 0.36, 1, 0.42, th);
      });
      towers.push({ k, n: a.length, c: a.filter(t => !t.src).length, x, h: Math.ceil(a.length / 10) * LH + 0.2 });
    });
    // 遠くの星（その場面で数えない指示）
    const far = (o, i) => {
      const a = hash(i, 21) * 2 * PI,
        b = hash(i, 22),
        r = 120 + hash(i, 23) * 60;
      put(o, i, Math.cos(a) * r, 3 + b * b * 95, Math.sin(a) * r, 0.3, 0.3, 0.3, 0.7, 0.5);
    };
    // 聞き直し：床の1枚＝2件目以降の指示、柱＝聞き直し
    const ask = mk(),
      q = 0.36,
      g1 = items.filter(t => t.src && t.later),
      c1 = items.filter(t => !t.src && t.later),
      fp = portrait
        ? [
            [0, 8.0],
            [0, -9.6],
          ]
        : [
            [-7.0, 1.2],
            [6.9, -0.6],
          ];
    items.forEach(t => far(ask, t.i));
    const field = (o, a, w, cx, cz, on, h) => {
      const rows = Math.ceil(a.length / w);
      a.forEach((t, n) => {
        const x = cx + ((n % w) - (w - 1) / 2) * q,
          z = cz + (Math.floor(n / w) - (rows - 1) / 2) * q;
        if (on(t)) put(o, t.i, x, h / 2 + 0.05, z, q * 0.62, h, q * 0.62, 1.05, 0.85);
        else put(o, t.i, x, 0.06, z, q * 0.82, 0.09, q * 0.82, 0.36, 0.03);
      });
      return { w: w * q, d: rows * q };
    };
    const f1 = field(ask, g1, 30, ...fp[0], t => t.k === 5, 2.1),
      f2 = field(ask, c1, 37, ...fp[1], t => t.k === 5, 2.1);
    // 門の回廊
    const tun = mk();
    items.forEach(t => {
      const i = t.i,
        s = hash(i, 31) * 250 - 6,
        a = hash(i, 32) * 2 * PI,
        r = 6.5 + hash(i, 33) * 13,
        p = path(s);
      put(tun, i, p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r * 0.8, p[2], 0.07, 0.07, 0.5 + hash(i, 34) * 1.4, 0.8, 0.42);
    });
    const st = mk();
    items.forEach(t => far(st, t.i));
    // 月ごと：「進めて」だけの合図（Claude Code、2件目以降）
    const mon = mk(),
      months = [];
    items.forEach(t => far(mon, t.i));
    let mx = 0;
    const p2 = 0.27;
    for (let m = 3; m <= 12; m++) {
      const a = c1.filter(t => t.m === m),
        w = Math.ceil(Math.sqrt(a.length)),
        W = Math.max(w * p2, 0.7),
        cx = mx + W / 2;
      mx += W + 0.5;
      const lit = a.filter(t => t.nud).length;
      a.forEach((t, n) => {
        const x = cx + ((n % w) - (w - 1) / 2) * p2,
          z = (Math.floor(n / w) - (w - 1) / 2) * p2;
        if (t.nud) put(mon, t.i, x, 0.55, z, p2 * 0.62, 1.0, p2 * 0.62, 1.05, 0.8);
        else put(mon, t.i, x, 0.05, z, p2 * 0.8, 0.08, p2 * 0.8, 0.4, 0.03);
      });
      months.push({ m, n: a.length, lit, x: cx, w: W, pc: (lit / a.length) * 100 });
    }
    const off = (mx - 0.5) / 2;
    months.forEach(m => (m.x -= off));
    c1.forEach(t => (mon[t.i * ST] -= off));
    // 報告：3,344件を、44字×76行の1枚に見立てる（模式図）
    const ra = mk(),
      rb = mk(),
      KEY = [13, 31, 52, 69],
      keyY = [];
    for (let i = 0; i < N; i++) {
      const r = Math.floor(i / 44),
        c = i % 44,
        k = KEY.indexOf(r),
        x = (c - 21.5) * 0.2,
        w = 0.09 + hash(i, 41) * 0.09,
        para = 0.42 + 0.3 * hash(Math.floor(r / 5), 42),
        end = c > 30 + hash(r, 43) * 14 && k < 0;
      const y0 = 15.4 - r * 0.2;
      put(
        ra,
        i,
        x,
        y0,
        0,
        w,
        end ? 0.02 : 0.11,
        0.06,
        k < 0 ? (end ? 0.1 : para) : 0.95,
        k < 0 ? 0.02 : 0.34,
        0,
        0,
        k < 0 ? MOON : PALE,
      );
      let n = 0;
      KEY.forEach(v => {
        if (r > v) n++;
      });
      if (k < 0)
        put(rb, i, x, 8.4 - (r - n) * 0.115, -0.4, w, end ? 0.02 : 0.06, 0.05, end ? 0.05 : para * 0.42, 0.0, 0, 0, MOON);
      else put(rb, i, x, 14.1 - k * 1.62, 1.1, 0.16, 0.2, 0.2, 1.1, 0.8, 0, 0, PALE);
    }
    KEY.forEach((r, k) => keyY.push([15.4 - r * 0.2, 14.1 - k * 1.62]));
    // 月と曜日
    const wk = mk(),
      cnt = {};
    items.forEach(t => {
      const key = t.wd * 12 + t.m,
        n = (cnt[key] = (cnt[key] || 0) + 1),
        l = Math.floor((n - 1) / 15),
        c = (n - 1) % 15;
      put(
        wk,
        t.i,
        (t.m - 7.5) * 1.8 + ((c % 5) - 2) * 0.28,
        0.18 + l * 0.31,
        (t.wd - 3) * 1.32 + (Math.floor(c / 5) - 1) * 0.28,
        0.22,
        0.27,
        0.22,
        1,
        0.3,
      );
    });
    return {
      gal,
      gal2,
      dig,
      tow,
      ask,
      tun,
      st,
      mon,
      ra,
      rb,
      rp: mk(),
      wk,
      tp,
      towers,
      months,
      f1,
      f2,
      fp,
      keyY,
      arm,
      cnt,
      digH: H,
    };
  }
  function path(s) {
    return [2.4 * Math.sin(s * 0.045), 2.6 + 1.1 * Math.sin(s * 0.06 + 1), -s];
  }

  /* ---------- 形 ---------- */
  function chamferBox() {
    const v = [],
      h = 0.5,
      c = 0.42,
      F = (...q) => {
        const n = norm(cross(sub(q[1], q[0]), sub(q[2], q[0]))),
          m = q.reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]], [0, 0, 0]);
        if (dot(n, m) < 0) {
          q.reverse();
          n[0] *= -1;
          n[1] *= -1;
          n[2] *= -1;
        }
        for (let i = 1; i < q.length - 1; i++) for (const p of [q[0], q[i], q[i + 1]]) v.push(...p, ...n);
      };
    const P = (a, s, b, u, d, w) => {
      const p = [0, 0, 0];
      p[a] = s * h;
      p[b] = u * c;
      p[d] = w * c;
      return p;
    };
    for (let a = 0; a < 3; a++)
      for (const s of [-1, 1]) {
        const b = (a + 1) % 3,
          d = (a + 2) % 3;
        F(P(a, s, b, -1, d, -1), P(a, s, b, 1, d, -1), P(a, s, b, 1, d, 1), P(a, s, b, -1, d, 1));
      }
    for (let a = 0; a < 3; a++)
      for (const s of [-1, 1])
        for (const t of [-1, 1]) {
          const b = (a + 1) % 3,
            d = (a + 2) % 3;
          F(P(a, s, b, t, d, -1), P(a, s, b, t, d, 1), P(b, t, a, s, d, 1), P(b, t, a, s, d, -1));
        }
    for (const x of [-1, 1])
      for (const y of [-1, 1]) for (const z of [-1, 1]) F([x * h, y * c, z * c], [x * c, y * h, z * c], [x * c, y * c, z * h]);
    return new Float32Array(v);
  }
  function sphere(n, m) {
    const v = [],
      p = (i, j) => {
        const a = (i / n) * PI,
          b = (j / m) * 2 * PI;
        return [Math.sin(a) * Math.cos(b) * 0.5, Math.cos(a) * 0.5, Math.sin(a) * Math.sin(b) * 0.5];
      };
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const q = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j), p(i + 1, j + 1), p(i, j + 1)];
        for (const a of q) v.push(...a, a[0] * 2, a[1] * 2, a[2] * 2);
      }
    return new Float32Array(v);
  }

  /* ---------- シェーダー ---------- */
  const PRE = 'precision highp float;\n',
    NOISE = `
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;
  const SKY = `uniform vec3 uFog;vec3 sky(vec3 d){float b=exp(-abs(d.y+.02)*5.);vec3 c=mix(uFog*.45,uFog*1.5,b);c+=vec3(.0,.045,.055)*pow(max(dot(d,normalize(vec3(-.7,.12,-.6))),0.),4.);c+=vec3(.085,.030,.006)*pow(max(dot(d,normalize(vec3(.8,.05,-.45))),0.),7.)*b;return c;}`;
  const SH = {
    box: [
      PRE +
        `attribute vec3 aP,aN;attribute vec3 iP;attribute vec4 iS;attribute vec4 iC;attribute float iA;uniform mat4 uVP;uniform float uMir,uWave,uT;varying vec3 vW,vN,vL;varying vec4 vC;
vec3 ro(vec3 p,vec3 a,float t){return p*cos(t)+cross(a,p)*sin(t)+a*dot(a,p)*(1.-cos(t));}
void main(){vec3 s=max(iS.xyz,vec3(.0001));vec3 p=aP*s,n=aN/s;float c=cos(iS.w),d=sin(iS.w);p=vec3(c*p.x+d*p.z,p.y,-d*p.x+c*p.z);n=vec3(c*n.x+d*n.z,n.y,-d*n.x+c*n.z);
vec3 a=normalize(fract(sin(vec3(dot(aP*0.+iS.xyz,vec3(12.9,7.3,3.1)),iS.x*91.7+iC.a*3.,iS.y*57.1+iC.a*5.))*437.5)-.5+vec3(.01,.02,.3));
p=ro(p,a,iA);n=ro(n,a,iA);p+=iP;p.y+=uWave*(1.-step(.08,iC.a))*(sin(p.x*.55+uT*.9)+sin(p.z*.7-uT*.7))*.22;
if(uMir>0.){p.y=-p.y;n.y=-n.y;}vW=p;vN=n;vL=aP*2.;vC=iC;gl_Position=uVP*vec4(p,1.);}`,
      PRE +
        SKY +
        `uniform vec3 uEye;uniform float uMir,uDen,uSph,uPres;varying vec3 vW,vN,vL;varying vec4 vC;
void main(){if(uMir>0.&&vW.y>.01)discard;vec3 N=normalize(vN),V=normalize(uEye-vW);float ds=length(uEye-vW);
vec3 L=normalize(vec3(.45,.85,.35)),H=normalize(L+V);float df=max(dot(N,L),0.),nv=max(dot(N,V),0.),fr=pow(1.-nv,4.);
vec3 b=vC.rgb;float g=vC.a;vec3 c=b*(vec3(.05,.09,.13)+vec3(.10,.13,.17)*(N.y*.5+.5)+vec3(1.,.93,.82)*df*.70);
c+=vec3(1.,.93,.82)*pow(max(dot(N,H),0.),60.)*.55*(.25+dot(b,vec3(.33)));vec3 R=reflect(-V,N);c+=sky(R)*(.22+fr*1.6);c+=vec3(.03,.16,.20)*fr*.6;
vec3 e=abs(vL);float mx=max(e.x,max(e.y,e.z)),mn=min(e.x,min(e.y,e.z)),md=e.x+e.y+e.z-mx-mn;float ed=mix(smoothstep(.55,1.,md),fr*2.,uSph);
c+=b*g*(.22+2.6*ed);c+=b*g*g*.55;
if(uMir>0.)c*=.42*exp(vW.y*.22)*uMir;
float f=1.-exp(-ds*ds*uDen*uDen);vec3 fc=sky(-V);c=mix(c,fc,f*(1.-.35*min(g,1.)));gl_FragColor=vec4(c*uPres,1.);}`,
    ],
    glow: [
      PRE +
        `attribute vec3 iP;attribute vec4 iS;attribute vec4 iC;uniform mat4 uVP;uniform float uPx,uK,uDen,uMax;varying vec3 vC;
void main(){vec4 q=uVP*vec4(iP,1.);gl_Position=q;float g=max(iC.a-.12,0.);float s=(.28+max(iS.x,iS.z)*1.1)*uPx/max(q.w,.1)*(1.6+g*1.6);
float fd=exp(-q.w*q.w*uDen*uDen*.5);float sm=min(s,uMax);vC=iC.rgb*g*uK*fd*(1.-smoothstep(uMax*.5,uMax*1.4,s)*.9)*smoothstep(.6,2.2,q.w);gl_PointSize=g>0.?max(sm,1.5):0.;if(g<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
      PRE +
        `varying vec3 vC;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;float a=1.-r;gl_FragColor=vec4(vC*(a*a*a*.30+pow(a,14.)*.55),0.);}`,
    ],
    dust: [
      PRE +
        `attribute vec3 aP;uniform mat4 uVP;uniform vec3 uEye;uniform float uPx,uT;varying float vA;void main(){vec3 b=vec3(26.,18.,26.);vec3 p=mod(aP*b+vec3(uT*.12,uT*.05,uT*.08)-uEye,b)-b*.5+uEye;vec4 q=uVP*vec4(p,1.);gl_Position=q;float s=uPx*.035/max(q.w,.2);gl_PointSize=clamp(s,1.,uPx*.035);vA=smoothstep(.5,2.5,q.w)*(1.-smoothstep(8.,13.,q.w))*min(1.,.05+.9/s);}`,
      PRE +
        `varying float vA;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;gl_FragColor=vec4(vec3(.12,.26,.30)*vA*(1.-r)*.22,0.);}`,
    ],
    line: [
      PRE +
        `attribute vec3 aP;attribute float aK;uniform mat4 uVP;varying float vK;void main(){vK=aK;gl_Position=uVP*vec4(aP,1.);}`,
      PRE + `uniform vec4 uC;uniform float uG;varying float vK;void main(){gl_FragColor=vec4(uC.rgb*uC.a*step(vK,uG),0.);}`,
    ],
    bg: [
      PRE + `attribute vec2 aP;varying vec2 v;void main(){v=aP;gl_Position=vec4(aP,1.,1.);}`,
      PRE +
        NOISE +
        SKY +
        `varying vec2 v;uniform vec3 uX,uY,uZ;uniform vec4 uL;uniform float uT,uNeb;
void main(){vec3 d=normalize(uX*(v.x-uL.z)*uL.y/uL.x+uY*(v.y-uL.w)/uL.x-uZ);vec3 c=sky(d);
vec3 q=d*2.2;float n=ns(q*1.4+3.)*.55+ns(q*3.1+7.)*.28+ns(q*6.5)*.17;float bd=exp(-pow(dot(d,normalize(vec3(.25,.9,.35))),2.)*7.);
c+=(vec3(.004,.050,.062)*smoothstep(.40,.85,n)+vec3(.050,.018,.006)*smoothstep(.56,.85,ns(q*2.3+20.)*.6+n*.4))*bd*uNeb;
for(int i=0;i<2;i++){float k=i==0?70.:130.;vec3 g=d*k,id=floor(g);float r=h3(id+float(i)*17.);if(r>.975){vec3 o=fract(g)-.5;float a=smoothstep(.22,.0,length(o));c+=mix(vec3(.5,.75,1.),vec3(1.,.75,.5),fract(r*91.))*a*(fract(r*733.)*.5+.04)*(.8+.2*sin(uT*1.7+r*900.));}}
gl_FragColor=vec4(c,1.);}`,
    ],
    floor: [
      PRE +
        `attribute vec2 aP;uniform mat4 uVP;varying vec3 vW;void main(){vW=vec3(aP.x*90.,0.,aP.y*90.);gl_Position=uVP*vec4(vW,1.);}`,
      PRE +
        SKY +
        `uniform vec3 uEye;uniform float uA,uDen;varying vec3 vW;void main(){vec3 V=uEye-vW;float ds=length(V);V/=ds;float w=.012+ds*.0016;vec2 g=abs(fract(vW.xz/2.48+.5)-.5)*2.48;float l=(1.-smoothstep(w*.4,w*1.3,min(g.x,g.y)))*exp(-ds*.045);
float fr=pow(1.-max(V.y,0.),3.);vec3 c=uFog*.5+vec3(.01,.12,.14)*l*.5;c+=sky(reflect(-V,vec3(0,1,0)))*fr*.35;float f=1.-exp(-ds*ds*uDen*uDen);float a=mix(.60,.36,fr);a=mix(a,0.,smoothstep(.25,.95,f));gl_FragColor=vec4(c,a*uA);}`,
    ],
    wall: [
      PRE +
        `attribute vec2 aP;uniform mat4 uVP;varying vec2 v;varying vec3 vW;void main(){v=vec2(aP.x*5.,aP.y*4.3+4.4);vW=vec3(0.,v.y,v.x);gl_Position=uVP*vec4(vW,1.);}`,
      PRE +
        `varying vec2 v;varying vec3 vW;uniform vec3 uEye;uniform vec4 uHit[41];uniform float uA,uT;
float hx(vec2 p){p.x*=1.1547;p.y+=mod(floor(p.x),2.)*.5;p=abs(mod(p,1.)-.5);return abs(max(p.x*1.5+p.y,p.y*2.)-1.);}
void main(){vec3 V=normalize(uEye-vW);float fr=pow(1.-abs(V.x),2.);float e=1.-smoothstep(.0,.09,hx(v*1.25));vec3 c=vec3(.02,.22,.30)*(.10+fr*.22)+vec3(.05,.50,.62)*e*.16;float a=.10+fr*.16;
for(int i=0;i<41;i++){float g=uHit[i].z;if(g>0.&&g<1.){float d=length(v-uHit[i].xy);float r=abs(d-g*2.6);float k=(1.-g);c+=mix(vec3(.4,.8,1.),vec3(1.,.62,.2),uHit[i].w)*(exp(-r*r*40.)*k*.9+e*exp(-d*d*1.4)*k*1.6);}}
gl_FragColor=vec4(c*uA,a*uA);}`,
    ],
    down: [
      PRE + `attribute vec2 aP;varying vec2 v;void main(){v=aP*.5+.5;gl_Position=vec4(aP,0.,1.);}`,
      PRE +
        `varying vec2 v;uniform sampler2D uTx;uniform vec2 uP;uniform float uTh;void main(){vec3 c=texture2D(uTx,v).rgb*4.;c+=texture2D(uTx,v+uP).rgb+texture2D(uTx,v-uP).rgb+texture2D(uTx,v+vec2(uP.x,-uP.y)).rgb+texture2D(uTx,v+vec2(-uP.x,uP.y)).rgb;c/=8.;if(uTh>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(uTh,uTh+.6,l);}gl_FragColor=vec4(min(c,vec3(12.)),1.);}`,
    ],
    up: [
      PRE + `attribute vec2 aP;varying vec2 v;void main(){v=aP*.5+.5;gl_Position=vec4(aP,0.,1.);}`,
      PRE +
        `varying vec2 v;uniform sampler2D uTx;uniform vec2 uP;uniform float uK;void main(){vec3 c=texture2D(uTx,v+uP*vec2(-2,0)).rgb+texture2D(uTx,v+uP*vec2(2,0)).rgb+texture2D(uTx,v+uP*vec2(0,2)).rgb+texture2D(uTx,v+uP*vec2(0,-2)).rgb+2.*(texture2D(uTx,v+uP).rgb+texture2D(uTx,v-uP).rgb+texture2D(uTx,v+uP*vec2(1,-1)).rgb+texture2D(uTx,v+uP*vec2(-1,1)).rgb);gl_FragColor=vec4(c/12.*uK,1.);}`,
    ],
    fin: [
      PRE + `attribute vec2 aP;varying vec2 v;void main(){v=aP*.5+.5;gl_Position=vec4(aP,0.,1.);}`,
      PRE +
        `varying vec2 v;uniform sampler2D uTx,uBl;uniform float uT,uSp,uB;uniform vec2 uC,uR;
vec3 s(vec2 p){return texture2D(uTx,p).rgb;}
void main(){vec2 d=v-uC;vec3 c=s(v);if(uSp>.01){vec3 a=c;for(int i=1;i<9;i++){a+=s(v-d*uSp*float(i)*.018);}c=mix(c,a/9.,.85);}
float ca=.0011+uSp*.004;c.r=mix(c.r,s(v-d*ca*2.).r,.7);c.b=mix(c.b,s(v+d*ca*2.).b,.7);c+=texture2D(uBl,v).rgb*uB;
c*=1.08;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);float vg=1.-dot(v-.5,v-.5)*.95;c*=vg;float n=fract(sin(dot(gl_FragCoord.xy+fract(uT)*61.,vec2(12.9898,78.233)))*43758.5453);c=pow(max(c,0.),vec3(.4545));c+=(n-.5)*.018;gl_FragColor=vec4(c,1.);}`,
    ],
  };

  /* ---------- 場面 ---------- */
  const NS = 11,
    FLOOR = [0, 0, 1, 1, 1, 0, 1, 1, 1, 0, 0],
    FOG = [0.016, 0.01, 0.017, 0.017, 0.017, 0.016, 0.017, 0.015, 0.018, 0.012, 0.01],
    READ = [0.4, 0.6, 1, 1, 1, 0.02, 1, 1, 1, 1, 0];
  const LAY = ['gal', 'gal', 'dig', 'tow', 'ask', 'tun', 'st', 'mon', 'rp', 'gal2', 'gal'];
  const ORB = (() => {
    const t = [...Array(13).fill(0), ...Array(6).fill(1), ...Array(19).fill(2), ...Array(3).fill(3)];
    const o = t.map((k, i) => ({ k, r: hash(i, 77) })).sort((a, b) => a.r - b.r),
      c = [0, 0, 0, 0];
    o.forEach(e => (e.n = c[e.k]++));
    return o;
  })();
  const GS = 5,
    NG = 39;

  function createWorld(gl, D, opt = {}) {
    const items = decode(D);
    let L = null,
      portrait = null,
      layKey = {};
    const g2 = !!(root.WebGL2RenderingContext && gl instanceof root.WebGL2RenderingContext);
    const inst = g2 ? null : gl.getExtension('ANGLE_instanced_arrays');
    if (!g2 && !inst) throw Error('instancing');
    const divisor = (l, d) => (g2 ? gl.vertexAttribDivisor(l, d) : inst.vertexAttribDivisorANGLE(l, d)),
      drawI = (n, c) =>
        g2 ? gl.drawArraysInstanced(gl.TRIANGLES, 0, n, c) : inst.drawArraysInstancedANGLE(gl.TRIANGLES, 0, n, c);
    const prog = ([v, f]) => {
      const p = gl.createProgram();
      [
        [gl.VERTEX_SHADER, v],
        [gl.FRAGMENT_SHADER, f],
      ].forEach(([t, s]) => {
        const o = gl.createShader(t);
        gl.shaderSource(o, s);
        gl.compileShader(o);
        if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o));
        gl.attachShader(p, o);
      });
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
      const u = {},
        a = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const n = gl.getActiveUniform(p, i).name;
        u[n.replace('[0]', '')] = gl.getUniformLocation(p, n);
      }
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i++) {
        const n = gl.getActiveAttrib(p, i).name;
        a[n] = gl.getAttribLocation(p, n);
      }
      return { p, u, a };
    };
    const P = {};
    for (const k in SH) P[k] = prog(SH[k]);
    const vbo = (d, dyn) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, d, dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
      return b;
    };
    const boxV = chamferBox(),
      sphV = sphere(14, 22),
      box = { b: vbo(boxV), n: boxV.length / 6 },
      sph = { b: vbo(sphV), n: sphV.length / 6 },
      quad = vbo(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
    const cur = new Float32Array(N * ST),
      MB = { b: vbo(cur, 1), n: N },
      EXM = 420,
      exA = new Float32Array(EXM * ST),
      EB = { b: vbo(exA, 1), n: 0 },
      orA = new Float32Array(41 * ST),
      OB = { b: vbo(orA, 1), n: 0 };
    const dustN = opt.low ? 260 : 620,
      dust = vbo(Float32Array.from({ length: dustN * 3 }, (_, i) => hash(i, 91)));
    let conB = null,
      conN = 0;
    const enabled = new Set();
    const attrs = list => {
      const on = new Set(list.map(a => a[0]).filter(l => l >= 0 && l !== undefined));
      for (const l of enabled)
        if (!on.has(l)) {
          gl.disableVertexAttribArray(l);
          divisor(l, 0);
          enabled.delete(l);
        }
      for (const [l, b, n, s, o, d] of list) {
        if (l === undefined || l < 0) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        if (!enabled.has(l)) {
          gl.enableVertexAttribArray(l);
          enabled.add(l);
        }
        gl.vertexAttribPointer(l, n, gl.FLOAT, false, s, o);
        divisor(l, d || 0);
      }
    };
    // 描画先
    let fmt = null,
      T = null;
    const hf = g2 ? gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float') : null,
      h1 = g2 ? null : gl.getExtension('OES_texture_half_float'),
      h1l = g2 ? null : gl.getExtension('OES_texture_half_float_linear'),
      f1 = g2 || h1 ? null : gl.getExtension('OES_texture_float'),
      f1l = f1 && gl.getExtension('OES_texture_float_linear');
    const cand = [];
    if (g2 && hf) cand.push([gl.RGBA16F, gl.HALF_FLOAT]);
    if (h1 && h1l) {
      gl.getExtension('EXT_color_buffer_half_float');
      cand.push([gl.RGBA, h1.HALF_FLOAT_OES]);
    }
    if (f1 && f1l) {
      gl.getExtension('WEBGL_color_buffer_float');
      cand.push([gl.RGBA, gl.FLOAT]);
    }
    cand.push([gl.RGBA, gl.UNSIGNED_BYTE]);
    const tex = (w, h, f) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, f[0], w, h, 0, gl.RGBA, f[1], null);
      for (const [k, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ])
        gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    };
    const target = (w, h, depth) => {
      const t = tex(w, h, fmt),
        f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      let r = null;
      if (depth) {
        r = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, r);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r);
      }
      return { t, f, r, w, h };
    };
    if (!fmt)
      for (const c of cand) {
        fmt = c;
        const t = target(8, 8);
        const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.deleteFramebuffer(t.f);
        gl.deleteTexture(t.t);
        if (ok) break;
      }
    const kill = t => {
      if (!t) return;
      gl.deleteFramebuffer(t.f);
      if (t.t) gl.deleteTexture(t.t);
      if (t.r) gl.deleteRenderbuffer(t.r);
      if (t.c) gl.deleteRenderbuffer(t.c);
    };
    function size(w, h) {
      if (T && T.w === w && T.h === h) return;
      if (T) {
        kill(T.main);
        kill(T.ms);
        T.mips.forEach(kill);
      }
      T = { w, h, mips: [], ms: null };
      T.main = target(w, h, true);
      if (g2 && !opt.low) {
        const s = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)),
          f = gl.createFramebuffer(),
          c = gl.createRenderbuffer(),
          r = gl.createRenderbuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.bindRenderbuffer(gl.RENDERBUFFER, c);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, fmt[0] === gl.RGBA ? gl.RGBA8 : fmt[0], w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
        gl.bindRenderbuffer(gl.RENDERBUFFER, r);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.DEPTH_COMPONENT24, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r);
        T.ms = { f, c, r };
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          kill(T.ms);
          T.ms = null;
        }
        while (gl.getError());
      }
      let a = w,
        b = h;
      for (let i = 0; i < 6 && Math.min(a, b) > 12; i++) {
        a = Math.max(2, a >> 1);
        b = Math.max(2, b >> 1);
        T.mips.push(target(a, b));
      }
    }

    let conS = 0;
    const rib = (a, p, q, w, k0, k1, flat) => {
      const d = norm(sub(q, p)),
        u = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])),
        v = cross(d, u);
      for (const s of flat ? [u] : [u, v]) {
        const A = p.map((x, i) => x + s[i] * w),
          B = p.map((x, i) => x - s[i] * w),
          C = q.map((x, i) => x + s[i] * w),
          E = q.map((x, i) => x - s[i] * w);
        a.push(...A, k0, ...B, k0, ...C, k1, ...C, k1, ...B, k0, ...E, k1);
      }
    };
    function setPortrait(p) {
      if (p === portrait && L) return;
      portrait = p;
      L = layouts(items, D, p);
      layKey = {};
      repR = -1;
      const a = [];
      const sib = items.filter(t => t.k === 5 && t.src).sort((x, y) => x.i - y.i),
        q = i => [L.gal[i * ST], L.gal[i * ST + 1], L.gal[i * ST + 2]],
        tr = q(D.tracked);
      const rest = sib
        .filter(t => t.i !== D.tracked)
        .map(t => ({ p: q(t.i) }))
        .map(o => ({ ...o, d: Math.hypot(...sub(o.p, tr)) }))
        .sort((x, y) => x.d - y.d);
      // 1件から近い順に、いちばん近い星へつなぐ
      const done = [tr];
      rest.forEach((o, n) => {
        let b = done[0],
          bd = 1e9;
        for (const p of done) {
          const d = Math.hypot(...sub(o.p, p));
          if (d < bd) {
            bd = d;
            b = p;
          }
        }
        const k = n / rest.length;
        rib(a, b, o.p, 0.022, k, k + 0.012);
        done.push(o.p);
      });
      conS = a.length / 4;
      for (let d = 0; d < 280; d += 1.5) rib(a, L.arm(d), L.arm(d + 1.5), 0.02, 0, 0, 1);
      conB && gl.deleteBuffer(conB);
      conB = vbo(new Float32Array(a));
      conN = a.length / 4;
    }
    let repR = -1;
    const report = r => {
      if (r === repR) return;
      repR = r;
      const e = r * r * (3 - 2 * r);
      for (let j = 0; j < N * ST; j++) L.rp[j] = mix(L.ra[j], L.rb[j], e);
      layKey.v = (layKey.v || 0) + 1;
    };

    /* カメラ：注視点・向き・距離・画面内の置き場所を別々に決める */
    function cams(asp, mid, sh, tops) {
      const pt = portrait,
        tl = asp < 1.25,
        fov = pt ? 0.86 : 0.66,
        ctr = mid ? [0, 0] : pt ? [0, 0.4] : tl ? [0, 0.3] : sh ? [0.42, -0.07] : [0.4, 0.02],
        use = mid ? [0.86, 0.8] : pt ? [0.9, 0.5] : tl ? [0.88, 0.43] : sh ? [0.5, 0.7] : [0.55, 0.84];
      const fit = (W, H) => {
        const t = Math.tan(fov / 2);
        return Math.max(H / 2 / (t * use[1]), W / 2 / (t * asp * use[0]));
      };
      // 文章を上に置く場面では、文章の下に残った高さ（上端0〜下端1）へ3Dを収める
      const wd = !(pt || mid || tl || sh),
        top = i => Math.max(0.345, (tops && tops[i]) || 0),
        W2 = i => (wd ? { sx: 0, sy: 0.055 - top(i) } : {}),
        fw = (W, H, i) => {
          if (!wd) return fit(W, H);
          const t = Math.tan(fov / 2);
          return Math.max(H / 2 / (t * (0.945 - top(i))), W / 2 / (t * asp * 0.86));
        };
      const c = (t, yaw, pitch, dist, o = {}) => ({ t, yaw, pitch, dist, fov, sx: ctr[0], sy: ctr[1], roll: 0, ...o });
      const tp = L.tp,
        ty = Math.atan2(tp[0], tp[2]);
      return [
        u => c(tp, ty + 0.62 - 0.3 * u, 0.13 + 0.07 * u, (pt ? 4.6 : tl ? 5.7 : sh ? 3.7 : 3.1) + 0.8 * u),
        u => c([0, -0.6, 0], ty + 1.9 + u * 0.5, (pt ? 1.0 : 0.72) - 0.08 * u, fit(pt ? 34 : 35, pt ? 29 : 23)),
        u =>
          c(
            [0, L.digH / 2 + 1.0, 0],
            -0.62 * (1 - ss(0, 0.85, u)),
            0.03 + 0.05 * u,
            fit(L.digH * 2.95, L.digH * 1.35) * (1 - 0.12 * (1 - ss(0, 0.85, u))),
          ),
        u =>
          c(
            [0, pt ? 4.1 : 4.0, 0],
            0.5 * (1 - ss(0, 0.8, u)),
            0.1 + 0.06 * (1 - u),
            fit(pt ? 17.2 : 19.2, 9.8) * (1 - 0.18 * (1 - ss(0, 0.8, u))),
          ),
        u =>
          c(
            pt ? [0, 0.4, -0.4] : [-0.2, 0.2, 0],
            pt ? 0.35 - 0.35 * ss(0, 0.8, u) : -0.5 + 0.5 * ss(0, 0.8, u),
            pt ? 0.8 : 0.52,
            fw(pt ? 14.2 : 28, pt ? 30 : 13, 4),
            W2(4),
          ),
        u => {
          const s = -9 + u * (NG * GS + 9.5),
            e = path(s - 2.5),
            t = path(s + 4.5),
            d = sub(e, t),
            l = Math.hypot(...d);
          return c(t, Math.atan2(d[0], d[2]), Math.asin(d[1] / l), l, {
            fov: pt ? 1.15 : 0.95,
            sx: pt || mid || tl ? 0 : 0.3,
            sy: pt || tl ? 0.3 : 0,
            roll: Math.sin(s * 0.045) * 0.1,
          });
        },
        u => c([-0.8, 3.7, 1], -0.42 + 0.34 * ss(0, 0.8, u), 0.07, fw(pt ? 15.6 : 17.5, 9.6, 6), W2(6)),
        u => {
          const k = ss(0.45, 0.95, u),
            x = mix(-11, 0, k);
          return c(
            [x * (pt ? 1 : 1), mix(3.6, 2.6, k), 0],
            0.42 * (1 - k),
            mix(0.34, 0.26, k),
            fw(mix(pt ? 13 : 15, pt ? 33 : 34.5, k), mix(pt || tl ? 16 : sh ? 14 : 11.5, 9.5, k), 7),
            W2(7),
          );
        },
        u => c([0, 8.0, 0], pt ? -0.16 : -0.3, 0.02, fit(pt ? 11.5 : 12, 17)),
        u => {
          const k = ss(0.12, 0.9, u);
          const a = c([0, -0.6, 0], ty + 0.9, 0.74, fit(38, 25)),
            b = c(tp, ty + 0.4, 0.24, pt ? 7.2 : 6.2);
          return blend(a, b, k, 0);
        },
        u => null,
      ];
    }
    const blend = (a, b, k, spin = 0, bump = 0) => {
      let dy = b.yaw - a.yaw;
      dy -= Math.round(dy / (2 * PI)) * 2 * PI;
      dy += spin;
      const o = {
        yaw: a.yaw + dy * k,
        dist: Math.exp(mix(Math.log(a.dist), Math.log(b.dist), k)) * (1 + bump * Math.sin(PI * k)),
      };
      for (const p of ['pitch', 'fov', 'sx', 'sy', 'roll']) o[p] = mix(a[p], b[p], k);
      o.t = [0, 1, 2].map(i => mix(a.t[i], b.t[i], k));
      return o;
    };
    function exCam(ex, asp, sh) {
      const pt = portrait || asp < 1.25,
        fov = portrait ? 0.86 : 0.66,
        use = portrait ? [0.92, 0.5] : pt ? [0.88, 0.44] : sh ? [0.5, 0.8] : [0.62, 0.86],
        t = Math.tan(fov / 2),
        fit = (W, H) => Math.max(H / 2 / (t * use[1]), W / 2 / (t * asp * use[0]));
      const A = [
          { t: [0, -0.3, 0], d: fit(37, 24), p: 0.66 },
          { t: [0, 3.6, 0], d: fit(portrait ? 17 : 20, 10.5), p: 0.16 },
          { t: [0, 1.2, 0], d: fit(23.5, 12), p: 0.55 },
        ],
        a = A[ex.from],
        b = A[ex.to],
        k = ss(0, 1, ex.q);
      return {
        t: [0, 1, 2].map(i => mix(a.t[i], b.t[i], k)),
        dist: mix(a.d, b.d, k) * ex.zoom,
        pitch: clamp(mix(a.p, b.p, k) + ex.pitch, 0.03, 1.5),
        yaw: ex.yaw,
        fov,
        sx: pt ? 0 : sh ? 0.46 : 0.34,
        sy: pt ? 0.42 : 0,
        roll: 0,
      };
    }

    /* 動かす */
    function morph(A, B, q, mask, pick) {
      for (let i = 0; i < N; i++) {
        const j = i * ST,
          e0 = clamp(q * 1.55 - hash(i, 61) * 0.55, 0, 1),
          e = e0 * e0 * e0 * (e0 * (e0 * 6 - 15) + 10),
          w = Math.sin(PI * e);
        for (let k = 0; k < ST; k++) cur[j + k] = A[j + k] + (B[j + k] - A[j + k]) * e;
        if (w > 0.0001) {
          const a = hash(i, 62) * 2 * PI,
            r = (1.2 + hash(i, 63) * 3.4) * w;
          cur[j] += Math.cos(a + e * 2.4) * r;
          cur[j + 1] += (0.4 + hash(i, 64) * 2.6) * w;
          cur[j + 2] += Math.sin(a + e * 2.4) * r;
          cur[j + 7] += w * (2 + hash(i, 65) * 4);
          cur[j + 11] += w * 0.22;
        }
        if (mask) {
          const m = mask[i];
          cur[j + 8] *= 0.16 + 0.84 * m;
          cur[j + 9] *= 0.16 + 0.84 * m;
          cur[j + 10] *= 0.16 + 0.84 * m;
          cur[j + 11] *= m;
        }
      }
      if (pick >= 0) {
        const j = pick * ST;
        for (let k = 3; k < 6; k++) cur[j + k] = Math.max(cur[j + k] * 2.1, 0.36);
        cur[j + 11] = 1.5;
        for (let k = 8; k < 11; k++) cur[j + k] = Math.max(cur[j + k], 0.25) * 1.25;
      }
    }
    const bx = (o, x, y, z, sx, sy, sz, yaw, ang, c, l, g) => {
      if (o.n >= EXM) return;
      const j = o.n++ * ST;
      [x, y, z, sx, sy, sz, yaw, ang, c[0] * l, c[1] * l, c[2] * l, g].forEach((v, k) => (exA[j + k] = v));
    };
    const beam = (o, a, b, w, c, l, g) => {
      const d = sub(b, a),
        len = Math.hypot(...d),
        n = Math.max(1, Math.ceil(len / 0.22));
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n;
        bx(o, a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k, (len / n) * 1.02, w, w, 0, 0, c, l, g);
      }
    };
    const orbPos = (o, i, u) => {
      const t0 = (i / 41) * 0.6,
        k = clamp((u - t0) / 0.3, 0, 1),
        y = 1 + hash(i, 81) * 6,
        z = -3 + hash(i, 82) * 6,
        s = [-9 - hash(i, 83) * 7, y, z],
        hit = [-0.45, y, z];
      let e;
      const n = o.n;
      if (o.k === 0) e = [2.1 + (n % 4) * 1.15, 0.75 + Math.floor(n / 4) * 1.15, 2];
      else if (o.k === 1) e = [0, 0.75 + n * 1.15, 2];
      else if (o.k === 2) e = [-2.1 - (n % 5) * 1.15, 0.75 + Math.floor(n / 5) * 1.15, 2];
      else e = [-2.1 - n * 1.15, 8.1, 2];
      let p;
      if (k < 0.45) {
        const q = k / 0.45,
          f = q * q;
        p = s.map((v, j) => mix(v, hit[j], f));
      } else {
        const q = ss(0.45, 1, k),
          b = Math.sin(PI * q) * (o.k === 2 ? 1.6 : 0.8);
        p = hit.map((v, j) => mix(v, e[j], q));
        p[1] += b;
      }
      return { p, k, hit, age: (k - 0.45) / 0.55 };
    };
    const RH = 0.36; // 折れ線の高さ：1%あたり
    function extras(i, u, w, o, time) {
      if (w <= 0) return;
      if (i === 5) {
        const s = -9 + u * (NG * GS + 9.5) - 2.5;
        for (let g = 0; g < NG; g++) {
          const sg = g * GS;
          if (sg < s - 1 || sg > s + 95) continue;
          const p = path(sg),
            t = path(sg + 0.5),
            yaw = Math.atan2(p[0] - t[0], p[2] - t[2]),
            op = ss(11, 4.2, sg - s),
            c = D.gates[g][0] ? PALE : AMB,
            cx = Math.cos(yaw),
            sx = -Math.sin(yaw),
            W = 2.3,
            H = 1.65;
          const at = (dx, dy, a, b, d, l, gl2) =>
            bx(o, p[0] + cx * dx, p[1] + dy, p[2] + sx * dx, a * w, b * w, d * w, yaw, 0, c, l, gl2);
          at(0, H, W * 2 + 0.14, 0.13, 0.22, 1, 0.75);
          at(0, -H, W * 2 + 0.14, 0.13, 0.22, 1, 0.75);
          at(-W, 0, 0.13, H * 2, 0.22, 1, 0.75);
          at(W, 0, 0.13, H * 2, 0.22, 1, 0.75);
          const dw = W * (1 - op * 0.94);
          at(-W + dw / 2, 0, dw - 0.05, H * 2 - 0.2, 0.06, 0.3, 0.1 + op * 0.5);
          at(W - dw / 2, 0, dw - 0.05, H * 2 - 0.2, 0.06, 0.3, 0.1 + op * 0.5);
        }
      }
      if (i === 6) {
        const c = [0.06, 0.55, 0.68];
        bx(o, 0, 8.75, 0, 0.16, 0.12, 10.1, 0, 0, c, w, 0.5 * w);
        bx(o, 0, 0.06, 0, 0.16, 0.12, 10.1, 0, 0, c, w, 0.5 * w);
        bx(o, 0, 4.4, 5, 0.16, 8.7, 0.12, 0, 0, c, w, 0.5 * w);
        bx(o, 0, 4.4, -5, 0.16, 8.7, 0.12, 0, 0, c, w, 0.5 * w);
      }
      if (i === 7) {
        const k = ss(0.05, 0.8, u) * w,
          M = L.months.filter(m => m.n >= 20);
        let last = null;
        const tot = M[M.length - 1].x - M[0].x;
        for (const m of M) {
          const p = [m.x, 1.5 + m.pc * RH, 0];
          if (last && (m.x - M[0].x) / tot <= k + 0.001) {
            beam(o, last, p, 0.075, PALE, 1, 0.9);
          }
          if ((m.x - M[0].x) / tot <= k + 0.001) bx(o, ...p, 0.3, 0.3, 0.3, 0.78, 0, PALE, 1.05, 1);
          last = p;
        }
      }
    }

    const RING = [1, 0.8, 0.75, 0.8, 0.8, 0, 0, 0, 0, 1, 0];
    function ring(o, C, w, time, s) {
      if (w <= 0) return;
      const j = D.tracked * ST,
        p = [cur[j], cur[j + 1], cur[j + 2]],
        d = Math.max(1.2, project(C, p)[2]),
        r = Math.max((d * 0.045) / (C.f * 0.5), cur[j + 3] * 1.35),
        b = r * 0.075;
      for (let i = 0; i < 36; i++) {
        if (i % 9 === 0) continue;
        const a = (i / 36) * 2 * PI + time * 0.25;
        bx(
          o,
          p[0] + (C.x[0] * Math.cos(a) + C.y[0] * Math.sin(a)) * r,
          p[1] + (C.x[1] * Math.cos(a) + C.y[1] * Math.sin(a)) * r,
          p[2] + (C.x[2] * Math.cos(a) + C.y[2] * Math.sin(a)) * r,
          b,
          b,
          b,
          0,
          0,
          [1, 0.92, 0.8],
          w,
          (s >= 9 ? 0.5 : 0.8) * w,
        );
      }
    }
    function resolve(st, asp) {
      const s = clamp(st.scene | 0, 0, NS - 1);
      return { s, u: clamp(st.u, 0, 1), q: s < NS - 1 ? clamp(st.q, 0, 1) : 0 };
    }
    function view(st, w, h) {
      const asp = w / h;
      setPortrait(st.portrait !== undefined ? st.portrait : asp < 0.82);
      const { s, u, q } = resolve(st, asp),
        C = cams(asp, st.center, st.short, st.tops),
        get = (i, v) => (i === NS - 1 ? exCam(st.ex, asp, st.short) : C[i](v));
      const a = get(s, q > 0 ? 1 : u);
      let c = a;
      if (q > 0) {
        const b = get(s + 1, 0);
        c = blend(a, b, ss(0, 1, q), s === 0 ? -0.9 : s === 3 ? 0.4 : 0, s === 4 || s === 5 ? 0 : 0.16);
      }
      if (st.drift && (s <= 1 || s === 9)) c = { ...c, yaw: c.yaw + Math.sin(st.time * 0.11) * 0.05 };
      return { c, C: camera(c, asp), s, u, q };
    }

    function render(st, w, h) {
      size(w, h);
      const R = view(st, w, h),
        { C, s, u, q } = R,
        time = st.still ? 0 : st.time,
        ex = st.ex;
      report(st.r || 0);
      const lay = i => (i === NS - 1 ? L[['gal', 'tow', 'wk'][ex.from]] : L[LAY[i]]);
      let A,
        B,
        k = q,
        mask = null,
        pick = -1;
      if (s === NS - 1) {
        A = L[['gal', 'tow', 'wk'][ex.from]];
        B = L[['gal', 'tow', 'wk'][ex.to]];
        k = ex.q;
        mask = ex.mask;
        pick = ex.pick;
      } else {
        A = lay(s);
        B = lay(s + 1);
        if (s === NS - 2 && q > 0) {
          B = L[['gal', 'tow', 'wk'][ex.to]];
          mask = null;
        }
      }
      const key = [s, k.toFixed(4), LAY[s], layKey.v, ex.from, ex.to, s === NS - 1 ? ex.maskV + '/' + pick : '', portrait].join();
      if (key !== layKey.k || key === undefined) {
        morph(A, B, k, mask, pick);
        gl.bindBuffer(gl.ARRAY_BUFFER, MB.b);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, cur);
        layKey.k = key;
      }
      EB.n = 0;
      extras(s, q > 0 ? 1 : u, 1 - ss(0, 0.45, q), EB, time);
      if (q > 0 && s + 1 < NS) extras(s + 1, 0, ss(0.55, 1, q), EB, time);
      if (s < NS - 1) ring(EB, C, mix(RING[s], RING[s + 1], q), time, s);
      if (EB.n) {
        gl.bindBuffer(gl.ARRAY_BUFFER, EB.b);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, exA.subarray(0, EB.n * ST));
      }
      const hits = new Float32Array(164);
      let wallA = 0;
      OB.n = 0;
      const wu = s === 6 ? u : 0,
        ww = s === 6 ? 1 - ss(0, 0.4, q) : s === 5 ? ss(0.6, 1, q) : 0;
      if (ww > 0) {
        wallA = ww;
        ORB.forEach((o, i) => {
          const e = orbPos(o, i, q > 0 && s === 6 ? 1 : wu),
            lum = [1.05, 0.8, 0.5, 0.3][o.k],
            gw = [0.85, 0.45, 0.1, 0.02][o.k],
            on = e.k < 0.45 ? 0 : ss(0.45, 0.8, e.k),
            c = AMB,
            r = 0.86 * ww;
          [...e.p, r, r, r, 0, 0, ...c.map(v => v * mix(0.85, lum, on)), mix(0.45, gw, on) * ww].forEach(
            (v, j) => (orA[i * ST + j] = v),
          );
          hits.set([e.hit[2], e.hit[1], e.k > 0.45 ? Math.max(0.001, e.age * 1.3) : 0, o.k === 0 ? 1 : 0], i * 4);
        });
        OB.n = 41;
        gl.bindBuffer(gl.ARRAY_BUFFER, OB.b);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, orA);
      }
      const fl = i => (i === NS - 1 ? mix(ex.from ? 1 : 0, ex.to ? 1 : 0, ex.q) : FLOOR[i]),
        floor = mix(fl(s), fl(Math.min(s + 1, NS - 1)), ss(0.2, 0.9, q)),
        den = mix(FOG[s], FOG[Math.min(s + 1, NS - 1)], q) * (portrait ? 0.62 : 1),
        wave = st.still ? 0 : (s === 2 ? 1 : s === 1 ? q : s === 3 ? 1 - q : 0) * 1;
      const fog = [0.0036, 0.0095, 0.024];
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms ? T.ms.f : T.main.f);
      gl.viewport(0, 0, w, h);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // 空
      gl.disable(gl.DEPTH_TEST);
      let p = P.bg;
      gl.useProgram(p.p);
      attrs([[p.a.aP, quad, 2, 0, 0]]);
      gl.uniform3fv(p.u.uX, C.x);
      gl.uniform3fv(p.u.uY, C.y);
      gl.uniform3fv(p.u.uZ, C.z);
      gl.uniform4f(p.u.uL, C.f, C.asp, C.sx, C.sy);
      gl.uniform1f(p.u.uT, time);
      gl.uniform1f(p.u.uNeb, 1);
      gl.uniform3fv(p.u.uFog, fog);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.DEPTH_TEST);
      const batch = (geo, b, mir, sp) => {
        if (!b.n) return;
        const p = P.box;
        gl.useProgram(p.p);
        const S = ST * 4;
        attrs([
          [p.a.aP, geo.b, 3, 24, 0],
          [p.a.aN, geo.b, 3, 24, 12],
          [p.a.iP, b.b, 3, S, 0, 1],
          [p.a.iS, b.b, 4, S, 12, 1],
          [p.a.iA, b.b, 1, S, 28, 1],
          [p.a.iC, b.b, 4, S, 32, 1],
        ]);
        gl.uniformMatrix4fv(p.u.uVP, false, C.VP);
        gl.uniform1f(p.u.uMir, mir);
        gl.uniform1f(p.u.uWave, b === MB ? wave : 0);
        gl.uniform1f(p.u.uT, time);
        gl.uniform3fv(p.u.uEye, C.eye);
        gl.uniform1f(p.u.uDen, den);
        gl.uniform1f(p.u.uSph, sp);
        gl.uniform1f(p.u.uPres, 1);
        gl.uniform3fv(p.u.uFog, fog);
        drawI(geo.n, b.n);
      };
      if (floor > 0.01 && C.eye[1] > 0) {
        batch(box, MB, floor, 0);
        if (s >= 5 && s !== 7 && !(s === 6 && q > 0.5)) batch(box, EB, floor, 0); // 折れ線は床に映さない（2本に見えるため）
        batch(sph, OB, floor, 1);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        p = P.floor;
        gl.useProgram(p.p);
        attrs([[p.a.aP, quad, 2, 0, 0]]);
        gl.uniformMatrix4fv(p.u.uVP, false, C.VP);
        gl.uniform3fv(p.u.uEye, C.eye);
        gl.uniform1f(p.u.uA, floor);
        gl.uniform1f(p.u.uDen, den);
        gl.uniform3fv(p.u.uFog, fog);
        gl.disable(gl.DEPTH_TEST);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
      }
      batch(box, MB, 0, 0);
      batch(box, EB, 0, 0);
      batch(sph, OB, 0, 1);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      if (wallA > 0) {
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        p = P.wall;
        gl.useProgram(p.p);
        attrs([[p.a.aP, quad, 2, 0, 0]]);
        gl.uniformMatrix4fv(p.u.uVP, false, C.VP);
        gl.uniform3fv(p.u.uEye, C.eye);
        gl.uniform4fv(p.u.uHit, hits);
        gl.uniform1f(p.u.uA, wallA);
        gl.uniform1f(p.u.uT, time);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.blendFunc(gl.ONE, gl.ONE);
      const cg = s === 9 ? (q > 0 ? 1 - q : ss(0.05, 0.7, u)) : 0,
        ga =
          s <= 1
            ? s === 1
              ? 1 - ss(0, 0.5, q)
              : 1
            : s === 8
              ? ss(0.5, 1, q)
              : s === 9
                ? 1
                : s === 10 && !ex.to && ex.q >= 1
                  ? 1
                  : 0;
      if (ga > 0) {
        p = P.line;
        gl.useProgram(p.p);
        attrs([
          [p.a.aP, conB, 3, 16, 0],
          [p.a.aK, conB, 1, 16, 12],
        ]);
        gl.uniformMatrix4fv(p.u.uVP, false, C.VP);
        gl.uniform4f(p.u.uC, 0.02, 0.16, 0.2, ga);
        gl.uniform1f(p.u.uG, 1);
        gl.drawArrays(gl.TRIANGLES, conS, conN - conS);
      }
      if (cg > 0) {
        p = P.line;
        gl.useProgram(p.p);
        attrs([
          [p.a.aP, conB, 3, 16, 0],
          [p.a.aK, conB, 1, 16, 12],
        ]);
        gl.uniformMatrix4fv(p.u.uVP, false, C.VP);
        gl.uniform4f(p.u.uC, 1, 0.5, 0.14, 0.85 * (q > 0 ? 1 - q : 1));
        gl.uniform1f(p.u.uG, q > 0 ? 1 : cg * 1.02);
        gl.drawArrays(gl.TRIANGLES, 0, conS);
      }
      const glow = (b, k) => {
        if (!b.n) return;
        const p = P.glow,
          S = ST * 4;
        gl.useProgram(p.p);
        attrs([
          [p.a.iP, b.b, 3, S, 0],
          [p.a.iS, b.b, 4, S, 12],
          [p.a.iC, b.b, 4, S, 32],
        ]);
        gl.uniformMatrix4fv(p.u.uVP, false, C.VP);
        gl.uniform1f(p.u.uPx, h * C.f * 0.5);
        gl.uniform1f(p.u.uMax, h * 0.2);
        gl.uniform1f(p.u.uK, k);
        gl.uniform1f(p.u.uDen, den);
        gl.drawArrays(gl.POINTS, 0, b.n);
      };
      glow(MB, s === 5 || (s === 4 && q > 0.5) ? 0.8 : 0.62);
      glow(EB, 0.3);
      glow(OB, 0.5);
      p = P.dust;
      gl.useProgram(p.p);
      attrs([[p.a.aP, dust, 3, 0, 0]]);
      gl.uniformMatrix4fv(p.u.uVP, false, C.VP);
      gl.uniform3fv(p.u.uEye, C.eye);
      gl.uniform1f(p.u.uPx, h);
      gl.uniform1f(p.u.uT, time);
      gl.drawArrays(gl.POINTS, 0, dustN);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.disable(gl.DEPTH_TEST);
      if (T.ms) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms.f);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.main.f);
        gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      }
      // にじみ
      const pass = (pr, dst, tx, px, f) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null);
        gl.viewport(0, 0, dst ? dst.w : w, dst ? dst.h : h);
        gl.useProgram(pr.p);
        attrs([[pr.a.aP, quad, 2, 0, 0]]);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tx);
        gl.uniform1i(pr.u.uTx, 0);
        if (px) gl.uniform2f(pr.u.uP, px[0], px[1]);
        f && f(pr.u);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
      let src = T.main;
      T.mips.forEach((m, i) => {
        pass(P.down, m, src.t, [1 / src.w, 1 / src.h], u => gl.uniform1f(u.uTh, i ? 0 : 0.55));
        src = m;
      });
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = T.mips.length - 1; i > 0; i--)
        pass(P.up, T.mips[i - 1], T.mips[i].t, [0.5 / T.mips[i].w, 0.5 / T.mips[i].h], u => gl.uniform1f(u.uK, 0.85));
      gl.disable(gl.BLEND);
      pass(P.fin, null, T.main.t, null, un => {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, T.mips[0].t);
        gl.uniform1i(un.uBl, 1);
        gl.uniform1f(un.uB, 0.17);
        gl.uniform1f(un.uT, time);
        gl.uniform1f(un.uSp, st.still ? 0 : clamp(st.speed || 0, 0, 1));
        gl.uniform2f(un.uC, 0.5 + C.sx / 2, 0.5 + C.sy / 2);
        gl.uniform2f(un.uR, w, h);
        gl.activeTexture(gl.TEXTURE0);
      });
      return R;
    }

    /* 文字を置く位置（0〜1の画面座標）。表示する場面だけ返す */
    function labels(st, w, h) {
      const R = view(st, w, h),
        { C, s, u, q } = R,
        o = [],
        pt = portrait,
        add = (id, p, t, cls = '', a = 1) => {
          const v = project(C, p);
          const x = v[0] * 0.5 + 0.5,
            y = 0.5 - v[1] * 0.5;
          o.push({ id, x, y, t, cls, a: v[2] > 0.2 && x > -0.01 && x < 1.01 && y > -0.02 && y < 1.02 ? a : 0 });
        },
        vis = 1 - ss(0, 0.25, q),
        dn = (p, k) => p.map((x, i) => x - C.y[i] * k),
        rad = j => {
          const d = Math.max(1.2, project(C, [cur[j], cur[j + 1], cur[j + 2]])[2]);
          return Math.max((d * 0.045) / (C.f * 0.5), cur[j + 3] * 1.35);
        };
      if (vis > 0.01) {
        if (s === 0 || s === 9) {
          const e = s === 9 ? ss(0.7, 0.95, u) : 1;
          add(
            'tr',
            dn(L.tp, s === 0 ? -0.74 : -rad(D.tracked * ST) * 1.25),
            '<b>「対応についてわかりやすく解説してください」</b><span>12月11日、ChatGPTへ</span>',
            'up quote',
            vis * e,
          );
        }
        if (s === 1)
          [
            [3, 8, '3月'],
            [8, 131, '8月'],
            [10, 192, '10月'],
            [12, 253, '12月'],
          ].forEach(([m, d, t]) => {
            const p = L.arm(d, 1.9);
            p[1] = 1.2;
            add('m' + m, p, t, 'up', vis);
          });
        if (s === 3)
          L.towers.forEach(t =>
            add(
              't' + t.k,
              [t.x, t.h + 0.25, 0],
              `<b>${t.n}</b><span>${['', '先へ進める合図', '根本原因と再発防止', '一斉配布', '調査と議論の前置き', '報告の聞き直し'][t.k]}</span>`,
              'up tower',
              vis * ss(0.35, 0.7, u),
            ),
          );
        if (s === 4) {
          const k = vis * ss(0.35, 0.7, u);
          add(
            'a1',
            pt ? [0, 0, L.fp[0][1] + L.f1.d / 2 + 0.9] : [L.fp[0][0], 3.0, L.fp[0][1] - L.f1.d / 2],
            '<b>100件に8.7件</b><span>ChatGPT・Codex（877件中76件）</span>',
            (pt ? '' : 'up ') + 'amb',
            k,
          );
          add(
            'a2',
            pt ? [0, 0, L.fp[1][1] + L.f2.d / 2 + 0.5] : [L.fp[1][0], 3.0, L.fp[1][1] - L.f2.d / 2],
            '<b>100件に0.4件</b><span>Claude Code（1,346件中6件）</span>',
            (pt ? '' : 'up ') + 'teal',
            k,
          );
        }
        if (s >= 1 && s <= 4) {
          const j = D.tracked * ST;
          add('me', dn([cur[j], cur[j + 1], cur[j + 2]], rad(j) * 1.25), 'あの1件', 'me', vis * (s === 1 ? 1 : ss(0.8, 1, u)));
        }
        if (s === 6) {
          const k = vis * ss(0.93, 1, u),
            y = pt ? -0.55 : -0.4;
          add('w', [0, 9.0, 0], '「できない」の壁', 'up', vis);
          add('o0', [3.8, 4.95, 2], '<b>13</b><span>できた</span>', 'up tower one', k);
          add('o2', [-4.4, 4.95, 2], '<b>19</b><span>できないまま</span>', 'up tower one', k);
          add('o3', [-5.35, 8.1, 2], '<b>3</b><span>確認できない</span>', 'left tower', k);
          add('o4', [0.62, 7.1, 2], '<b>6</b><span>一部だけ</span>', 'right tower', k);
        }
        if (s === 7) {
          L.months.forEach((m, i) => {
            const few = m.n < 20;
            if (!few || !pt) add('n' + m.m, [m.x, -0.0, m.w / 2 + 1.0], `${m.m}月`, 'mon', vis);
            if (!few)
              add(
                'p' + m.m,
                [m.x, 1.5 + m.pc * RH + 0.5, 0],
                m.pc.toFixed(1) + (pt && i && i < 9 ? '' : '%'),
                'up pc' + (i === 0 || i === 9 ? ' key' : ''),
                vis * ss(0.05 + 0.75 * (i / 9) - 0.02, 0.12 + 0.75 * (i / 9), u),
              );
          });
        }
        if (s === 8) {
          const r = ss(0, 1, st.r || 0),
            K = ['ご依頼', 'できるようになったこと', '残っていること', '決めてほしいこと'];
          K.forEach((t, k) =>
            add(
              'k' + k,
              [-4.4, mix(L.keyY[k][0], L.keyY[k][1], r) + mix(0.1, 0.26, r), mix(0, 1.2, r)],
              t,
              'rep' + (r > 0.5 ? ' on' : ''),
              vis,
            ),
          );
        }
      }
      if (s === NS - 1 && st.ex.q >= 1 && vis > 0) {
        const e = st.ex.to;
        if (e === 0)
          [
            [3, 8, '3月'],
            [8, 131, '8月'],
            [10, 192, '10月'],
            [12, 253, '12月'],
          ].forEach(([m, d, t]) => {
            const p = L.arm(d, 2.4);
            p[1] = 1;
            add('m' + m, p, t, 'up', 1);
          });
        if (e === 1)
          L.towers.forEach(t => add('t' + t.k, [t.x, t.h + 0.25, 0], `<b>${t.n}</b><span>${TYPES[t.k]}</span>`, 'up tower', 1));
        if (e === 2) {
          '月火水木金土日'.split('').forEach((t, i) => add('w' + i, [-9.4, 0.1, (i - 3) * 1.32], t, 'mon', 1));
          for (let m = 3; m <= 12; m++) add('h' + m, [(m - 7.5) * 1.8, 0.1, 5.2], m + '月', 'mon', 1);
        }
      }
      return o;
    }
    const gateAt = u => clamp(Math.floor((-9 + u * (NG * GS + 9.5) - 2.5) / GS) + 1, 0, NG);
    function pickAt(st, w, h, x, y, r) {
      const { C } = view(st, w, h);
      let b = -1,
        bd = 1e9;
      for (let i = 0; i < N; i++) {
        if (st.ex.mask && st.ex.mask[i] < 0.5) continue;
        const j = i * ST,
          v = project(C, [cur[j], cur[j + 1], cur[j + 2]]);
        if (v[2] < 0.2) continue;
        const dx = (v[0] * 0.5 + 0.5 - x) * w,
          dy = (0.5 - v[1] * 0.5 - y) * h,
          d = Math.hypot(dx, dy);
        if (d < r) {
          const k = d + v[2] * 0.6;
          if (k < bd) {
            bd = k;
            b = i;
          }
        }
      }
      return b;
    }
    return {
      render,
      labels,
      gateAt,
      pickAt,
      items,
      types: TYPES,
      NS,
      READ,
      info: () => ({ fmt: fmt[1], g2 }),
      get L() {
        return L;
      },
      dispose() {
        kill(T && T.main);
      },
    };
  }
  root.createWorld = createWorld;
  root.decodeItems = decode;
})(typeof self !== 'undefined' ? self : globalThis);
