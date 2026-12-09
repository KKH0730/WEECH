/* ------------------------------------------------------------------
 *  avatar3d.js — 모여봐요 동물의 숲(ACNH) 풍 2.3등신 3D 아바타
 *
 *  키 약 1.35m. 통통한 볼과 둥근 삼각 버튼 코, 보드라운 점토(클레이) 질감,
 *  엔젤링 광택이 흐르는 풍성한 입체 헤어, 벨 실루엣 몸통과 벙어리 손,
 *  통통한 캔버스 운동화·메리제인·게타로 동물의 숲 주민 특유의 실루엣을 빚는다.
 *  이름표와 말풍선은 늘 카메라를 보는 스프라이트.
 * ------------------------------------------------------------------ */
import * as THREE from 'three';
import { outlineOf, ramp } from './toon.js';

/* 윗옷 · 아랫도리 · 머리카락. 색은 이름에서 뽑으므로 늘 같은 사람이 같은 옷이다.
 * 0번(윗옷)은 참여자 목록의 점 색과 화살 색으로도 쓰인다 — 자리를 바꾸지 말 것. */
const PALETTE = [
  [0xff6b5c, 0x3f8ecc, 0x4a3327],   // 빨강 셔츠
  [0x4fc3f7, 0xf2f2f2, 0x2b2a33],   // 하늘
  [0x7ddc7d, 0xe8d36a, 0x8a5a2b],   // 연두
  [0xffd166, 0x6fbf8f, 0xd9a441],   // 노랑
  [0xc792ea, 0xf2f2f2, 0x5c3f7a],   // 보라
  [0xff9ec4, 0xf7f3ea, 0xe06f9c],   // 분홍
  [0x6fe3d4, 0xf2f2f2, 0x3a3f4a],   // 민트
  [0xf2f2f2, 0x5f78e0, 0x6b4a2f],   // 흰 셔츠
  [0xffb86b, 0x7a6ad9, 0x2b2a33],   // 주황
  [0x8fa6ff, 0xf0a0b8, 0xb98a55]    // 파랑
];

export function colorOf(seed) {
  let h = 0;
  const s = String(seed);
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return PALETTE[Math.abs(h) % PALETTE.length];
}

/* ---- 색 계산 도우미 --------------------------------------------------
 *  피부색에 맞춘 코·귓바퀴 색, 머리색에 맞춘 눈썹·끈 색 등을 뽑는다.
 *  고정 주황색 코를 쓰면 어두운 피부에서 겉돌아 보이므로 피부색을 따뜻하게
 *  섞어 어느 피부톤에서도 동물의 숲 특유의 자연스러운 발그레한 코가 되게 한다. */
function chan(v, i) { return (v >> (16 - 8 * i)) & 255; }
function rgb(r, g, b) { return ((r & 255) << 16) | ((g & 255) << 8) | (b & 255); }
function shadeHex(v, k) {
  return rgb(...[0, 1, 2].map((i) => {
    const x = chan(v, i);
    return Math.max(0, Math.min(255, Math.round(k < 0 ? x * (1 + k) : x + (255 - x) * k)));
  }));
}
function mixHex(a, b, t) {
  return rgb(...[0, 1, 2].map((i) => Math.round(chan(a, i) * (1 - t) + chan(b, i) * t)));
}
function cssHex(v) { return '#' + (v >>> 0).toString(16).padStart(6, '0'); }

/* 글자를 그려 넣은 판때기 스프라이트 */
function labelSprite(text, opts) {
  const o = opts || {};
  const pad = 18, font = (o.bold ? 'bold ' : '') + (o.size || 34) + 'px "Noto Sans KR",sans-serif';
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = font;
  const lines = String(text).split('\n');
  const tw = Math.max(...lines.map((l) => probe.measureText(l).width));
  const c = document.createElement('canvas');
  c.width = Math.ceil(tw + pad * 2);
  c.height = Math.ceil(lines.length * (o.size || 34) * 1.3 + pad * 1.2);
  const g = c.getContext('2d');
  g.font = font;
  g.fillStyle = o.bg || 'rgba(22,20,28,.78)';
  g.beginPath();
  g.roundRect(0, 0, c.width, c.height, o.radius || 16);
  g.fill();
  if (o.border) {
    g.strokeStyle = o.border; g.lineWidth = 3;
    g.beginPath(); g.roundRect(1.5, 1.5, c.width - 3, c.height - 3, o.radius || 16); g.stroke();
  }
  g.fillStyle = o.fg || '#f2eee8';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => {
    g.fillText(l, c.width / 2, pad * 0.6 + (i + 0.5) * (o.size || 34) * 1.3);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthTest: false, depthWrite: false
  }));
  const scale = (o.worldHeight || 0.2) / c.height;
  spr.scale.set(c.width * scale, c.height * scale, 1);
  spr.renderOrder = 10;
  spr.userData.dispose = () => { tex.dispose(); spr.material.dispose(); };
  return spr;
}

/* ---- 동물의 숲 얼굴 텍스처 (512×512) ---------------------------------
 *  eyeKind 0~6 — 모동숲 주민 특유의 맑고 촉촉한 눈매 일곱 가지.
 *  윗눈꺼풀의 은은한 그늘 + 위아래 2단 발광 홍채 + 쌍반짝이 하이라이트 +
 *  따뜻한 갈색 속눈썹 + 은은한 눈썹 + 포근한 복숭아빛 볼터치 + 표정별 입.
 *  3D 삼각 버튼 코가 눈 아랫부분 사이(0.575)에 솟아오르므로 그 아래에
 *  미세한 부드러운 그림자를 깔아 얼굴과 자연스럽게 이어 준다. */
function faceTexture(eyeKind, shut, hairHex, skinHex) {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const kind = Math.abs(eyeKind | 0) % 7;    // 눈매 수 — PARTS.eyes 와 같아야 한다

  const IRIS = [
    0x3b8ea0,   // 0 바다 — 차분한 청록 블루
    0x3c86d6,   // 1 하루·가람 — 맑은 하늘 블루
    0x9b683b,   // 2 소라 — 따뜻한 밤색 허니브라운
    0x45a36b,   // 3 노을·담이 — 싱그러운 숲 그린
    0x5a3a26,   // 4 단추 — 깊은 초콜릿 브라운
    0x2f988c,   // 5 보리 — 앙증맞은 에메랄드 캣아이
    0x4390b8    // 6 구름 — 맑은 아쿠아 스카이
  ];
  const LINE = cssHex(mixHex(shadeHex(hairHex, -0.52), 0x4b3124, 0.65));
  const BROW = cssHex(mixHex(hairHex, 0x5c3e2e, 0.35));
  const iris = IRIS[kind];
  const CAT = kind === 5;
  const HALF_LID = kind === 0 || kind === 6;

  const EY = S * 0.455, EX = S * 0.244;
  const rx = S * 0.118, ry = S * 0.160;

  /* 1. 포근한 모동숲 복숭아빛 볼터치 — 눈 바깥 아래. 어두운 피부에서도 탁하지 않게 따뜻한 코랄 톤 */
  const darkSkin = (chan(skinHex || 0xffd8a9, 0) < 200);
  const blushRGB = darkSkin ? '236,120,104' : '248,136,128';
  const blushA = darkSkin ? 0.44 : 0.56;
  for (const sx of [-1, 1]) {
    const x = S / 2 + sx * S * 0.335, y = S * 0.648;
    const grd = g.createRadialGradient(x, y, 0, x, y, S * 0.088);
    grd.addColorStop(0, `rgba(${blushRGB},${blushA})`);
    grd.addColorStop(0.55, `rgba(${blushRGB},${blushA * 0.55})`);
    grd.addColorStop(1, `rgba(${blushRGB},0)`);
    g.fillStyle = grd;
    g.beginPath();
    g.ellipse(x, y, S * 0.088, S * 0.056, sx * -0.08, 0, Math.PI * 2);
    g.fill();
  }

  /* 2. 3D 삼각 코 밑의 은은한 접촉 음영 — 코가 얼굴에 착 붙어 보이게 한다 */
  {
    const nx = S / 2, ny = S * 0.618;
    const ng = g.createRadialGradient(nx, ny, 0, nx, ny, S * 0.058);
    ng.addColorStop(0, 'rgba(128,74,56,.18)');
    ng.addColorStop(1, 'rgba(128,74,56,0)');
    g.fillStyle = ng;
    g.beginPath();
    g.ellipse(nx, ny, S * 0.056, S * 0.032, 0, 0, Math.PI * 2);
    g.fill();
  }

  g.lineCap = 'round';
  g.lineJoin = 'round';

  /* 3. 부드러운 동물의 숲 눈썹 — 앞머리 아래 살짝 비치며 표정을 살린다 */
  g.strokeStyle = BROW;
  g.lineWidth = S * 0.017;
  g.globalAlpha = 0.72;
  for (const sx of [-1, 1]) {
    const x = S / 2 + sx * EX;
    const by = EY - ry * 1.18;
    g.beginPath();
    if (HALF_LID) {
      g.moveTo(x - sx * rx * 0.58, by + S * 0.008);
      g.quadraticCurveTo(x, by - S * 0.012, x + sx * rx * 0.62, by + S * 0.006);
    } else {
      g.moveTo(x - sx * rx * 0.52, by + S * 0.012);
      g.quadraticCurveTo(x, by - S * 0.024, x + sx * rx * 0.55, by + S * 0.016);
    }
    g.stroke();
  }
  g.globalAlpha = 1;

  /* 4. 눈 — 일곱 가지 개성 */
  for (const sx of [-1, 1]) {
    const x = S / 2 + sx * EX;
    const out = sx;

    if (shut) {
      // 감은 눈 — 모동숲 특유의 상냥하게 웃는 아치 선
      g.strokeStyle = LINE;
      g.lineWidth = S * 0.025;
      g.beginPath();
      g.moveTo(x - rx * 0.84, EY + ry * 0.10);
      g.quadraticCurveTo(x, EY - ry * 0.42, x + rx * 0.84, EY + ry * 0.10);
      g.stroke();
      continue;
    }

    if (CAT) {
      /* 고양이 눈매 (보리) — 눈꼬리가 살짝 올라간 모동숲 아몬드 캣아이 */
      const rxC = rx * 1.08, ryC = ry * 0.88;
      const xin = x - out * rxC * 0.94, yin = EY + ryC * 0.34;
      const xout = x + out * rxC * 1.02, yout = EY - ryC * 0.34;
      const path = () => {
        g.beginPath();
        g.moveTo(xin, yin);
        g.bezierCurveTo(x - out * rxC * 0.42, EY - ryC * 1.20, x + out * rxC * 0.45, EY - ryC * 1.12, xout, yout);
        g.quadraticCurveTo(x + out * rxC * 0.12, EY + ryC * 0.94, xin, yin);
        g.closePath();
      };
      g.fillStyle = '#fffefd';
      path(); g.fill();
      g.save();
      path(); g.clip();
      const irC = rxC * 0.72;
      const cx = x - out * rxC * 0.04, cy = EY + ryC * 0.14;
      // 2단 홍채 그라데이션 (위 깊고, 아래 맑게 빛난다)
      const ig = g.createLinearGradient(cx, cy - irC, cx, cy + irC);
      ig.addColorStop(0, cssHex(shadeHex(iris, -0.35)));
      ig.addColorStop(0.55, cssHex(iris));
      ig.addColorStop(1, cssHex(shadeHex(iris, 0.32)));
      g.fillStyle = ig;
      g.beginPath(); g.arc(cx, cy, irC, 0, Math.PI * 2); g.fill();
      // 동공
      g.fillStyle = cssHex(shadeHex(iris, -0.68));
      g.beginPath(); g.ellipse(cx, cy - irC * 0.02, irC * 0.46, irC * 0.54, 0, 0, Math.PI * 2); g.fill();
      // 윗눈꺼풀 은은한 그림자
      g.fillStyle = 'rgba(72,48,38,.16)';
      g.fillRect(x - rxC * 1.2, EY - ryC * 1.2, rxC * 2.4, ryC * 0.56);
      // 쌍반짝이 하이라이트
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(cx - irC * 0.34, cy - irC * 0.34, irC * 0.28, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(cx + irC * 0.30, cy + irC * 0.30, irC * 0.12, 0, Math.PI * 2); g.fill();
      g.restore();

      // 윗눈꺼풀 아이라인 + 앙증맞은 눈꼬리 윙
      g.strokeStyle = LINE;
      g.lineWidth = S * 0.027;
      g.beginPath();
      g.moveTo(xin, yin);
      g.bezierCurveTo(x - out * rxC * 0.42, EY - ryC * 1.20, x + out * rxC * 0.45, EY - ryC * 1.12, xout, yout);
      g.lineTo(xout + out * S * 0.032, yout - S * 0.028);
      g.stroke();
      continue;
    }

    /* 모동숲 정통 둥근 아치 눈 — 윗선은 부드러운 아치, 아랫선은 둥근 완만선(밑 테두리 없음) */
    const rxA = rx * (kind === 3 ? 1.05 : 1.0);
    const ryA = ry * (kind === 6 ? 0.94 : (kind === 0 ? 0.90 : 1.02));
    const L = x - rxA, R = x + rxA;
    const T = HALF_LID ? (EY - ryA * 0.72) : (EY - ryA);
    const B = EY + ryA * 0.86;
    const rad = HALF_LID ? rxA * 0.70 : rxA * 0.95;

    const path = () => {
      g.beginPath();
      g.moveTo(L, B - ryA * 0.10);
      g.lineTo(L, T + rad);
      g.quadraticCurveTo(L, T, L + rad, T);
      g.lineTo(R - rad, T);
      g.quadraticCurveTo(R, T, R, T + rad);
      g.lineTo(R, B - ryA * 0.10);
      g.quadraticCurveTo(x, B + ryA * 0.10, L, B - ryA * 0.10);
      g.closePath();
    };

    // 순백 흰자
    g.fillStyle = '#fffefd';
    path(); g.fill();

    g.save();
    path(); g.clip();

    // 모동숲 2단 그라데이션 홍채 — 위가 깊고 아래 초승달이 맑게 빛난다
    const isDanchu = kind === 4;
    const irX = rxA * (isDanchu ? 0.76 : (kind === 3 ? 0.84 : 0.80));
    const irY = isDanchu ? ryA * 0.78 : irX * 1.04;
    const cx = x - out * rxA * (isDanchu ? 0.20 : 0.13);
    const cy = B - irY * 0.82;

    const ig = g.createLinearGradient(cx, cy - irY, cx, cy + irY);
    ig.addColorStop(0, cssHex(shadeHex(iris, -0.34)));
    ig.addColorStop(0.54, cssHex(iris));
    ig.addColorStop(1, cssHex(shadeHex(iris, 0.34)));
    g.fillStyle = ig;
    g.beginPath(); g.ellipse(cx, cy, irX, irY, 0, 0, Math.PI * 2); g.fill();

    // 아래쪽 맑은 초승달 광채
    g.fillStyle = 'rgba(255,255,255,.26)';
    g.beginPath(); g.ellipse(cx, cy + irY * 0.44, irX * 0.62, irY * 0.28, 0, 0, Math.PI * 2); g.fill();

    // 깊은 동공
    g.fillStyle = cssHex(shadeHex(iris, -0.68));
    g.beginPath(); g.ellipse(cx, cy - irY * 0.02, irX * 0.47, irY * 0.48, 0, 0, Math.PI * 2); g.fill();

    // 윗눈꺼풀 은은한 그림자 띠 (눈이 구면 위에 입체적으로 들어앉아 보인다)
    const sg = g.createLinearGradient(x, T, x, T + ryA * 0.52);
    sg.addColorStop(0, 'rgba(72,48,38,.22)');
    sg.addColorStop(1, 'rgba(72,48,38,0)');
    g.fillStyle = sg;
    g.fillRect(L - 4, T - 4, (R - L) + 8, ryA * 0.56);

    // 큰 원형 반짝점 + 작은 보조 반짝점
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(cx - irX * 0.28, cy - irY * 0.34, irX * 0.28, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(cx + irX * 0.30, cy + irY * 0.28, irX * 0.12, 0, Math.PI * 2); g.fill();
    g.restore();

    // 윗눈꺼풀 따뜻한 갈색 테두리 (하단 선 없음)
    g.strokeStyle = LINE;
    g.lineWidth = S * 0.027;
    g.beginPath();
    g.moveTo(L, T + rad * 1.12);
    g.lineTo(L, T + rad);
    g.quadraticCurveTo(L, T, L + rad, T);
    g.lineTo(R - rad, T);
    g.quadraticCurveTo(R, T, R, T + rad);
    g.lineTo(R, T + rad * 1.12);
    g.stroke();

    // 눈꼬리 바깥쪽에 앙증맞은 속눈썹 1~2가닥
    const lashN = (HALF_LID || kind === 4) ? 1 : 2;
    g.lineWidth = S * 0.020;
    const edgeX = out > 0 ? R : L;
    for (let k = 0; k < lashN; k++) {
      const lx0 = edgeX - out * (k * rxA * 0.14);
      const ly0 = T + rad * (0.90 - k * 0.35);
      g.beginPath();
      g.moveTo(lx0, ly0);
      g.lineTo(lx0 + out * S * 0.036, ly0 - S * (0.016 + k * 0.015));
      g.stroke();
    }
  }

  /* 5. 입 — 코 아래(0.755)에 표정별 동물의 숲 입매 */
  const mx = S / 2, my = S * 0.755;
  g.strokeStyle = LINE;
  g.lineWidth = S * 0.022;
  if (CAT) {
    // 보리 — 앙증맞은 고양이 ω 미소
    const w = S * 0.056;
    g.beginPath();
    g.moveTo(mx - w, my - S * 0.004);
    g.quadraticCurveTo(mx - w * 0.48, my + S * 0.044, mx, my + S * 0.004);
    g.quadraticCurveTo(mx + w * 0.48, my + S * 0.044, mx + w, my - S * 0.004);
    g.stroke();
  } else if (kind === 1 || kind === 2 || kind === 3) {
    // 하루·소라·노을·가람·담이 — 동물의 숲 대표 발랄한 D자 미소 (안쪽 살구핑크)
    const w = S * 0.058, h = S * 0.054;
    g.fillStyle = '#e67c7e';
    g.beginPath();
    g.moveTo(mx - w, my - S * 0.006);
    g.quadraticCurveTo(mx, my + S * 0.008, mx + w, my - S * 0.006);
    g.quadraticCurveTo(mx, my + h * 1.45, mx - w, my - S * 0.006);
    g.closePath();
    g.fill();
    g.fillStyle = '#f5a5a7';
    g.beginPath();
    g.ellipse(mx, my + h * 0.62, w * 0.56, h * 0.28, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = LINE;
    g.lineWidth = S * 0.018;
    g.beginPath();
    g.moveTo(mx - w, my - S * 0.006);
    g.quadraticCurveTo(mx, my + S * 0.008, mx + w, my - S * 0.006);
    g.quadraticCurveTo(mx, my + h * 1.45, mx - w, my - S * 0.006);
    g.stroke();
  } else {
    // 바다·단추·구름 — 포근하고 상냥한 U자 미소
    g.beginPath();
    g.moveTo(mx - S * 0.054, my - S * 0.006);
    g.quadraticCurveTo(mx, my + S * 0.052, mx + S * 0.054, my - S * 0.006);
    g.stroke();
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/* ---- 머리 모양 ------------------------------------------------------
 *  모동숲 특유의 '포동포동 찹쌀떡' 두상 —
 *  정수리는 둥글고 풍성하며, 눈 아래 양 볼(t 0.64)이 옆으로 부드럽게 볼록하고,
 *  턱 밑은 동그랗게 여며져 어느 각도에서 봐도 인형처럼 사랑스럽다.
 *  머리카락(longHair)도 같은 함수를 써서 볼이 옆머리를 뚫지 않게 한다. */
function headProf(th) {
  const t = th / Math.PI;
  const topT = Math.max(0, 1 - t / 0.44);
  const topNarrow = 1 - 0.048 * topT * topT;
  const cheek = 1 + 0.112 * Math.exp(-(((t - 0.64) / 0.21) ** 2));
  const chin = 1 - 0.132 * Math.max(0, (t - 0.80) / 0.20) ** 1.55;
  return topNarrow * cheek * chin;
}

function headShape(r, patch) {
  const q = patch || { p0: 0, pLen: Math.PI * 2, t0: 0, tLen: Math.PI, mul: 1 };
  const NP = patch ? 42 : 48, NT = patch ? 28 : 36;
  const pos = [], nor = [], uv = [], idx = [];
  for (let it = 0; it <= NT; it++) {
    const th = q.t0 + (it / NT) * q.tLen;
    const rr = r * headProf(th) * (q.mul || 1);
    for (let ip = 0; ip <= NP; ip++) {
      const phi = q.p0 + (ip / NP) * q.pLen;
      const sx = Math.sin(th) * Math.sin(phi);
      const sy = Math.cos(th);
      const sz = Math.sin(th) * Math.cos(phi);
      pos.push(sx * rr * HEAD_SX, sy * rr * HEAD_SY, sz * rr * HEAD_SZ);
      nor.push(sx, sy, sz);
      uv.push(ip / NP, 1 - it / NT);
    }
  }
  for (let it = 0; it < NT; it++) for (let ip = 0; ip < NP; ip++) {
    const i0 = it * (NP + 1) + ip;
    idx.push(i0, i0 + NP + 1, i0 + 1, i0 + 1, i0 + NP + 1, i0 + NP + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/* ---- 모동숲 시그니처 3D 둥근 삼각 버튼 코 ---------------------------
 *  동그란 구를 그대로 붙이면 코가 납작한 점처럼 보인다.
 *  위를 살짝 좁히고 아랫단을 둥글게 넓혀 앞으로 톡 솟아오른
 *  동물의 숲 특유의 부드러운 삼각(딸기/부리형) 버튼 코를 깎는다. */
function acnhNoseGeo() {
  const g = new THREE.SphereGeometry(0.031, 18, 14);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const yn = y / 0.031;                        // -1(아래) ~ +1(위)
    // 위로 갈수록 좁아지는 삼각 실루엣 + 아래는 포동포동 둥글게
    const triX = 1.08 - 0.58 * Math.max(0, yn + 0.22);
    x *= Math.max(0.28, triX);
    // 앞쪽(+z) 코끝은 아래쪽에서 더 볼록하게 톡 솟는다
    if (z > 0) {
      const tip = Math.exp(-(((yn + 0.16) / 0.72) ** 2));
      z *= 1.18 + 0.44 * tip;
    } else {
      z *= 0.65;
    }
    y *= 0.98;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

/* ---- 머리카락 기하 합치기 -------------------------------------------
 *  앞머리·옆머리·정수리 가닥들을 주 헤어 메시에 한 번에 합치면
 *  드로우콜이 줄어들고, 흔들림 가중치(sway=0)를 그대로 유지한 채
 *  단발·긴머리·양갈래·더벅머리 모두 풍성한 입체 앞머리를 가질 수 있다. */
function mergeHairGeos(baseGeo, extras) {
  if (!extras || !extras.length) return baseGeo;
  const all = [baseGeo, ...extras];
  let totalV = 0, totalI = 0;
  for (const g of all) {
    totalV += g.attributes.position.count;
    totalI += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(totalV * 3);
  const nor = new Float32Array(totalV * 3);
  const uv = new Float32Array(totalV * 2);
  const sway = new Float32Array(totalV);
  const idx = new Uint32Array(totalI);
  let vOff = 0, iOff = 0;
  for (const g of all) {
    const p = g.attributes.position;
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.normal;
    const u = g.attributes.uv;
    const s = g.attributes.sway;
    pos.set(p.array, vOff * 3);
    nor.set(n.array, vOff * 3);
    if (u) uv.set(u.array, vOff * 2);
    if (s) sway.set(s.array, vOff);
    if (g.index) {
      const arr = g.index.array;
      for (let k = 0; k < arr.length; k++) idx[iOff + k] = arr[k] + vOff;
      iOff += arr.length;
    } else {
      for (let k = 0; k < p.count; k++) idx[iOff + k] = k + vOff;
      iOff += p.count;
    }
    vOff += p.count;
    if (g !== baseGeo) g.dispose();
  }
  baseGeo.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('sway', new THREE.BufferAttribute(sway, 1));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.userData.rest = Float32Array.from(pos);
  return out;
}

/* ---- 긴 생머리 · 단발 · 올림머리 · 리프컷 · 반묶음 기본 덮개 --------
 *  겉면·속면·밑단을 모두 짜서 두께가 느껴지는 머리카락 덩어리를 만든다.
 *  u 0 ~ 0.42 는 두피를 감싸고, u 0.42 ~ 1 은 아래로 자연스럽게 흐른다. */
function longHair(rIn, rOut, len, capMul, rampW, hemY, sculpt) {
  const CM = capMul || 1;
  const RW = rampW || 0.42;
  const LEAF = sculpt === 'leaf';
  const WOLF = sculpt === 'wolf';
  const BUN = sculpt === 'bun';
  const NP = BUN ? 160 : 60, NU = 20;
  const pos = [], nor = [], uv = [], idx = [], sway = [];
  const SPLIT = 0.42;
  const wrapPhi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  const capAt = (phi) => {
    const f = Math.cos(phi);
    let base = (Math.PI * 0.40 + Math.PI * 0.02 * Math.max(0, f) * Math.abs(f)
                               + Math.PI * 0.16 * Math.max(0, -f) * Math.abs(f)) * CM;
    if (BUN) {
      /* 모동숲 올림머리 — 앞은 사각 일자 3블록 풀뱅, 옆은 귀 앞을 감싸고
       * 귀 위를 매끈한 아치로 넘어간 뒤, 뒤통수 목덜미(0.77π)까지 꽉 감싼다. */
      const p0 = wrapPhi(phi);
      const ap = Math.abs(p0);
      const sm = (a, b, x) => {
        const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
        return t * t * (3 - 2 * t);
      };
      const BANG_TH = Math.PI * 0.468;
      const TEMPLE_TH = Math.PI * 0.432;
      if (ap <= 0.56) {
        const edge = Math.min(1, Math.max(0, (ap - 0.50) / 0.06));
        base = BANG_TH * (1 - edge) + TEMPLE_TH * edge;
        const slit = (c) => Math.max(0, 1 - Math.abs(p0 - c) / 0.042);
        base -= 0.34 * (slit(-0.18) + slit(0.18));
      } else {
        const toBack = sm(1.68, 2.38, ap);
        base = TEMPLE_TH * (1 - toBack) + Math.PI * 0.77 * toBack;
        base += 0.34 * Math.exp(-(((ap - 1.18) / 0.22) ** 2));
        base -= 0.14 * Math.exp(-(((ap - 1.56) / 0.20) ** 2));
        base -= 0.04 * Math.exp(-(((Math.PI - ap) / 0.38) ** 2));
      }
    } else if (LEAF) {
      // 리프컷 — 6:4 가르마 자리에서 이마선이 부드럽게 갈라지고 옆·뒷목은 포근하게 덮인다
      const dp = wrapPhi(phi + 0.18);
      base -= 0.10 * Math.exp(-((dp / 0.32) ** 2));
      const ap = Math.abs(wrapPhi(phi));
      base += 0.16 * Math.exp(-(((ap - 1.28) / 0.36) ** 2));   // 귀 위·옆 풍성한 레이어드
    } else if (WOLF) {
      // 반묶음 — 귀 옆이 휑하게 비지 않도록 옆통수·뒷머리를 넉넉히 감싼다
      const ap = Math.abs(wrapPhi(phi));
      base -= 0.08 * Math.exp(-((ap / 0.28) ** 2));
      base += 0.24 * Math.exp(-(((ap - 1.38) / 0.46) ** 2));
      base += 0.18 * Math.max(0, -f);
    }
    return base;
  };

  const dropAt = (phi) => {
    if (BUN) return 0;
    const f = Math.cos(phi);
    const back = (1 - f) / 2;
    if (hemY !== undefined) {
      const o = Math.min(1, Math.max(0, (back - 0.105) / 0.02));
      const e = o * o * (3 - 2 * o);
      const th = capAt(phi);
      const capY = Math.cos(th) * rOut * headProf(th) * HEAD_SY;
      return Math.max(0, capY - hemY) * e;
    }
    const t = Math.min(1, back / RW);
    let d = len * (t * t * (3 - 2 * t));
    if (WOLF) {
      // 반묶음 — 귀 뒤에서 목덜미까지 포근한 중단발 길이로 자연스럽게 내려온다
      d *= Math.min(1, Math.max(0, (back - 0.18) / 0.55));
    }
    return d;
  };

  const sheet = (r, flip) => {
    const base0 = pos.length / 3;
    for (let iu = 0; iu <= NU; iu++) {
      const u = iu / NU;
      for (let ip = 0; ip <= NP; ip++) {
        const phi = (ip / NP) * Math.PI * 2;
        const tMax = capAt(phi), drop = dropAt(phi);
        let x, y, z, nx, ny, nz;
        if (BUN || u <= SPLIT || drop < 1e-4) {
          const uFrac = BUN ? u : Math.min(u, SPLIT) / SPLIT;
          const th = uFrac * tMax;
          const sx = Math.sin(th) * Math.sin(phi);
          const sy = Math.cos(th);
          const sz = Math.sin(th) * Math.cos(phi);
          let rr = r * headProf(th);
          if (!flip && BUN) {
            const p0 = wrapPhi(phi);
            const ap = Math.abs(p0);
            const frontW = Math.max(0, 1 - ap / 0.74);
            const sDip = Math.max(0, 1 - Math.abs(p0 + 0.18) / 0.05)
              + Math.max(0, 1 - Math.abs(p0 - 0.18) / 0.05);
            const puff = (0.028 * Math.sin(uFrac * Math.PI * 0.85) + 0.014 * uFrac * uFrac) * frontW;
            const topW = Math.max(0, 1 - th / (Math.PI * 0.36));
            const sideBack = Math.min(1, Math.max(0, (ap - 0.56) / 0.32));
            const napeT = Math.max(0, (uFrac - 0.72) / 0.28);
            const napeBlend = sideBack * napeT * napeT;
            const rEff = r * (1 - napeBlend) + (rIn * 1.012) * napeBlend;
            const backFill = 0.020 * sideBack * Math.sin(uFrac * Math.PI);
            rr = rEff * headProf(th) * (1 + puff - 0.022 * sDip * frontW * uFrac + 0.012 * topW * topW + backFill);
          } else if (!flip && (WOLF || LEAF)) {
            // 풍성하고 폭신한 모동숲 정수리·옆통수 볼륨
            const topW = Math.max(0, 1 - th / (Math.PI * 0.48));
            rr *= 1 + (WOLF ? 0.055 : 0.050) * topW * topW + 0.018 * Math.sin(uFrac * Math.PI);
          } else if (!flip) {
            // 일반 머리도 정수리가 포근하게 도톰하다
            const topW = Math.max(0, 1 - th / (Math.PI * 0.42));
            rr *= 1 + 0.030 * topW * topW;
          }
          x = sx * rr * HEAD_SX; y = sy * rr * HEAD_SY; z = sz * rr * HEAD_SZ;
          nx = sx; ny = sy; nz = sz;
        } else {
          const v = (u - SPLIT) / (1 - SPLIT);
          const sx = Math.sin(tMax) * Math.sin(phi);
          const sy = Math.cos(tMax);
          const sz = Math.sin(tMax) * Math.cos(phi);
          const rr = r * headProf(tMax);
          let taper;
          if (hemY !== undefined) {
            // 모동숲 C컬 단발 — 뺨·귀를 포근히 덮으며 내려오다 턱선에서 동글게 안으로 말린다
            const bell = 0.085 * Math.min(1, v * 2.4);
            const roll = Math.max(0, (v - 0.54) / 0.46);
            taper = 1 + bell - 0.21 * roll * roll;
          } else if (LEAF) {
            taper = 1 + 0.03 * Math.sin(v * Math.PI) - 0.16 * v * v;
          } else if (WOLF) {
            taper = 1 + 0.02 * Math.sin(v * Math.PI) - 0.16 * v * v;
          } else {
            taper = 1 + 0.035 * Math.sin(v * Math.PI) - 0.07 * v;
          }
          x = sx * rr * HEAD_SX * taper;
          y = sy * rr * HEAD_SY - drop * v;
          z = sz * rr * HEAD_SZ * taper;
          const h = Math.hypot(sx, sz) || 1;
          nx = sx / h; ny = -0.22; nz = sz / h;
        }
        pos.push(x, y, z);
        nor.push(flip ? -nx : nx, flip ? -ny : ny, flip ? -nz : nz);
        uv.push(ip / NP, 1 - u);
        const w = u <= SPLIT ? 0 : Math.pow((u - SPLIT) / (1 - SPLIT), 1.4);
        sway.push(w * (drop > 1e-4 ? 1 : 0));
      }
    }
    for (let iu = 0; iu < NU; iu++) for (let ip = 0; ip < NP; ip++) {
      const i0 = base0 + iu * (NP + 1) + ip;
      const i1 = i0 + 1, i2 = i0 + NP + 1, i3 = i2 + 1;
      if (flip) idx.push(i0, i1, i2, i1, i3, i2);
      else idx.push(i0, i2, i1, i1, i2, i3);
    }
    return base0;
  };
  const o = sheet(rOut, false), i = sheet(rIn, true);
  const last = NU * (NP + 1);
  for (let ip = 0; ip < NP; ip++) {
    idx.push(o + last + ip, i + last + ip, o + last + ip + 1,
             o + last + ip + 1, i + last + ip, i + last + ip + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('sway', new THREE.Float32BufferAttribute(sway, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.userData.rest = Float32Array.from(g.attributes.position.array);
  return g;
}

/* ---- 끝이 가늘어지는 입체 머리카락 가닥 (UV 포함) -------------------
 *  소시지 캡슐이나 동그란 구 대신, 두상 곡면을 따라 부드럽게 감기고
 *  끝이 날렵하게 모이는 리본형 머리카락 가닥을 짠다.
 *  UV 를 함께 심어 엔젤링 머릿결 텍스처가 가닥 결대로 매끈히 흐른다. */
function headPt(th, phi, mul) {
  const rr = HEAD_R * headProf(th) * mul;
  return new THREE.Vector3(
    Math.sin(th) * Math.sin(phi) * rr * HEAD_SX,
    Math.cos(th) * rr * HEAD_SY,
    Math.sin(th) * Math.cos(phi) * rr * HEAD_SZ
  );
}

function taperedLock(pts, maxW, maxT, opts) {
  const o = opts || {};
  const curve = new THREE.CatmullRomCurve3(pts);
  const NS = o.ns || 18, NC = o.nc || 12;
  const pos = [], uv = [], idx = [];
  const origin = new THREE.Vector3(0, 0.02, 0);
  const tmpN = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpP = new THREE.Vector3();
  const bulge = o.bulge || 0;      // 양갈래·옆갈래처럼 중간이 살짝 볼록한 모양
  const wPow = o.wPow || 0.72;
  const tPow = o.tPow || 0.82;

  for (let is = 0; is <= NS; is++) {
    const u = is / NS;
    const p = curve.getPoint(u);
    const tan = curve.getTangent(u).normalize();
    tmpN.copy(p).sub(origin);
    if (tmpN.lengthSq() < 1e-6) tmpN.set(0, 1, 0);
    tmpN.normalize();
    tmpN.addScaledVector(tan, -tmpN.dot(tan));
    if (tmpN.lengthSq() < 1e-6) tmpN.set(0, 0, 1);
    tmpN.normalize();
    tmpB.crossVectors(tan, tmpN).normalize();

    const env = bulge
      ? Math.pow(Math.sin(Math.min(1, u) * Math.PI), 0.55) * (1 - 0.18 * u) + 0.16 * (1 - u)
      : Math.pow(1 - u, wPow);
    const w = maxW * Math.max(0.02, env);
    const t = maxT * Math.max(0.02, bulge ? env * 0.92 : Math.pow(1 - u, tPow));

    for (let ic = 0; ic <= NC; ic++) {
      const a = (ic / NC) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      tmpP.copy(p).addScaledVector(tmpB, ca * w).addScaledVector(tmpN, sa * t);
      pos.push(tmpP.x, tmpP.y, tmpP.z);
      uv.push(ic / NC, 1 - u);
    }
  }
  for (let is = 0; is < NS; is++) {
    for (let ic = 0; ic < NC; ic++) {
      const i0 = is * (NC + 1) + ic;
      const i1 = i0 + 1, i2 = i0 + NC + 1, i3 = i2 + 1;
      idx.push(i0, i2, i1, i1, i2, i3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* 이마를 포근히 덮는 모동숲 풍성한 앞머리 가닥 묶음 생성기 */
function bangCluster(specs, baseR) {
  const P = Math.PI;
  const geos = [];
  for (const [p0, p1, thEnd, w, t] of specs) {
    const pm = (p0 + p1) * 0.5;
    const pts = [
      headPt(0.14 * P, p0, baseR * 0.96),
      headPt(0.28 * P, pm, baseR * 1.03),
      headPt(thEnd * 0.78 * P, p1 * 0.92 + pm * 0.08, baseR * 1.045),
      headPt(thEnd * P, p1, baseR * 1.01)
    ];
    geos.push(taperedLock(pts, w, t, { ns: 14, nc: 10, wPow: 0.55, tPow: 0.75 }));
  }
  return geos;
}

/* ---- 천 짜기 ---------------------------------------------------------
 *  캡슐의 v 를 높이에 비례하게 다시 매겨(evenV) 가슴 무늬가 뭉개지지 않게 한다. */
function evenV(geo) {
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < lo) lo = y;
    if (y > hi) hi = y;
  }
  for (let i = 0; i < pos.count; i++) uv.setY(i, (pos.getY(i) - lo) / (hi - lo));
  uv.needsUpdate = true;
  return geo;
}

/* 몸통에서 실제로 눈에 보이는 천의 범위 — test/client_test.mjs 의 BAND([0.2, 0.95]) 안쪽 */
const SEEN = { y0: 0.24, y1: 0.86, xr: 0.22 };

function clothTexture(style, colorHex) {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const hex = '#' + (colorHex >>> 0).toString(16).padStart(6, '0');
  const shade = (f) => {
    const r = Math.min(255, (colorHex >> 16 & 255) * f);
    const gg = Math.min(255, (colorHex >> 8 & 255) * f);
    const b = Math.min(255, (colorHex & 255) * f);
    return 'rgb(' + (r | 0) + ',' + (gg | 0) + ',' + (b | 0) + ')';
  };
  g.fillStyle = hex;
  g.fillRect(0, 0, S, S);

  const ty = (t) => (SEEN.y0 + (SEEN.y1 - SEEN.y0) * t) * S;
  const tx = (t) => (0.5 + t * SEEN.xr) * S;
  const th = (a, b) => ty(b) - ty(a);

  const line = (x1, y1, x2, y2, col, w) => {
    g.strokeStyle = col; g.lineWidth = w;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  };
  const band = (a, b, f) => { g.fillStyle = shade(f); g.fillRect(0, ty(a), S, th(a, b)); };
  const rib = (a, b, f) => {
    band(a, b, f);
    g.fillStyle = 'rgba(0,0,0,.09)';
    for (let x = 0; x < S; x += 5) g.fillRect(x, ty(a), 2, th(a, b));
  };

  if (style === 1) {
    /* 맨투맨 — 목 밑 V 삽입 · 가슴 별 로고 · 밑단 시보리 */
    g.fillStyle = shade(0.8);
    g.beginPath();
    g.moveTo(tx(-0.34), ty(0));
    g.lineTo(tx(0.34), ty(0));
    g.lineTo(tx(0), ty(0.2));
    g.closePath(); g.fill();

    g.fillStyle = 'rgba(255,253,246,.96)';
    const R1 = S * 0.078, R2 = S * 0.032, sy = ty(0.36), sx = tx(0);
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? R2 : R1;
      const a = -Math.PI / 2 + i * Math.PI / 5;
      g[i ? 'lineTo' : 'moveTo'](sx + Math.cos(a) * r, sy + Math.sin(a) * r);
    }
    g.closePath(); g.fill();
    rib(0.85, 1, 0.72);

  } else if (style === 2) {
    /* 후드티 — 모자 끈 · 캥거루 주머니 · 밑단 시보리 */
    g.fillStyle = 'rgba(252,250,245,.98)';
    g.fillRect(tx(-0.3), ty(0), S * 0.022, th(0, 0.3));
    g.fillRect(tx(0.25), ty(0), S * 0.022, th(0, 0.3));
    g.fillStyle = 'rgba(135,125,110,.95)';
    g.fillRect(tx(-0.31), ty(0.28), S * 0.03, th(0, 0.06));
    g.fillRect(tx(0.24), ty(0.28), S * 0.03, th(0, 0.06));

    g.fillStyle = shade(0.76);
    g.beginPath();
    g.moveTo(tx(-0.62), ty(0.42));
    g.lineTo(tx(0.62), ty(0.42));
    g.lineTo(tx(0.78), ty(0.86));
    g.lineTo(tx(-0.78), ty(0.86));
    g.closePath(); g.fill();
    line(tx(-0.62), ty(0.42), tx(0.62), ty(0.42), shade(0.58), 2.4);
    line(tx(-0.62), ty(0.42), tx(-0.78), ty(0.86), shade(0.58), 2.2);
    line(tx(0.62), ty(0.42), tx(0.78), ty(0.86), shade(0.58), 2.2);
    g.fillStyle = shade(0.90);
    g.fillRect(tx(-0.62), ty(0.42), tx(0.62) - tx(-0.62), th(0, 0.06));
    rib(0.86, 1, 0.70);

  } else if (style === 3) {
    /* 빈티지 워싱 데님 자켓 (오픈 레이어드 + 실버 체인 목걸이) */
    const stitch = 'rgba(234,216,172,.88)';
    const seam = shade(0.62);

    const wash = g.createRadialGradient(tx(0), ty(0.38), S * 0.02, tx(0), ty(0.38), S * 0.24);
    wash.addColorStop(0, 'rgba(170,192,224,.22)');
    wash.addColorStop(1, 'rgba(170,192,224,0)');
    g.fillStyle = wash;
    g.fillRect(0, ty(0.05), S, th(0.05, 0.85));

    band(0, 0.16, 1.12);
    line(0, ty(0.16), S, ty(0.16), seam, 2.4);
    line(0, ty(0.185), S, ty(0.185), stitch, 1.2);

    for (let sg = -1; sg <= 1; sg += 2) {
      line(tx(sg * 0.44), ty(0.16), tx(sg * 0.74), ty(0.86), seam, 2.2);
      line(tx(sg * 0.49), ty(0.16), tx(sg * 0.79), ty(0.86), stitch, 1);
    }

    for (let sg = -1; sg <= 1; sg += 2) {
      const px = tx(sg * 0.58), w = S * 0.05;
      g.fillStyle = shade(0.9);
      g.fillRect(px - w, ty(0.16), w * 2, th(0.16, 0.54));
      g.fillStyle = shade(1.08);
      g.beginPath();
      g.moveTo(px - w, ty(0.16));
      g.lineTo(px + w, ty(0.16));
      g.lineTo(px + w, ty(0.35));
      g.lineTo(px, ty(0.46));
      g.lineTo(px - w, ty(0.35));
      g.closePath(); g.fill();
      g.strokeStyle = stitch; g.lineWidth = 1.1; g.stroke();
      g.fillStyle = 'rgba(232,236,242,.95)';
      g.beginPath(); g.arc(px, ty(0.35), S * 0.011, 0, 6.2832); g.fill();
    }

    g.fillStyle = '#f6f3ee';
    g.fillRect(tx(-0.18), ty(0), tx(0.18) - tx(-0.18), th(0, 0.94));
    for (let sg = -1; sg <= 1; sg += 2) {
      line(tx(sg * 0.2), ty(0), tx(sg * 0.2), ty(0.92), seam, 2.4);
      line(tx(sg * 0.24), ty(0), tx(sg * 0.24), ty(0.86), stitch, 1);
    }
    g.fillStyle = 'rgba(224,230,238,.96)';
    for (let i = 0; i < 4; i++) {
      g.beginPath(); g.arc(tx(0.28), ty(0.14 + i * 0.2), S * 0.013, 0, 6.2832); g.fill();
    }
    g.strokeStyle = '#c8d2de';
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(tx(-0.14), ty(0.02));
    g.quadraticCurveTo(tx(0), ty(0.34), tx(0.14), ty(0.02));
    g.stroke();
    g.fillStyle = '#e4ebf4';
    g.fillRect(tx(-0.022), ty(0.22), tx(0.022) - tx(-0.022), th(0.22, 0.34));

    band(0.86, 1, 0.85);
    line(0, ty(0.86), S, ty(0.86), seam, 2.2);
    line(0, ty(0.885), S, ty(0.885), stitch, 1.1);

  } else if (style === 4) {
    /* 블라우스 — 앞 단춧줄 · 흩뿌린 다섯잎 꽃 */
    for (let i = 0; i < 16; i++) {
      const fx = ((i * 61 + 13) % 100) / 100 * S;
      const fy = ty(((i * 37) % 95) / 100);
      const fr = S * 0.023;
      g.fillStyle = 'rgba(255,253,248,.96)';
      for (let k = 0; k < 5; k++) {
        const a = k * 1.2566;
        g.beginPath();
        g.ellipse(fx + Math.cos(a) * fr, fy + Math.sin(a) * fr, fr * 0.85, fr * 0.6, a, 0, 6.2832);
        g.fill();
      }
      g.fillStyle = '#edc45e';
      g.beginPath(); g.arc(fx, fy, fr * 0.46, 0, 6.2832); g.fill();
    }
    g.fillStyle = shade(1.07);
    g.fillRect(tx(-0.11), 0, tx(0.11) - tx(-0.11), S);
    g.fillStyle = 'rgba(255,255,255,.92)';
    for (let i = 0; i < 5; i++) {
      g.beginPath(); g.arc(tx(0), ty(0.08 + i * 0.21), S * 0.013, 0, 6.2832); g.fill();
    }
  } else if (style === 6) {
    /* 고양이 티 — 가슴 한가운데 고양이 얼굴, 허리께 양옆에 발자국 */
    const ink = '#4a3a30';
    const cx = tx(0), cyf = ty(0.42), r = S * 0.1;
    g.strokeStyle = ink;
    g.lineWidth = S * 0.014;
    g.beginPath(); g.ellipse(cx, cyf, r, r * 0.88, 0, 0, 6.2832); g.stroke();
    for (const sg of [-1, 1]) {
      g.beginPath();
      g.moveTo(cx + sg * r * 0.38, cyf - r * 0.76);
      g.lineTo(cx + sg * r * 0.82, cyf - r * 1.28);
      g.lineTo(cx + sg * r * 0.95, cyf - r * 0.5);
      g.stroke();
    }
    g.lineWidth = S * 0.012;
    for (const sg of [-1, 1]) {
      g.beginPath();
      g.moveTo(cx + sg * r * 0.52, cyf - r * 0.12);
      g.quadraticCurveTo(cx + sg * r * 0.32, cyf + r * 0.06, cx + sg * r * 0.12, cyf - r * 0.12);
      g.stroke();
    }
    g.fillStyle = '#d98a7e';
    g.beginPath();
    g.moveTo(cx - r * 0.1, cyf + r * 0.2);
    g.lineTo(cx + r * 0.1, cyf + r * 0.2);
    g.lineTo(cx, cyf + r * 0.34);
    g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(cx - r * 0.22, cyf + r * 0.52);
    g.quadraticCurveTo(cx - r * 0.11, cyf + r * 0.64, cx, cyf + r * 0.5);
    g.quadraticCurveTo(cx + r * 0.11, cyf + r * 0.64, cx + r * 0.22, cyf + r * 0.52);
    g.stroke();
    g.lineWidth = S * 0.009;
    for (const sg of [-1, 1]) for (let k = -1; k <= 1; k++) {
      g.beginPath();
      g.moveTo(cx + sg * r * 1.06, cyf + k * r * 0.17);
      g.lineTo(cx + sg * r * 1.5, cyf + k * r * 0.26);
      g.stroke();
    }
    g.fillStyle = 'rgba(74,58,48,.55)';
    for (const sg of [-1, 1]) {
      const px = tx(sg * 0.6), py = ty(0.78), pr = S * 0.016;
      g.beginPath(); g.ellipse(px, py + pr, pr * 1.3, pr, 0, 0, 6.2832); g.fill();
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        g.arc(px + (k - 1) * pr * 1.3, py - pr * 0.9 - (k === 1 ? pr * 0.4 : 0), pr * 0.55, 0, 6.2832);
        g.fill();
      }
    }
  } else if (style === 7) {
    /* 코지 바시티/스트릿 블루종 — 스카이블루 몸판 + 크림 스트라이프 + 구름 와펜 */
    line(0, ty(0.18), S, ty(0.18), 'rgba(255,255,255,.16)', 1.6);
    g.fillStyle = '#faf7f0';
    g.beginPath();
    g.moveTo(tx(-0.22), ty(0));
    g.lineTo(tx(0.22), ty(0));
    g.lineTo(tx(0), ty(0.26));
    g.closePath(); g.fill();
    g.fillStyle = shade(0.86);
    g.fillRect(tx(-0.08), ty(0.22), tx(0.08) - tx(-0.08), th(0.22, 0.84));
    g.fillStyle = '#faf7f0';
    for (let k = 0; k < 4; k++) {
      g.beginPath(); g.arc(tx(0), ty(0.3 + k * 0.15), S * 0.016, 0, 6.2832); g.fill();
    }
    g.fillStyle = '#fffdf8';
    const cx = tx(0.46), cy = ty(0.36), r = S * 0.028;
    g.beginPath();
    g.arc(cx - r * 0.7, cy + r * 0.15, r * 0.72, 0, 6.2832);
    g.arc(cx, cy - r * 0.15, r * 0.92, 0, 6.2832);
    g.arc(cx + r * 0.75, cy + r * 0.15, r * 0.72, 0, 6.2832);
    g.fill();
    for (let sg = -1; sg <= 1; sg += 2) {
      line(tx(sg * 0.34), ty(0.56), tx(sg * 0.68), ty(0.75), '#f7f3ea', 3.0);
    }
    rib(0.84, 1, 0.78);
    g.fillStyle = '#faf7f0';
    g.fillRect(0, ty(0.89), S, th(0.89, 0.94));
  } else if (style === 8) {
    /* 유카타 상의 — 따뜻한 크림 바탕에 연두·로즈핑크 나팔꽃, Y자 교차 기모노 깃, 로즈핑크 오비 */
    const flowers = [
      [0.12, 0.28, 0.088, true], [0.30, 0.50, 0.094, false],
      [0.50, 0.22, 0.082, false], [0.70, 0.48, 0.092, true],
      [0.88, 0.28, 0.088, false], [0.52, 0.56, 0.076, false]
    ];
    for (const [fx, fy, fr, isPink] of flowers) {
      drawYukataFlower(g, fx * S, ty(fy), fr * S, isPink);
    }
    g.lineCap = 'round';
    line(tx(0.56), ty(0.02), tx(-0.18), ty(0.68), '#fffdf8', S * 0.044);
    line(tx(0.56), ty(0.02), tx(-0.18), ty(0.68), '#d9cca9', S * 0.012);
    line(tx(-0.56), ty(0.02), tx(0.18), ty(0.68), '#fffdf8', S * 0.048);
    line(tx(-0.56), ty(0.02), tx(0.18), ty(0.68), '#f4efd4', S * 0.030);
    line(tx(-0.56), ty(0.02), tx(0.18), ty(0.68), '#d2c39d', S * 0.010);
    g.fillStyle = '#df5a8f';
    g.fillRect(0, ty(0.68), S, th(0.68, 1));
    line(0, ty(0.68), S, ty(0.68), '#b93f72', 2.4);
    g.fillStyle = '#f5acc8';
    g.fillRect(0, ty(0.82), S, th(0.82, 0.88));
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* 유카타 나팔꽃 · 바람개비 문양 — 상의 · 소매 · 롱 치마 공용 */
function drawYukataFlower(g, cx, cy, r, isPink) {
  g.fillStyle = isPink ? '#e77ca6' : '#83bc54';
  g.beginPath(); g.arc(cx, cy, r, 0, 6.2832); g.fill();
  g.fillStyle = isPink ? '#f3adc8' : '#b2da7a';
  g.beginPath(); g.arc(cx, cy, r * 0.72, 0, 6.2832); g.fill();
  g.fillStyle = '#f6f2dc';
  for (let k = 0; k < 5; k++) {
    const a = k * 1.2566 - 0.3;
    g.beginPath();
    g.ellipse(cx + Math.cos(a) * r * 0.44, cy + Math.sin(a) * r * 0.44, r * 0.42, r * 0.14, a, 0, 6.2832);
    g.fill();
  }
  g.fillStyle = isPink ? '#df5a8f' : '#639b3d';
  g.beginPath(); g.arc(cx, cy, r * 0.16, 0, 6.2832); g.fill();
}

/* 유카타 롱 치마 천 — 위쪽 로즈핑크 오비 + 아래쪽 크림 바탕 초록·핑크 나팔꽃 반복 */
function yukataSkirtTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#f4efd4';
  g.fillRect(0, 0, S, S);
  g.fillStyle = '#df5a8f';
  g.fillRect(0, 0, S, S * 0.22);
  g.fillStyle = '#f5acc8';
  g.fillRect(0, S * 0.09, S, S * 0.032);
  g.fillStyle = '#b93f72';
  g.fillRect(0, S * 0.21, S, S * 0.016);
  const rows = [
    [0.37, [[0.08, true], [0.33, false], [0.58, true], [0.83, false]], 0.095],
    [0.60, [[0.20, false], [0.46, true], [0.71, false], [0.95, true]], 0.098],
    [0.82, [[0.09, false], [0.35, true], [0.60, false], [0.86, true]], 0.090]
  ];
  for (const [ry, cols, rr] of rows) {
    for (const [rx, isPink] of cols) {
      drawYukataFlower(g, rx * S, ry * S, rr * S, isPink);
      if (rx > 0.88) drawYukataFlower(g, (rx - 1) * S, ry * S, rr * S, isPink);
      if (rx < 0.12) drawYukataFlower(g, (rx + 1) * S, ry * S, rr * S, isPink);
    }
  }
  g.fillStyle = '#97ca66';
  for (const [lx, ly] of [[0.21, 0.46], [0.47, 0.34], [0.72, 0.48], [0.34, 0.72], [0.84, 0.68]]) {
    g.beginPath(); g.ellipse(lx * S, ly * S, S * 0.028, S * 0.014, 0.6, 0, 6.2832); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/* 유카타 짧은 기모노 소매 천 */
function yukataSleeveTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#f4efd4';
  g.fillRect(0, 0, S, S);
  const items = [
    [0.18, 0.38, 0.13, true], [0.52, 0.36, 0.13, false], [0.86, 0.40, 0.12, true],
    [0.34, 0.70, 0.13, false], [0.70, 0.72, 0.13, true], [0.04, 0.72, 0.12, false]
  ];
  for (const [fx, fy, fr, isPink] of items) {
    drawYukataFlower(g, fx * S, fy * S, fr * S, isPink);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/* 동물의 숲 스타일 보드라운 머리카락 질감 — 흰색 기준 명암·광택 맵.
 * 모든 헤어에 곱해져 모동숲 특유의 세로 머릿결과 정수리 엔젤링 광택을 살린다. */
function hairStrandTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, S);
  bg.addColorStop(0, '#eae2e6');
  bg.addColorStop(0.24, '#ffffff');
  bg.addColorStop(0.56, '#f3eaee');
  bg.addColorStop(1, '#d8c9d0');
  g.fillStyle = bg;
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 64; i++) {
    const x = (i / 64) * S;
    const w = 1.5 + ((i * 19) % 4);
    const bright = (i * 13) % 3 === 0;
    g.fillStyle = bright ? 'rgba(255,255,255,.28)' : 'rgba(110,80,96,.13)';
    g.fillRect(x, 0, w, S);
  }
  // 정수리 둘레의 모동숲 엔젤링 광택 띠
  const halo = g.createLinearGradient(0, S * 0.18, 0, S * 0.42);
  halo.addColorStop(0, 'rgba(255,255,255,0)');
  halo.addColorStop(0.45, 'rgba(255,255,255,.44)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = halo;
  g.fillRect(0, S * 0.18, S, S * 0.24);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.repeat.set(3, 1);
  return t;
}

/* 치마에 감는 타탄 체크 + 나이프 주름 음영 */
function plaidTexture(colorHex) {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#' + (colorHex >>> 0).toString(16).padStart(6, '0');
  g.fillRect(0, 0, S, S);

  g.fillStyle = 'rgba(255,255,255,.22)';
  for (let i = 0; i < 6; i++) { g.fillRect(i * S / 6, 0, S * 0.055, S); g.fillRect(0, i * S / 6, S, S * 0.055); }
  g.fillStyle = 'rgba(0,0,0,.15)';
  for (let i = 0; i < 6; i++) { g.fillRect(i * S / 6 + S * 0.085, 0, S * 0.022, S); g.fillRect(0, i * S / 6 + S * 0.085, S, S * 0.022); }

  const PL = S / 8;
  for (let i = 0; i < 8; i++) {
    const x = i * PL;
    g.fillStyle = 'rgba(0,0,0,.28)';
    g.fillRect(x, 0, PL * 0.16, S);
    g.fillStyle = 'rgba(0,0,0,.12)';
    g.fillRect(x + PL * 0.16, 0, PL * 0.14, S);
    g.fillStyle = 'rgba(255,255,255,.16)';
    g.fillRect(x + PL * 0.86, 0, PL * 0.14, S);
  }
  g.fillStyle = 'rgba(0,0,0,.12)';
  g.fillRect(0, 0, S, S * 0.1);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 1);
  return t;
}

/* ---- 모동숲 클레이·인형 재질 ----------------------------------------
 *  너무 납작한 2D 툰 셰이딩 대신 부드러운 3D 점토/인형 입체감(MeshStandardMaterial)을
 *  쓰고, 어둑한 영화관에서도 얼굴과 옷 색이 맑게 보이도록 따뜻한 자체 발광(0.22)을
 *  살짝 섞는다. 이 균형이 있어야 볼·코·손·옷 주름이 포근한 모동숲 인형처럼 살아난다. */
const RAMP_FLAT = ramp(5, 0.64);
function clay(c, rough) {
  return new THREE.MeshStandardMaterial({
    color: c,
    roughness: rough === undefined ? 0.72 : rough,
    metalness: 0.03,
    emissive: c,
    emissiveIntensity: 0.22
  });
}

function clayCloth(tex) {
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.78,
    metalness: 0.02,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 0.24
  });
}

/* ---- 몸 치수 (모동숲 2.3등신) ---------------------------------------
 *  발바닥 0.00 → 무릎 0.21 → 엉덩이 0.34 → 허리·몸통 0.31~0.70 →
 *  가느다란 목 0.70 → 머리 중심 0.97 (정수리 1.25, 묶음·모자 포함 ~1.40m).
 *  머리(44%) · 아담한 벨 몸통(28%) · 통통하고 귀여운 다리(28%) 비율. */
const HEAD_R = 0.315;
const HEAD_SX = 0.99, HEAD_SY = 0.94, HEAD_SZ = 0.95;
const HEAD_Y = 0.97;
const FACE_PHI = Math.PI * 0.46;
const FACE_THETA = Math.PI * 0.40;
const FACE_TOP = Math.PI * 0.38;

/* ---- 부품 ---------------------------------------------------------- */
export const PARTS = {
  eyes: 7,
  hairs: ['긴 생머리', '단발', '올림머리', '리프컷', '양갈래', '반묶음', '더벅머리'],
  topStyles: ['티셔츠', '맨투맨', '후드티', '청자켓', '블라우스', '민소매', '고양이 티', '스트릿 자켓', '유카타'],
  bottomStyles: ['치마', '체크치마', '바지', '청바지', '반바지', '카고바지', '유카타 치마'],
  hairColors: [0x2b2a33, 0x4a3327, 0x8a5a2b, 0xb98a55, 0x6b4a6e, 0xc492a8, 0x3a475e, 0xe8cf9a, 0xf28ba6],
  skins: [0xffd8a9, 0xffe6c8, 0xf0be8a, 0xd99e6a, 0xa9754c],
  tops: [0xff6b5c, 0x3b4a6b, 0x7fc8b8, 0x6b92c4, 0xf2bcc8, 0xf2f2f2, 0xf2e3c8, 0x5c7ec2, 0xf4efd4],
  bottoms: [0xd98a9e, 0x8a7a68, 0xc9b48f, 0x46597e, 0x8fb8e0, 0x768765, 0xf4efd4],
  shoes: [0x4a4038, 0xf4f1ea, 0xc0392b, 0x3f8ecc, 0x6fbf8f, 0xe0a92c]
};

/* ---- 아홉 캐릭터 (순서 고정 — 저장된 번호 호환) -------------------- */
export const CHARACTERS = [
  { name: '보리', look: [5, 1, 0, 0, 0, 1, 0, 6, 3], hat: ['cat', 0xe39a4a] },
  { name: '하루', look: [1, 0, 1, 0, 0, 2, 1, 4, 0], hat: ['bow', 0xd04a4a] },
  { name: '단추', look: [4, 2, 1, 0, 0, 1, 8, 8, 6], hairpin: 'flower' },
  { name: '노을', look: [3, 4, 0, 0, 0, 5, 4, 1, 0], hat: ['beret', 0xd9a441] },
  { name: '바다', look: [0, 3, 1, 0, 0, 1, 6, 3, 5], specs: ['slim', 0xcfd6e2] },
  { name: '구름', look: [6, 5, 0, 0, 0, 3, 7, 7, 3] },
  { name: '가람', look: [1, 0, 4, 0, 0, 2, 0, 5, 4], hat: ['cap', 0xc0392b] },
  { name: '소라', look: [2, 4, 0, 0, 0, 2, 3, 0, 1], hat: ['straw', 0xd9b36a] },
  { name: '담이', look: [3, 6, 1, 0, 0, 3, 1, 2, 2], hat: ['band', 0xf2d16b] }
];

export function sanitizeChar(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!isFinite(n)) return null;
  const i = n | 0;
  return (i < 0 || i >= CHARACTERS.length) ? null : i;
}

export function charOf(seed) {
  let h = 0;
  const str = String(seed);
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h) % CHARACTERS.length;
}

function joint(x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  return g;
}

export function makeAvatar(opts) {
  const picked = sanitizeChar(opts.char);
  const who = CHARACTERS[picked === null ? charOf(opts.seed) : picked];
  const look = who.look;
  const W = PARTS;
  const topStyle = look[7] || 0;
  const bottomStyle = look[8] || 0;
  const skinHex = W.skins[look[2]];
  const hairHex = W.hairColors[look[6] || 0];

  const main = clay(W.tops[topStyle], 0.76);
  const dark = clay(W.bottoms[bottomStyle], 0.76);
  const extraMats = [];
  const extraTexs = [];

  /* 모든 머리카락에 모동숲 실키 머릿결 + 엔젤링 광택을 입힌다 */
  const hTex = hairStrandTexture();
  extraTexs.push(hTex);
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairHex, map: hTex,
    roughness: 0.54, metalness: 0.04,
    emissive: hairHex, emissiveMap: hTex, emissiveIntensity: 0.22
  });
  const skin = clay(skinHex, 0.70);
  const earInnerMat = clay(mixHex(skinHex, 0xd87a6e, 0.24), 0.74);
  const noseMat = clay(mixHex(skinHex, 0xd46a52, 0.30), 0.58);
  extraMats.push(earInnerMat);

  const lightDark = clay(shadeHex(W.bottoms[bottomStyle], 0.22), 0.76);
  const shoe = clay(W.shoes[look[5]], 0.52);
  const white = clay(0xf8f5ee, 0.68);
  const creamTrim = clay(0xf3eee4, 0.74);
  extraMats.push(lightDark, creamTrim);

  const faceOpen = faceTexture(look[0], false, hairHex, skinHex);
  const faceShut = faceTexture(look[0], true, hairHex, skinHex);
  const faceMat = new THREE.MeshToonMaterial({
    map: faceOpen, emissive: 0xffffff, emissiveMap: faceOpen, emissiveIntensity: 0.26,
    gradientMap: RAMP_FLAT, transparent: true, depthWrite: false
  });

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  /* ---- 하의 (치마·체크치마·유카타 치마·바지) ------------------------
   *  LatheGeometry 는 꼭짓점이 아래에서 위로(y 증가) 올라가야 바깥면이
   *  정면(FrontSide)이 된다. 위에서 아래로 쌓으면 뒤집혀 뒷면 테두리만
   *  보여 치마가 갈색 덩어리가 된다 — 반드시 아래→위 순서로 넣을 것. */
  const YUKATA_SKIRT = bottomStyle === 6;
  const SKIRTED = bottomStyle <= 1 || YUKATA_SKIRT;
  if (SKIRTED) {
    const skirtPts = [];
    if (YUKATA_SKIRT) {
      // 발목 위(0.085) → 허리(0.455) 아래에서 위로
      for (let i = 0; i <= 16; i++) {
        const u = i / 16;                         // 0 밑단, 1 허리
        const t = 1 - u;                          // 0 허리, 1 밑단
        const bulge = 0.018 * Math.sin(t * Math.PI);
        const r = 0.160 + bulge - 0.006 * t;
        skirtPts.push(new THREE.Vector2(r, 0.455 - 0.370 * t));
      }
    } else {
      // 무릎 위(0.225) → 허리(0.432) 아래에서 위로 — 상의 가슴 로고가 가려지지 않게 한다
      for (let i = 0; i <= 12; i++) {
        const u = i / 12;
        const t = 1 - u;
        skirtPts.push(new THREE.Vector2(
          0.148 + 0.098 * Math.pow(t, 1.12),
          0.432 - 0.207 * t
        ));
      }
    }
    let skirtMat = dark;
    if (bottomStyle === 1) {
      const pTex = plaidTexture(W.bottoms[1]);
      extraTexs.push(pTex);
      skirtMat = clayCloth(pTex);
      extraMats.push(skirtMat);
    } else if (YUKATA_SKIRT) {
      const yTex = yukataSkirtTexture();
      extraTexs.push(yTex);
      skirtMat = clayCloth(yTex);
      extraMats.push(skirtMat);
    }
    const skirt = new THREE.Mesh(new THREE.LatheGeometry(skirtPts, 40), skirtMat);
    body.add(skirt);
    // 바깥면이 제대로 정면이므로 얇은 테두리만 실루엣 가장자리에 귀엽게 둘러진다
    body.add(outlineOf(skirt, YUKATA_SKIRT ? 0.015 : 0.016));

    // 아래에서 올려다봐도 비어 보이지 않게 속받침을 채운다
    const under = new THREE.Mesh(new THREE.SphereGeometry(0.140, 18, 12), white);
    under.scale.set(1.0, 0.65, 0.92);
    under.position.y = 0.34;
    body.add(under);

    if (YUKATA_SKIRT) {
      const obiMat = clay(0xdf5a8f, 0.66);
      const obiCordMat = clay(0xf5acc8, 0.62);
      extraMats.push(obiMat, obiCordMat);
      // 오비 띠도 반드시 아래→위 순서(바깥면 정면)
      const obiPts = [
        new THREE.Vector2(0.172, 0.372),
        new THREE.Vector2(0.183, 0.388),
        new THREE.Vector2(0.186, 0.422),
        new THREE.Vector2(0.182, 0.456),
        new THREE.Vector2(0.170, 0.472)
      ];
      body.add(new THREE.Mesh(new THREE.LatheGeometry(obiPts, 36), obiMat));
      const cord = new THREE.Mesh(new THREE.TorusGeometry(0.186, 0.008, 8, 32), obiCordMat);
      cord.rotation.x = Math.PI / 2;
      cord.position.y = 0.422;
      body.add(cord);
      // 등 뒤(-z) 3D 로즈핑크 오비 리본
      const obiBow = new THREE.Group();
      obiBow.position.set(0, 0.418, -0.186);
      const bKnot = new THREE.Mesh(new THREE.SphereGeometry(0.030, 14, 10), obiMat);
      bKnot.scale.set(1.05, 0.88, 0.72);
      obiBow.add(bKnot);
      for (const sgn of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.SphereGeometry(0.060, 16, 12), obiMat);
        wing.scale.set(1.15, 0.76, 0.46);
        wing.position.set(sgn * 0.060, 0.015, -0.012);
        wing.rotation.z = sgn * 0.24;
        wing.rotation.y = sgn * -0.18;
        obiBow.add(wing);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.110, 0.016), obiMat);
        tail.position.set(sgn * 0.034, -0.064, -0.008);
        tail.rotation.z = sgn * 0.22;
        obiBow.add(tail);
      }
      body.add(obiBow);
    }
  } else {
    // 바지 골반 — 허리와 두 다리 사이를 부드럽게 잇는다
    const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.150, 22, 16), dark);
    pelvis.position.y = 0.355;
    pelvis.scale.set(1.02, 0.78, 0.88);
    body.add(pelvis);
  }

  const thighMat = SKIRTED ? skin : dark;
  const shinMat = (bottomStyle === 2 || bottomStyle === 3 || bottomStyle === 5) ? dark : skin;

  /* ---- 윗옷 (모동숲 특유의 아담한 벨/달걀 실루엣 몸통) --------------- */
  const torsoGeo = evenV(new THREE.CapsuleGeometry(0.132, 0.13, 14, 36));
  {
    const p = torsoGeo.attributes.position;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y < lo) lo = y;
      if (y > hi) hi = y;
    }
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) - lo) / (hi - lo);
      const s = 1.24 - 0.50 * t;                 // 밑단 1.24배 → 아담한 어깨 0.74배
      p.setX(i, p.getX(i) * s);
      p.setZ(i, p.getZ(i) * s);
    }
    torsoGeo.computeVertexNormals();
  }
  torsoGeo.rotateY(Math.PI);
  let torsoMat = main;
  if (topStyle !== 0 && topStyle !== 5) {
    const tTex = clothTexture(topStyle, W.tops[topStyle]);
    extraTexs.push(tTex);
    torsoMat = clayCloth(tTex);
    extraMats.push(torsoMat);
  }
  const torso = new THREE.Mesh(torsoGeo, torsoMat);
  torso.position.y = 0.505;
  torso.scale.set(1.0, 1.0, 0.88);
  body.add(torso);

  /* 가느다란 피부색 목 — 옷마다 제 목선을 따로 얹어 민소매에 흰 목깁스가 안 생기게 한다 */
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.095, 20), skin);
  neck.position.y = 0.700;
  body.add(neck);

  // 시보리 색 — 윗옷보다 살짝 짙은 톤
  const cuffMat = clay(shadeHex(W.tops[topStyle], -0.24), 0.78);
  extraMats.push(cuffMat);

  if (topStyle === 0 || topStyle === 6) {
    // 티셔츠 · 고양이 티 — 단정한 크루넥 립
    const crew = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.013, 10, 24), topStyle === 6 ? creamTrim : cuffMat);
    crew.rotation.x = Math.PI / 2;
    crew.position.y = 0.676;
    body.add(crew);
  } else if (topStyle === 1) {
    // 맨투맨 — 도톰한 라운드 립
    const crew = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.016, 10, 24), cuffMat);
    crew.rotation.x = Math.PI / 2;
    crew.position.y = 0.678;
    body.add(crew);
  } else if (topStyle === 2) {
    // 후드티 — 목 둘레 넥 링 + 목 뒤에 접어 둔 포근한 3D 후드 덩이 (y > 0.60, z < -0.08)
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.018, 10, 24), main);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.676;
    body.add(rim);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.118, 22, 16), main);
    hood.scale.set(1.22, 0.64, 0.82);
    hood.position.set(0, 0.692, -0.132);
    body.add(hood);
  } else if (topStyle === 3) {
    // 청자켓 — 칼라밴드 + 끝이 뾰족한 깃 두 장 (ShapeGeometry) + 안쪽 흰 티 목선
    const innerRim = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.011, 8, 20), white);
    innerRim.rotation.x = Math.PI / 2;
    innerRim.position.y = 0.676;
    body.add(innerRim);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.110, 0.040, 24), main);
    band.position.y = 0.692;
    body.add(band);
    for (let sgn = -1; sgn <= 1; sgn += 2) {
      const pt = new THREE.Shape();
      pt.moveTo(0, 0); pt.lineTo(sgn * 0.080, 0.010);
      pt.lineTo(sgn * 0.070, -0.058); pt.lineTo(0, -0.046);
      const leaf = new THREE.Mesh(new THREE.ShapeGeometry(pt), main);
      leaf.position.set(0, 0.695, 0.082);
      leaf.rotation.x = -0.70;
      body.add(leaf);
    }
  } else if (topStyle === 4) {
    // 블라우스 — 둥근 흰 피터팬 카라 + 봉긋한 퍼프 소매
    for (let sgn = -1; sgn <= 1; sgn += 2) {
      const flap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 12), white);
      flap.scale.set(1.18, 0.24, 0.88);
      flap.position.set(sgn * 0.054, 0.678, 0.036);
      flap.rotation.z = sgn * -0.24;
      flap.rotation.x = 0.24;
      body.add(flap);
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.068, 18, 14), main);
      puff.position.set(sgn * 0.145, 0.618, 0);
      body.add(puff);
    }
  } else if (topStyle === 5) {
    // 민소매 — 깔끔한 탱크톱 목선 립
    const tankRim = new THREE.Mesh(new THREE.TorusGeometry(0.080, 0.010, 8, 22), creamTrim);
    tankRim.rotation.x = Math.PI / 2;
    tankRim.position.y = 0.672;
    body.add(tankRim);
  } else if (topStyle === 7) {
    // 스트릿 바시티 블루종 — 세운 스탠드 립 칼라 + 크림 줄무늬
    const ribCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.110, 0.044, 24), main);
    ribCollar.position.y = 0.692;
    body.add(ribCollar);
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.102, 0.008, 8, 24), white);
    stripe.rotation.x = Math.PI / 2;
    stripe.position.y = 0.696;
    body.add(stripe);
  } else if (topStyle === 8) {
    // 유카타 — 안쪽 흰 속깃 링
    const kCollar = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.015, 10, 24), white);
    kCollar.rotation.x = Math.PI / 2;
    kCollar.position.y = 0.678;
    body.add(kCollar);
  }

  /* ---- 다리 (모동숲 2.3등신 — 통통하고 귀여운 다리 + 뭉툭한 신발) ---
   *  엉덩이(0.34) → 무릎(-0.13, world 0.21) → 발바닥(-0.209, world 0.001).
   *  허벅지·종아리가 제대로 드러나 앉았을 때도, 걸을 때도 인형처럼 발랄하다. */
  const legs = [];
  const MARY_JANE = bottomStyle === 0;           // 하루·노을 — 치마에 어울리는 동글 메리제인 구두
  for (let sgn = -1; sgn <= 1; sgn += 2) {
    const hip = joint(sgn * 0.070, 0.34, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.058, 10, 20), thighMat);
    thigh.position.y = -0.068;
    if (bottomStyle === 5) thigh.scale.set(1.18, 1, 1.15);
    hip.add(thigh);

    const knee = joint(0, -0.13, 0);
    knee.rotation.x = 0.05;
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.066, 10, 20), shinMat);
    shin.position.y = -0.068;
    if (bottomStyle === 5) shin.scale.set(1.20, 1, 1.16);
    knee.add(shin);

    if (YUKATA_SKIRT) {
      // 유카타 맨발 + 나무 게타 샌들 + 로즈핑크 V자 끈
      const getaMat = clay(0xd8ad7a, 0.68);
      const strapMat = clay(0xdf5a8f, 0.62);
      extraMats.push(getaMat, strapMat);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 18, 14), skin);
      foot.scale.set(0.96, 0.56, 1.42);
      foot.position.set(0, -0.168, 0.026); knee.add(foot);
      const sandal = new THREE.Mesh(new THREE.SphereGeometry(0.060, 16, 10), getaMat);
      sandal.scale.set(1.02, 0.24, 1.48);
      sandal.position.set(0, -0.194, 0.026); knee.add(sandal);
      for (const s of [-1, 1]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.008, 0.058), strapMat);
        strap.position.set(s * 0.018, -0.144, 0.044);
        strap.rotation.y = s * -0.42;
        strap.rotation.x = 0.24;
        knee.add(strap);
      }
    } else if (MARY_JANE) {
      // 모동숲 둥근 메리제인 구두 + 발등 스트랩 + 흰 발목 양말
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.062, 20, 14), shoe);
      foot.scale.set(0.96, 0.64, 1.44);
      foot.position.set(0, -0.160, 0.028); knee.add(foot);
      const sole = new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 10), creamTrim);
      sole.scale.set(1.00, 0.24, 1.48);
      sole.position.set(0, -0.194, 0.028); knee.add(sole);
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.008, 8, 18, Math.PI), shoe);
      strap.position.set(0, -0.136, 0.026);
      strap.rotation.x = -0.35;
      knee.add(strap);
      const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.047, 0.058, 16), white);
      sock.position.y = -0.115; knee.add(sock);
      const sockTop = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.007, 8, 18), white);
      sockTop.rotation.x = Math.PI / 2;
      sockTop.position.y = -0.088; knee.add(sockTop);
    } else {
      // 모동숲 통통한 캔버스 스니커즈 — 흰 고무 밑창 · 둥근 앞코 · 신발끈
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.062, 20, 14), shoe);
      foot.scale.set(0.98, 0.66, 1.46);
      foot.position.set(0, -0.159, 0.028); knee.add(foot);
      const sole = new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 10), white);
      sole.scale.set(1.02, 0.24, 1.50);
      sole.position.set(0, -0.194, 0.028); knee.add(sole);
      const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 10), white);
      toeCap.scale.set(1.06, 0.62, 0.86);
      toeCap.position.set(0, -0.168, 0.084); knee.add(toeCap);
      for (let li = 0; li < 2; li++) {
        const lace = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.008, 0.011), white);
        lace.position.set(0, -0.128 - li * 0.008, 0.044 + li * 0.021);
        lace.rotation.x = 0.28;
        knee.add(lace);
      }
      if (SKIRTED || bottomStyle === 4) {
        const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.047, 0.058, 16), white);
        sock.position.y = -0.115; knee.add(sock);
      }
    }

    if (bottomStyle === 3) {
      // 청바지 접어 올린 밑단 (world y ≈ 0.10 — 시보리 검사 구간 0.26~0.45 아래)
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.054, 0.028, 16), lightDark);
      cuff.position.y = -0.115; knee.add(cuff);
    } else if (bottomStyle === 5) {
      // 와이드 카고바지 옆 주머니
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.054, 0.048), lightDark);
      pocket.position.set(sgn * 0.062, -0.072, 0.006);
      hip.add(pocket);
    }
    hip.add(knee);
    body.add(hip);
    legs.push({ hip, knee });
  }

  /* ---- 팔과 모동숲 벙어리 손 ---------------------------------------- */
  const LONG_SLEEVE = topStyle === 1 || topStyle === 2 || topStyle === 3 || topStyle === 7;
  const YUKATA_TOP = topStyle === 8;
  let sleeveMat = topStyle === 5 ? skin : (topStyle === 7 ? white : main);
  if (YUKATA_TOP) {
    const sTex = yukataSleeveTexture();
    extraTexs.push(sTex);
    sleeveMat = clayCloth(sTex);
    extraMats.push(sleeveMat);
  }
  const foreMat = LONG_SLEEVE ? (topStyle === 7 ? white : main) : skin;
  const arms = [];
  for (let sgn = -1; sgn <= 1; sgn += 2) {
    const sh = joint(sgn * 0.128, 0.618, 0);
    sh.rotation.z = sgn * (YUKATA_TOP ? 0.30 : 0.26);
    sh.rotation.x = -0.04;
    // 어깨 둥근 캡 — 몸통과 팔이 매끈하게 이어져 틈이 생기지 않는다
    const shCap = new THREE.Mesh(
      new THREE.SphereGeometry(YUKATA_TOP ? 0.054 : (topStyle === 5 ? 0.042 : 0.048), 16, 12), sleeveMat);
    shCap.position.y = -0.010;
    sh.add(shCap);
    if (YUKATA_TOP) {
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.068, 0.118, 20), sleeveMat);
      sleeve.position.y = -0.068; sh.add(sleeve);
    } else if (!LONG_SLEEVE && topStyle !== 5) {
      // 반팔 — 소매통이 살짝 퍼지고 그 아래로 팔이 자연스럽게 나온다
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.088, 18), sleeveMat);
      sleeve.position.y = -0.054; sh.add(sleeve);
      const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.05, 8, 16), skin);
      upperArm.position.y = -0.095; sh.add(upperArm);
    } else {
      const sleeve = new THREE.Mesh(
        new THREE.CapsuleGeometry(topStyle === 5 ? 0.040 : 0.046, 0.085, 8, 20), sleeveMat);
      sleeve.position.y = -0.064; sh.add(sleeve);
    }

    const el = joint(0, -0.135, 0);
    el.rotation.x = 0.14;
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.039, 0.062, 8, 20), foreMat);
    fore.position.y = -0.048; el.add(fore);

    if (topStyle === 1 || topStyle === 2 || topStyle === 7) {
      // 손목 시보리 — world y ≈ 0.39 (client_test.mjs 0.26~0.45 범위 안)
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.042, 0.030, 16), cuffMat);
      cuff.position.y = -0.092; el.add(cuff);
    }

    // 모동숲 시그니처 둥근 벙어리 손 + 안쪽 작은 엄지 볼록이
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.050, 18, 14), skin);
    hand.scale.set(0.98, 1.05, 0.94);
    hand.position.y = -0.118; el.add(hand);
    const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.021, 12, 10), skin);
    thumb.scale.set(0.88, 1.18, 0.88);
    thumb.position.set(-sgn * 0.035, -0.106, 0.022);
    thumb.rotation.z = sgn * 0.45;
    el.add(thumb);

    sh.add(el);
    body.add(sh);
    arms.push({ sh, el, rz: sh.rotation.z, rx: sh.rotation.x, erx: el.rotation.x });
  }

  /* ---- 머리 · 얼굴 · 모동숲 삼각 코 · 둥근 귀 ----------------------- */
  const head = new THREE.Group();
  head.position.y = HEAD_Y;
  const skull = new THREE.Mesh(headShape(HEAD_R), skin);
  head.add(skull);

  const face = new THREE.Mesh(
    headShape(HEAD_R, {
      p0: -FACE_PHI / 2, pLen: FACE_PHI,
      t0: FACE_TOP, tLen: FACE_THETA, mul: 1.006
    }),
    faceMat
  );
  face.renderOrder = 1;
  head.add(face);

  // 모동숲 시그니처 3D 둥근 삼각 버튼 코 (피부색 연동)
  {
    const thN = FACE_TOP + 0.575 * FACE_THETA;
    const rrN = HEAD_R * headProf(thN);
    const nose3d = new THREE.Mesh(acnhNoseGeo(), noseMat);
    nose3d.position.set(0, Math.cos(thN) * rrN * HEAD_SY, Math.sin(thN) * rrN * HEAD_SZ + 0.011);
    head.add(nose3d);
  }

  /* 귀 — 긴 생머리·단발처럼 귀를 덮는 머리는 살짝 안으로 넣어 옆머리를 뚫지 않게 한다 */
  const hairStyle = look[1];
  const earTuck = (hairStyle === 0 || hairStyle === 1) ? 0.88 : 0.96;
  for (let sgn = -1; sgn <= 1; sgn += 2) {
    const earG = new THREE.Group();
    earG.position.set(sgn * HEAD_R * headProf(Math.PI * 0.53) * HEAD_SX * earTuck, -0.032, -0.012);
    earG.rotation.z = sgn * -0.18;
    earG.rotation.y = sgn * 0.24;
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.056, 18, 14), skin);
    ear.scale.set(0.86, 1.04, 0.48);
    earG.add(ear);
    const earIn = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 10), earInnerMat);
    earIn.scale.set(0.76, 0.92, 0.30);
    earIn.position.set(sgn * 0.008, -0.002, 0.016);
    earG.add(earIn);
    head.add(earG);
  }

  /* ---- 머리카락 (일곱 가지 전부 입체 앞머리 + 실키 엔젤링 질감) ----- */
  const hairLen = [0.43, 0.26, 0.02, 0.20, 0.10, 0.20, 0.09][hairStyle] || 0;
  const WOLF = hairStyle === 5;
  const LEAF = hairStyle === 3;
  const BUN = hairStyle === 2;
  const BOB = hairStyle === 1;
  const hairR = HEAD_R * (WOLF ? 1.15 : BOB ? 1.13 : LEAF ? 1.16 : BUN ? 1.085 : 1.17);
  const lockMat = hairMat;
  const capMat = hairMat;
  const tieMat = clay(shadeHex(hairHex, -0.42), 0.65);
  extraMats.push(tieMat);

  let baseHairGeo = longHair(
    HEAD_R * 1.015, hairR, hairLen,
    WOLF ? 0.96 : LEAF ? 0.95 : BUN ? 0.99 : 1,
    0.42,
    BOB ? -0.295 : undefined,
    LEAF ? 'leaf' : (WOLF ? 'wolf' : (BUN ? 'bun' : undefined))
  );

  // 각 헤어스타일에 어울리는 풍성한 입체 앞머리·옆머리를 주 메시에 합친다 (sway=0 고정)
  const bangGeos = [];
  const hasCap = who.hat && who.hat[0] === 'cap';
  if (hairStyle === 0) {
    // 긴 생머리 — 부드러운 아치형 앞머리 (야구모자 착용 시 모자 안쪽으로 깔끔히 안긴다)
    const bR = hasCap ? 1.09 : 1.15;
    bangGeos.push(...bangCluster([
      [-0.44, -0.50, 0.455, 0.064, 0.022],
      [-0.22, -0.25, 0.445, 0.066, 0.022],
      [0.00, 0.01, 0.44, 0.066, 0.022],
      [0.22, 0.25, 0.445, 0.066, 0.022],
      [0.44, 0.50, 0.455, 0.064, 0.022]
    ], bR));
  } else if (BOB) {
    // 단발 — 모동숲 둥글고 도톰한 풀뱅 (빈틈 없이 부드럽게 이어진다)
    bangGeos.push(...bangCluster([
      [-0.46, -0.50, 0.455, 0.070, 0.025],
      [-0.23, -0.25, 0.45, 0.072, 0.026],
      [0.00, 0.00, 0.448, 0.072, 0.026],
      [0.23, 0.25, 0.45, 0.072, 0.026],
      [0.46, 0.50, 0.455, 0.070, 0.025]
    ], 1.13));
  } else if (hairStyle === 4) {
    // 양갈래 — 앙증맞은 라운드 뱅 + 귀 앞 옆머리
    bangGeos.push(...bangCluster([
      [-0.48, -0.56, 0.49, 0.062, 0.022],
      [-0.24, -0.28, 0.448, 0.068, 0.024],
      [0.00, 0.02, 0.442, 0.068, 0.024],
      [0.24, 0.28, 0.448, 0.068, 0.024],
      [0.48, 0.56, 0.49, 0.062, 0.022]
    ], 1.15));
  } else if (hairStyle === 6) {
    // 더벅머리 — 층진 깃털 모양의 귀여운 삐죽 앞머리·옆머리 7가닥
    bangGeos.push(...bangCluster([
      [-0.78, -0.88, 0.52, 0.060, 0.026],
      [-0.48, -0.56, 0.47, 0.066, 0.028],
      [-0.22, -0.14, 0.45, 0.066, 0.027],
      [0.02, -0.06, 0.44, 0.064, 0.027],
      [0.24, 0.32, 0.46, 0.066, 0.028],
      [0.50, 0.60, 0.48, 0.066, 0.027],
      [0.78, 0.88, 0.52, 0.060, 0.026]
    ], 1.15));
  } else if (LEAF) {
    // 리프컷 — 귀 앞 구레나룻·옆머리 볼륨 보강
    bangGeos.push(...bangCluster([
      [-0.78, -0.92, 0.58, 0.052, 0.022],
      [0.78, 0.92, 0.58, 0.052, 0.022]
    ], 1.14));
  } else if (WOLF) {
    // 반묶음 — 귀 앞·옆머리를 폭신하게 채워 옆모습이 풍성하게 한다
    bangGeos.push(...bangCluster([
      [-0.82, -0.94, 0.58, 0.056, 0.024],
      [0.82, 0.94, 0.58, 0.056, 0.024]
    ], 1.13));
  }

  baseHairGeo = mergeHairGeos(baseHairGeo, bangGeos);
  const hair = new THREE.Mesh(baseHairGeo, capMat);
  head.add(hair);

  if (hairStyle === 0) {
    // 긴 생머리 — 얼굴선을 따라 부드럽게 감기고 어깨 앞에서 안으로 말리는 옆 갈래 2가닥
    const P = Math.PI;
    for (const sgn of [-1, 1]) {
      const pts = [
        headPt(0.32 * P, sgn * 0.86, 1.11),
        headPt(0.54 * P, sgn * 0.92, 1.16),
        new THREE.Vector3(sgn * HEAD_R * 0.92, -0.18, 0.14),
        new THREE.Vector3(sgn * HEAD_R * 0.86, -0.36, 0.16),
        new THREE.Vector3(sgn * HEAD_R * 0.74, -0.49, 0.13)
      ];
      head.add(new THREE.Mesh(taperedLock(pts, 0.084, 0.042, { bulge: 1, ns: 20 }), lockMat));
    }
  } else if (hairStyle === 2) {
    // 올림머리 — 뒤통수 곡면 위로 봉긋하게 올라간 실키 당고 번
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.016, 10, 22), tieMat);
    tie.position.set(0, HEAD_R * 0.92, -HEAD_R * 0.30);
    tie.rotation.x = Math.PI / 2 + 0.38;
    head.add(tie);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.118, 26, 20), hairMat);
    bun.scale.set(1.06, 0.96, 1.04);
    bun.position.set(0, HEAD_R * 1.10, -HEAD_R * 0.36);
    bun.rotation.x = 0.25;
    head.add(bun);
  } else if (hairStyle === 3) {
    // 리프컷 — 얇은 이쑤시개 대신 풍성하고 볼륨감 있는 6:4 쉼표 앞머리 3가닥
    const P = Math.PI;
    const leafLocks = [
      [[headPt(0.14 * P, -0.16, 1.09), headPt(0.28 * P, -0.38, 1.19),
        headPt(0.42 * P, -0.56, 1.20), headPt(0.54 * P, -0.66, 1.14)], 0.084, 0.032],
      [[headPt(0.14 * P, -0.06, 1.09), headPt(0.28 * P, 0.24, 1.19),
        headPt(0.42 * P, 0.48, 1.20), headPt(0.54 * P, 0.62, 1.14)], 0.080, 0.032],
      [[headPt(0.15 * P, -0.14, 1.10), headPt(0.28 * P, -0.14, 1.20),
        headPt(0.41 * P, -0.02, 1.17), headPt(0.47 * P, 0.06, 1.12)], 0.056, 0.024]
    ];
    for (const [pts, w, t] of leafLocks) {
      head.add(new THREE.Mesh(taperedLock(pts, w, t, { wPow: 0.56, tPow: 0.72 }), lockMat));
    }
  } else if (hairStyle === 4) {
    // 양갈래 — 붕 뜬 캡슐 대신 귀 밑에서 통통하게 벌어져 끝이 귀엽게 말리는 모동숲 양갈래
    const scrunchMat = clay(W.tops[topStyle], 0.68);
    extraMats.push(scrunchMat);
    for (const sgn of [-1, 1]) {
      const px = sgn * HEAD_R * headProf(Math.PI * 0.56) * HEAD_SX;
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.017, 10, 20), scrunchMat);
      tie.position.set(px * 0.98, -0.09, -0.05);
      tie.rotation.y = Math.PI / 2;
      tie.rotation.x = sgn * 0.45;
      head.add(tie);
      const pts = [
        new THREE.Vector3(px * 0.96, -0.09, -0.05),
        new THREE.Vector3(px * 1.11, -0.18, -0.05),
        new THREE.Vector3(px * 1.14, -0.30, -0.03),
        new THREE.Vector3(px * 1.04, -0.41, 0.01)
      ];
      head.add(new THREE.Mesh(taperedLock(pts, 0.074, 0.060, { bulge: 1, ns: 18 }), lockMat));
    }
  } else if (hairStyle === 5) {
    // 반묶음 — 하이 당고/꽁지 + 뻗치는 꽁지 2가닥 + 얼굴을 부드럽게 감싸는 풍성한 커튼 앞머리 3가닥
    const P = Math.PI;
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.015, 10, 20), tieMat);
    tie.position.set(0, HEAD_R * 1.00, -HEAD_R * 0.25);
    tie.rotation.x = Math.PI / 2 + 0.34;
    head.add(tie);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.092, 22, 18), lockMat);
    knot.scale.set(1.06, 0.94, 0.98);
    knot.position.set(0, HEAD_R * 1.13, -HEAD_R * 0.29);
    head.add(knot);

    const topTufts = [
      [[new THREE.Vector3(-0.01, HEAD_R * 1.10, -HEAD_R * 0.27),
        new THREE.Vector3(-0.04, HEAD_R * 1.26, -HEAD_R * 0.34),
        new THREE.Vector3(-0.09, HEAD_R * 1.38, -HEAD_R * 0.44)], 0.052, 0.030],
      [[new THREE.Vector3(0.01, HEAD_R * 1.10, -HEAD_R * 0.27),
        new THREE.Vector3(0.05, HEAD_R * 1.25, -HEAD_R * 0.31),
        new THREE.Vector3(0.10, HEAD_R * 1.36, -HEAD_R * 0.38)], 0.048, 0.028]
    ];
    for (const [pts, w, t] of topTufts) {
      head.add(new THREE.Mesh(taperedLock(pts, w, t, { wPow: 0.62 }), lockMat));
    }
    const curtainBangs = [
      [[headPt(0.14 * P, -0.06, 1.09), headPt(0.28 * P, -0.34, 1.19),
        headPt(0.45 * P, -0.58, 1.19), headPt(0.62 * P, -0.62, 1.14),
        headPt(0.75 * P, -0.52, 1.09)], 0.068, 0.026],
      [[headPt(0.14 * P, 0.06, 1.09), headPt(0.28 * P, 0.34, 1.19),
        headPt(0.45 * P, 0.58, 1.19), headPt(0.62 * P, 0.62, 1.14),
        headPt(0.75 * P, 0.52, 1.09)], 0.068, 0.026],
      [[headPt(0.15 * P, 0.02, 1.10), headPt(0.29 * P, -0.10, 1.19),
        headPt(0.43 * P, -0.24, 1.16), headPt(0.52 * P, -0.30, 1.11)], 0.040, 0.018]
    ];
    for (const [pts, w, t] of curtainBangs) {
      head.add(new THREE.Mesh(taperedLock(pts, w, t, { wPow: 0.58 }), lockMat));
    }
  } else if (hairStyle === 6) {
    // 더벅머리 — 정수리에 앙증맞은 바보털(아호게) 두 가닥으로 모동숲 소년 매력 완성
    const ahoge = [
      [[new THREE.Vector3(-0.01, HEAD_R * 0.96, 0.02),
        new THREE.Vector3(-0.04, HEAD_R * 1.14, 0.04),
        new THREE.Vector3(-0.09, HEAD_R * 1.22, 0.05)], 0.036, 0.020],
      [[new THREE.Vector3(0.01, HEAD_R * 0.96, 0.00),
        new THREE.Vector3(0.05, HEAD_R * 1.12, -0.02),
        new THREE.Vector3(0.10, HEAD_R * 1.18, -0.03)], 0.032, 0.018]
    ];
    for (const [pts, w, t] of ahoge) {
      head.add(new THREE.Mesh(taperedLock(pts, w, t), lockMat));
    }
  }

  /* ---- 모자 · 머리장식 · 안경 (모동숲 볼륨 소품) -------------------- */
  if (who.hat) {
    const [kindH, colH] = who.hat;
    const hm = clay(colH, 0.66);
    const hmDark = clay(shadeHex(colH, -0.22), 0.72);
    extraMats.push(hm, hmDark);
    const hatG = new THREE.Group();
    hatG.name = 'hat';
    head.add(hatG);

    if (kindH === 'cap') {
      // 모동숲 야구모자 — 둥글게 감싸는 크라운 + 곡선 챙 + 상단 단추 (앞머리가 뚫고 나오지 않게 여유)
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(HEAD_R * 1.28, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.42), hm);
      dome.scale.set(HEAD_SX * 1.02, HEAD_SY * 0.96, HEAD_SZ * 1.04);
      dome.position.set(0, 0.024, 0.004);
      hatG.add(dome);
      const bandRim = new THREE.Mesh(new THREE.TorusGeometry(HEAD_R * 1.23, 0.018, 10, 28), hmDark);
      bandRim.rotation.x = Math.PI / 2;
      bandRim.scale.set(HEAD_SX * 1.01, HEAD_SZ * 1.03, 1);
      bandRim.position.set(0, HEAD_R * 0.34, 0.004);
      hatG.add(bandRim);
      // 앞으로 부드럽게 뻗는 곡선 챙
      const brimGeo = new THREE.CylinderGeometry(0.175, 0.195, 0.022, 24, 1, false, -Math.PI * 0.55, Math.PI * 1.1);
      const brim = new THREE.Mesh(brimGeo, hm);
      brim.scale.set(1.08, 1, 1.42);
      brim.position.set(0, HEAD_R * 0.35, HEAD_R * 0.62);
      brim.rotation.x = 0.16;
      hatG.add(brim);
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 10), white);
      btn.position.set(0, HEAD_R * 1.28 * HEAD_SY * 0.96 + 0.026, 0.004);
      hatG.add(btn);

    } else if (kindH === 'beret') {
      // 모동숲 포근한 베레모 — 머리 밴드 + 삐딱하게 부푼 쿠션 몸체 + 귀엽게 구부러진 꼭지
      const beretG = new THREE.Group();
      beretG.position.set(0.035, HEAD_R * 0.86, -0.015);
      beretG.rotation.z = -0.18;
      beretG.rotation.x = -0.08;
      const cuffB = new THREE.Mesh(new THREE.TorusGeometry(HEAD_R * 0.92, 0.026, 12, 28), hmDark);
      cuffB.rotation.x = Math.PI / 2;
      cuffB.scale.set(HEAD_SX, HEAD_SZ, 1);
      cuffB.position.y = -0.055;
      beretG.add(cuffB);
      const puffB = new THREE.Mesh(new THREE.SphereGeometry(HEAD_R * 1.14, 28, 20), hm);
      puffB.scale.set(1.04 * HEAD_SX, 0.46, 0.98 * HEAD_SZ);
      puffB.position.y = 0.02;
      beretG.add(puffB);
      const stem = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.032, 6, 10), hmDark);
      stem.position.set(0.01, 0.175, 0);
      stem.rotation.z = -0.28;
      beretG.add(stem);
      hatG.add(beretG);

    } else if (kindH === 'straw') {
      // 모동숲 밀짚모자 — 둥근 크라운 + 물결치는 넓은 챙 + 빨간 리본 띠 & 옆 리본
      const strawG = new THREE.Group();
      strawG.position.set(0, HEAD_R * 0.72, -0.01);
      strawG.rotation.x = -0.08;
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(HEAD_R * 1.02, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.52), hm);
      dome.scale.set(HEAD_SX, 0.62, HEAD_SZ);
      strawG.add(dome);
      // 살짝 물결치는 넓은 챙
      const brimPts = [
        new THREE.Vector2(HEAD_R * 1.48, -0.032),
        new THREE.Vector2(HEAD_R * 1.36, -0.010),
        new THREE.Vector2(HEAD_R * 1.00, 0.008),
        new THREE.Vector2(HEAD_R * 0.98, 0.024)
      ];
      const brimGeo = new THREE.LatheGeometry(brimPts, 36);
      const bp = brimGeo.attributes.position;
      for (let i = 0; i < bp.count; i++) {
        const ang = Math.atan2(bp.getZ(i), bp.getX(i));
        const r = Math.hypot(bp.getX(i), bp.getZ(i));
        if (r > HEAD_R * 1.1) bp.setY(i, bp.getY(i) + Math.sin(ang * 3) * 0.012);
      }
      brimGeo.computeVertexNormals();
      const brimMat = new THREE.MeshStandardMaterial({
        color: colH, roughness: 0.72, metalness: 0.02,
        emissive: colH, emissiveIntensity: 0.22, side: THREE.DoubleSide
      });
      extraMats.push(brimMat);
      const brim = new THREE.Mesh(brimGeo, brimMat);
      brim.scale.set(HEAD_SX, 1, HEAD_SZ);
      strawG.add(brim);
      const redRib = clay(0xc93f3b, 0.62);
      extraMats.push(redRib);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(HEAD_R * 0.99, HEAD_R * 1.02, 0.048, 28), redRib);
      band.scale.set(HEAD_SX, 1, HEAD_SZ);
      band.position.y = 0.028;
      strawG.add(band);
      // 모자 옆 리본 장식
      for (const sgn of [-1, 1]) {
        const rw = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), redRib);
        rw.scale.set(0.6, 0.72, 1.15);
        rw.position.set(HEAD_R * 1.01 * HEAD_SX, 0.032, sgn * 0.036);
        strawG.add(rw);
      }
      hatG.add(strawG);

    } else if (kindH === 'cat') {
      // 보리 치즈냥이 머리띠 — 머리카락에 딱 안기는 쿠션 띠 + 둥글고 포근한 3D 고양이 귀
      const RB = hairR + 0.006;
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(RB, 0.020, 12, 28, Math.PI * 0.82), hm);
      arc.scale.set(HEAD_SX * 1.01, HEAD_SY * 0.96, 1);
      arc.position.set(0, -0.012, 0.015);
      arc.rotation.z = Math.PI * 0.09;
      arc.rotation.x = -0.12;
      hatG.add(arc);
      const innerPink = clay(0xf7b0c2, 0.68);
      extraMats.push(innerPink);
      const MID = Math.PI * 0.41;
      for (const th of [MID - 0.56, MID + 0.56]) {
        const rz = th - Math.PI / 2;
        const earG = new THREE.Group();
        earG.position.set(Math.cos(th) * (RB + 0.024), Math.sin(th) * (RB + 0.024), 0);
        earG.rotation.z = rz;
        // 끝이 부드럽게 둥근 통통한 고양이 귀 (볼록한 원뿔)
        const earGeo = new THREE.ConeGeometry(0.092, 0.145, 18, 6);
        const ep = earGeo.attributes.position;
        for (let k = 0; k < ep.count; k++) {
          const y = ep.getY(k);
          const u = (y + 0.0725) / 0.145;         // 0 바닥 ~ 1 꼭대기
          const round = u > 0.72 ? Math.cos(((u - 0.72) / 0.28) * Math.PI * 0.5) : 1;
          const s = (1 + 0.14 * Math.sin(u * Math.PI)) * (u > 0.72 ? (0.45 + 0.55 * round) : 1);
          ep.setX(k, ep.getX(k) * s);
          ep.setZ(k, ep.getZ(k) * s * 0.54);
        }
        earGeo.computeVertexNormals();
        const earO = new THREE.Mesh(earGeo, hm);
        earO.position.y = 0.048;
        earG.add(earO);
        // 안쪽 분홍 세모 — 바깥 귀 앞면 경사를 따라 살짝 눕혀 겹침(z-fighting)을 없앤다
        const earI = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.082, 12), innerPink);
        earI.scale.set(1.0, 1.0, 0.22);
        earI.position.set(0, 0.036, 0.030);
        earI.rotation.x = -0.30;
        earG.add(earI);
        arc.add(earG);
      }

    } else if (kindH === 'band') {
      // 담이 노란 쿠션 머리띠 — 머리카락 곡면에 꼭 맞게 밀착하면서도 또렷이 드러난다
      const RB = hairR + 0.016;
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(RB, 0.025, 12, 28, Math.PI * 0.82), hm);
      arc.scale.set(HEAD_SX * 1.00, HEAD_SY * 0.97, 1);
      arc.position.set(0, -0.008, 0.024);
      arc.rotation.z = Math.PI * 0.09;
      arc.rotation.x = -0.14;
      hatG.add(arc);
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 12), hm);
      knot.scale.set(1.22, 0.78, 0.92);
      knot.position.set(0, RB * HEAD_SY * 0.97 + 0.002, 0.074);
      hatG.add(knot);

    } else if (kindH === 'bow') {
      // 하루 빨간 빅 리본 — 입체 매듭 + 양쪽 풍성한 리본 날개 + 아래 리본 꼬리 2개
      const bowG = new THREE.Group();
      bowG.position.set(HEAD_SX * HEAD_R * 0.56, HEAD_R * 0.98, 0.08);
      bowG.rotation.z = -0.44;
      bowG.rotation.y = 0.22;
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 12), hmDark);
      knot.scale.set(0.95, 0.88, 0.85);
      bowG.add(knot);
      for (const sgn of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.SphereGeometry(0.074, 16, 14), hm);
        wing.scale.set(1.18, 0.72, 0.44);
        wing.position.set(sgn * 0.078, 0.012, 0);
        wing.rotation.z = sgn * 0.22;
        wing.rotation.y = sgn * -0.18;
        bowG.add(wing);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.092, 0.014), hm);
        tail.position.set(sgn * 0.038, -0.056, -0.006);
        tail.rotation.z = sgn * 0.30;
        bowG.add(tail);
      }
      hatG.add(bowG);

    } else if (kindH === 'headphones') {
      const padM = clay(0x5c7ec2, 0.65);
      extraMats.push(padM);
      const bandR = hairR + 0.020;
      const bandG = new THREE.Group();
      bandG.position.set(0, 0.01, -0.015);
      bandG.rotation.x = -0.12;
      bandG.scale.set(HEAD_SX * 0.99, HEAD_SY * 0.96, 1);
      bandG.add(new THREE.Mesh(new THREE.TorusGeometry(bandR, 0.018, 10, 30, Math.PI), hm));
      hatG.add(bandG);
      const earX = bandR * HEAD_SX * 0.99;
      for (const sgn of [-1, 1]) {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.046, 20), hm);
        cup.rotation.z = sgn * Math.PI / 2;
        cup.position.set(sgn * (earX + 0.01), 0.0, -0.015);
        hatG.add(cup);
        const cushion = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.018, 10, 20), padM);
        cushion.rotation.y = Math.PI / 2;
        cushion.position.set(sgn * (earX - 0.012), 0.0, -0.015);
        hatG.add(cushion);
      }
    }
  }

  if (who.hairpin === 'flower') {
    // 단추 오른쪽 머리 위의 3D 입체 꽃 비녀(칸자시)
    const pinG = new THREE.Group();
    pinG.name = 'hairpin';
    const anchor = headPt(0.24 * Math.PI, 0.88, 1.075);
    pinG.position.copy(anchor);
    pinG.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), anchor.clone().normalize());

    const petalMat = clay(0xfffef8, 0.48);
    const innerPetalMat = clay(0xf7ecd8, 0.52);
    const centerMat = clay(0xf2bd38, 0.42);
    const leafMat = clay(0x64b34a, 0.55);
    const stemMat = clay(0xd8a64a, 0.40);
    extraMats.push(petalMat, innerPetalMat, centerMat, leafMat, stemMat);

    const calyx = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.038, 14), leafMat);
    calyx.rotation.x = -Math.PI / 2;
    calyx.position.z = 0.016;
    pinG.add(calyx);

    for (let k = 0; k < 5; k++) {
      const pPivot = new THREE.Group();
      pPivot.rotation.z = k * 1.2566;
      const pet = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 12), petalMat);
      pet.scale.set(0.88, 1.32, 0.54);
      pet.position.set(0, 0.042, 0.036);
      pet.rotation.x = -0.58;
      pPivot.add(pet);
      pinG.add(pPivot);
    }
    for (let k = 0; k < 5; k++) {
      const pPivot = new THREE.Group();
      pPivot.rotation.z = k * 1.2566 + 0.6283;
      const pet = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 10), innerPetalMat);
      pet.scale.set(0.84, 1.24, 0.52);
      pet.position.set(0, 0.028, 0.044);
      pet.rotation.x = -0.84;
      pPivot.add(pet);
      pinG.add(pPivot);
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 12), centerMat);
    core.scale.set(1, 1, 0.85);
    core.position.set(0, 0, 0.042);
    pinG.add(core);
    for (let k = 0; k < 5; k++) {
      const a = k * 1.2566 + 0.3;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), centerMat);
      dot.position.set(Math.cos(a) * 0.018, Math.sin(a) * 0.018, 0.056);
      pinG.add(dot);
    }
    for (const [ang, tilt] of [[-0.55, -0.52], [-2.15, -0.48], [2.45, -0.55]]) {
      const lPivot = new THREE.Group();
      lPivot.rotation.z = ang;
      const lf = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 10), leafMat);
      lf.scale.set(0.62, 1.58, 0.38);
      lf.position.set(0, 0.056, 0.024);
      lf.rotation.x = tilt;
      lPivot.add(lf);
      pinG.add(lPivot);
    }
    for (const [bx, by, bz] of [[-0.054, 0.036, 0.036], [0.052, 0.042, 0.030]]) {
      const bud = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 12), petalMat);
      bud.scale.set(0.92, 1.15, 0.92);
      bud.position.set(bx, by, bz);
      pinG.add(bud);
    }
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0045, 0.155, 10), stemMat);
    stick.position.set(0.012, 0.048, 0.022);
    stick.rotation.z = -0.36;
    stick.rotation.x = 0.24;
    pinG.add(stick);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.013, 12, 10), centerMat);
    bead.position.set(0.038, 0.118, 0.039);
    pinG.add(bead);
    for (const [sx, sy, sz, rz, rx] of [[0.024, 0.068, 0.044, -0.38, 0.34], [-0.018, 0.072, 0.046, 0.28, 0.38]]) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.068, 8), centerMat);
      stem.position.set(sx, sy, sz);
      stem.rotation.z = rz;
      stem.rotation.x = rx;
      pinG.add(stem);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.010, 10, 8), centerMat);
      tip.position.set(sx - Math.sin(rz) * 0.034, sy + Math.cos(rz) * 0.034, sz + Math.sin(rx) * 0.024);
      pinG.add(tip);
    }
    head.add(pinG);
  }

  if (who.specs) {
    const [kindS, colS] = who.specs;
    const sm = clay(colS, 0.35);
    extraMats.push(sm);
    const specsG = new THREE.Group();
    specsG.name = 'specs';
    head.add(specsG);
    const thE = FACE_TOP + 0.455 * FACE_THETA;
    const phE = 0.244 * FACE_PHI;
    const rrE = HEAD_R * headProf(thE) * 1.045;
    const SLIM = kindS === 'slim';
    for (const sgn of [-1, 1]) {
      const p = new THREE.Vector3(
        Math.sin(thE) * Math.sin(sgn * phE) * rrE * HEAD_SX,
        Math.cos(thE) * rrE * HEAD_SY,
        Math.sin(thE) * Math.cos(sgn * phE) * rrE * HEAD_SZ);
      const n = p.clone().normalize();
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(
          SLIM ? 0.076 : 0.068,
          SLIM ? 0.006 : (kindS === 'round' ? 0.007 : 0.011), 10, 28), sm);
      if (SLIM) ring.scale.set(1.16, 0.88, 1);
      ring.position.copy(p);
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      specsG.add(ring);
      // 귀 쪽으로 이어지는 얇은 안경다리
      const temple = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.22, 8), sm);
      temple.rotation.x = Math.PI / 2;
      temple.position.set(sgn * (Math.abs(p.x) + 0.088), p.y, p.z - 0.13);
      temple.rotation.y = sgn * -0.22;
      specsG.add(temple);
      if (kindS === 'shade') {
        const lensMat = clay(0x232a3f, 0.30);
        extraMats.push(lensMat);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.062, 24), lensMat);
        lens.position.copy(p.clone().multiplyScalar(0.995));
        lens.quaternion.copy(ring.quaternion);
        specsG.add(lens);
      }
    }
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(SLIM ? 0.005 : 0.006, SLIM ? 0.005 : 0.006, 0.075, 8), sm);
    bridge.position.set(0, Math.cos(thE) * rrE * HEAD_SY + 0.008, Math.sin(thE) * rrE * HEAD_SZ * 0.99);
    bridge.rotation.z = Math.PI / 2;
    specsG.add(bridge);
  }
  body.add(head);

  // 발밑 그림자
  const shTex = (function () {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(0,0,0,.48)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 0.72),
    new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.014;
  root.add(shadow);

  // 내 캐릭터 발밑 고리
  let ring = null;
  if (opts.isMe) {
    ring = new THREE.Mesh(
      new THREE.RingGeometry(0.3, 0.37, 28),
      new THREE.MeshBasicMaterial({ color: 0xffc14d, transparent: true, opacity: 0.85, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.018;
    root.add(ring);
  }

  // 이름표
  let tag = labelSprite(opts.name || '익명', {
    size: 30, worldHeight: 0.19, bold: true,
    bg: opts.isMe ? 'rgba(255,186,80,.92)' : 'rgba(22,20,28,.78)',
    fg: opts.isMe ? '#2b1d05' : '#f2eee8'
  });
  tag.position.y = 1.70;
  root.add(tag);

  let bubble = null, bubbleT = 0;
  const ph = Math.random() * 6.28;
  let stride = 0;

  /* ---- 머리카락 흩날림 -------------------------------------------- */
  const swayAttr = hair.geometry.attributes.sway;
  const hairPos = hair.geometry.attributes.position;
  const hairRest = hair.geometry.userData.rest;
  const sway = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };
  let lastDir = 0, lastX = 0, lastZ = 0, seeded = false;

  function swayHair(p, dt, t, walking) {
    const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
    const px = num(p && p.x), pz = num(p && p.z), pd = num(p && p.dir);
    if (!seeded) { lastDir = pd; lastX = px; lastZ = pz; seeded = true; }
    const h = Math.max(dt, 1 / 120);

    let dd = pd - lastDir;
    while (dd > Math.PI) dd -= Math.PI * 2;
    while (dd < -Math.PI) dd += Math.PI * 2;
    lastDir = pd;
    const turn = Math.max(-6, Math.min(6, dd / h));

    const sp = Math.min(5, Math.hypot(px - lastX, pz - lastZ) / h);
    lastX = px; lastZ = pz;

    const tx = -turn * 0.022 + (walking ? Math.sin(stride * 0.5) * 0.016 : 0)
      + Math.sin(t * 0.9 + ph) * 0.005;
    const tz = -sp * 0.03 + Math.sin(t * 1.1 + ph * 1.7) * 0.005;
    const ty = (walking ? -Math.abs(Math.sin(stride)) * 0.016 : 0)
      + Math.sin(t * 1.4 + ph) * 0.004;

    const K = 48, D = 9;
    sway.vx += ((tx - sway.x) * K - sway.vx * D) * h;
    sway.vz += ((tz - sway.z) * K - sway.vz * D) * h;
    sway.x += sway.vx * h;
    sway.z += sway.vz * h;
    sway.y += (ty - sway.y) * Math.min(1, h * 10);
    sway.x = Math.max(-0.12, Math.min(0.12, sway.x));
    sway.z = Math.max(-0.12, Math.min(0.12, sway.z));

    const arr = hairPos.array, w = swayAttr.array;
    for (let i = 0; i < w.length; i++) {
      const k = i * 3, g = w[i];
      if (g === 0) continue;
      arr[k] = hairRest[k] + sway.x * g;
      arr[k + 1] = hairRest[k + 1] + sway.y * g;
      arr[k + 2] = hairRest[k + 2] + sway.z * g;
    }
    hairPos.needsUpdate = true;
  }

  const api = {
    root: root,
    body: body,
    head: head,
    name: opts.name || '익명',
    gone: false,
    hitMeshes: [torso, skull],

    setName(n) {
      if (n === api.name) return;
      api.name = n;
      root.remove(tag);
      tag.userData.dispose();
      tag = labelSprite(n || '익명', {
        size: 30, worldHeight: 0.19, bold: true,
        bg: opts.isMe ? 'rgba(255,186,80,.92)' : 'rgba(22,20,28,.78)',
        fg: opts.isMe ? '#2b1d05' : '#f2eee8'
      });
      tag.position.y = 1.70;
      tag.material.opacity = api.gone ? 0.35 : 1;
      root.add(tag);
    },

    setGone(on) {
      on = !!on;
      if (api.gone === on) return;
      api.gone = on;
      const mats = new Set([main, dark, hairMat, lockMat, capMat, skin, noseMat, shoe, white, faceMat, ...extraMats]);
      for (const mt of mats) {
        mt.transparent = on;
        mt.opacity = on ? 0.26 : 1;
        mt.depthWrite = !on;
        mt.needsUpdate = true;
      }
      tag.material.opacity = on ? 0.35 : 1;
    },

    say(text) {
      if (bubble) { root.remove(bubble); bubble.userData.dispose(); }
      const t = String(text);
      const lines = [];
      for (let i = 0; i < t.length && lines.length < 3; i += 16) lines.push(t.slice(i, i + 16));
      bubble = labelSprite(lines.join('\n'), {
        size: 30, worldHeight: 0.2 * lines.length + 0.06,
        bg: 'rgba(250,247,242,.96)', fg: '#241f2b', radius: 18
      });
      bubble.position.y = 1.96 + lines.length * 0.08;
      root.add(bubble);
      bubbleT = 0;
    },

    update(p, dt, t, hidden) {
      root.visible = !hidden;
      root.position.x = p.x;
      root.position.y = p.y || 0;
      root.position.z = p.z;
      root.rotation.y = p.dir;

      const sitting = p.st === 2;
      const walking = p.st === 1 && !sitting;
      stride += dt * (walking ? 10.2 : 0);
      const sw = Math.sin(stride);
      const air = !sitting && ((p.y || 0) - (p.fy || 0)) > 0.03;
      const k = Math.min(1, dt * 14);
      const ease = (j, axis, want) => { j.rotation[axis] += (want - j.rotation[axis]) * k; };

      // 모동숲 특유의 아장아장 통통 튀는 걸음새
      legs.forEach((L, i) => {
        const ph2 = i ? Math.PI : 0;
        const sg = Math.sin(stride + ph2);
        if (sitting) {
          ease(L.hip, 'x', -1.32); ease(L.knee, 'x', 1.25);
        } else if (air) {
          ease(L.hip, 'x', i ? 0.18 : -0.32); ease(L.knee, 'x', 0.55);
        } else if (walking) {
          ease(L.hip, 'x', sg * 0.54);
          ease(L.knee, 'x', 0.06 + Math.max(0, -Math.sin(stride + ph2 + 0.7)) * 0.72);
        } else {
          ease(L.hip, 'x', 0); ease(L.knee, 'x', 0.05);
        }
      });
      arms.forEach((A, i) => {
        const ph2 = i ? 0 : Math.PI;
        const sg = Math.sin(stride + ph2);
        if (sitting) {
          ease(A.sh, 'x', -0.20); ease(A.el, 'x', 0.44);
        } else if (air) {
          ease(A.sh, 'x', -0.95); ease(A.el, 'x', 0.5);
        } else if (walking) {
          ease(A.sh, 'x', A.rx + sg * 0.48);
          ease(A.el, 'x', A.erx + Math.max(0, sg) * 0.32);
          ease(A.sh, 'z', A.rz + sg * 0.06 * (i ? -1 : 1));
        } else {
          ease(A.sh, 'x', A.rx); ease(A.el, 'x', A.erx); ease(A.sh, 'z', A.rz);
        }
      });

      body.position.y = air ? 0.02
        : (walking ? Math.abs(sw) * 0.046 : Math.sin(t * 1.6 + ph) * 0.012);
      if (sitting) body.position.y = 0;
      body.rotation.z = walking ? sw * 0.045 : 0;
      body.rotation.y = walking ? sw * 0.08 : 0;
      head.rotation.z = walking ? sw * 0.045 : Math.sin(t * 1.2 + ph) * 0.022;
      if (!hidden) swayHair(p, dt, t, walking);

      const shut = Math.sin(t * 0.8 + ph * 3) > 0.985;
      if (shut !== (faceMat.map === faceShut)) {
        faceMat.map = shut ? faceShut : faceOpen;
        faceMat.emissiveMap = faceMat.map;
        faceMat.needsUpdate = true;
      }

      const h = Math.max(0, (p.y || 0) - (p.fy || 0));
      shadow.position.y = 0.014 - h;
      const sh = Math.max(0.35, 1 - h * 0.55);
      shadow.scale.set(sh, sh, 1);
      shadow.material.opacity = Math.max(0.25, 1 - h * 0.5) * (api.gone ? 0.3 : 1);
      if (ring) {
        ring.position.y = 0.018 - h;
        ring.material.opacity = (0.55 + Math.sin(t * 2.4) * 0.25) * (h > 0.03 ? 0.4 : 1);
      }

      if (bubble) {
        bubbleT += dt;
        if (bubbleT > 6.5) { root.remove(bubble); bubble.userData.dispose(); bubble = null; }
        else if (bubbleT > 5.5) bubble.material.opacity = 1 - (bubbleT - 5.5);
      }
    },

    dispose() {
      root.traverse((o) => {
        if (o.isMesh) { o.geometry.dispose(); }
        if (o.userData && o.userData.dispose) o.userData.dispose();
      });
      main.dispose(); dark.dispose(); hairMat.dispose();
      if (lockMat !== hairMat) lockMat.dispose();
      if (capMat !== hairMat) capMat.dispose();
      skin.dispose(); noseMat.dispose(); shoe.dispose(); white.dispose(); faceMat.dispose();
      faceOpen.dispose(); faceShut.dispose();
      shTex.dispose(); shadow.material.dispose();
      if (ring) ring.material.dispose();
      for (const mt of extraMats) mt.dispose();
      for (const tx of extraTexs) tx.dispose();
    }
  };

  return api;
}
