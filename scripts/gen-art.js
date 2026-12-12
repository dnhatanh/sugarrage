// Vẽ hình cookie và trang trí (SVG tự tạo, không dùng ảnh của ai).
import { writeFileSync } from 'node:fs';
const out = new URL('../public/img/', import.meta.url);
let seed = 1;
const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const between = (a, b) => a + rnd() * (b - a);
const f = (n) => n.toFixed(1);

function blob(cx, cy, r, wobble, n = 18) {
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, rr = r * (1 + between(-wobble, wobble));
    return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
  });
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let d = `M${mid(pts[n - 1], pts[0]).map(f)}`;
  pts.forEach((p, i) => { d += `Q${p.map(f)} ${mid(p, pts[(i + 1) % n]).map(f)}`; });
  return d + 'Z';
}
const spot = (rmax) => { const a = between(0, Math.PI * 2), r = Math.sqrt(rnd()) * rmax; return [200 + Math.cos(a) * r, 200 + Math.sin(a) * r]; };

function chips(n, color, size, light = '#ffffff') {
  let s = '';
  for (let i = 0; i < n; i++) {
    const [x, y] = spot(125), r = size * between(0.7, 1.25);
    s += `<path d="${blob(x + 3, y + 5, r, 0.25, 7)}" fill="#000" opacity=".28"/><path d="${blob(x, y, r, 0.25, 7)}" fill="${color}"/><ellipse cx="${f(x - r * 0.25)}" cy="${f(y - r * 0.35)}" rx="${f(r * 0.4)}" ry="${f(r * 0.2)}" fill="${light}" opacity=".3"/>`;
  }
  return s;
}
function sprinkles(n) {
  const colors = ['#e8456b', '#ffc93c', '#4bb3a7', '#6c63d9', '#fff4e6', '#f4772e'];
  return Array.from({ length: n }, () => {
    const [x, y] = spot(130);
    return `<rect x="${f(x)}" y="${f(y)}" width="18" height="6" rx="3" fill="${colors[Math.floor(rnd() * colors.length)]}" transform="rotate(${f(between(0, 180))} ${f(x)} ${f(y)})"/>`;
  }).join('');
}
const swirl = (color) => {
  let d = 'M200 200';
  for (let t = 0.4; t < Math.PI * 5.6; t += 0.25) d += `L${f(200 + Math.cos(t) * t * 6)} ${f(200 + Math.sin(t) * t * 6)}`;
  return `<path d="${d}" fill="none" stroke="#6b2a1c" stroke-opacity=".2" stroke-width="30" stroke-linecap="round" stroke-linejoin="round" transform="translate(3 6)"/><path d="${d}" fill="none" stroke="${color}" stroke-width="27" stroke-linecap="round" stroke-linejoin="round"/>`;
};
const drizzle = (color) => Array.from({ length: 6 }, (_, i) => {
  const y = 100 + i * 40 + between(-8, 8);
  return `<path d="M${f(80 + between(0, 30))} ${f(y + 14)}C150 ${f(y - 26)} 230 ${f(y + 36)} ${f(322 - between(0, 30))} ${f(y - 10)}" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round"/>`;
}).join('');

function cookie(base, edge, toppings) {
  const shape = blob(200, 200, 168, 0.035, 26);
  let cracks = '';
  for (let i = 0; i < 26; i++) {
    const [x, y] = spot(140);
    cracks += `<path d="M${f(x)} ${f(y)}q${f(between(-20, 20))} ${f(between(-14, 14))} ${f(between(-34, 34))} ${f(between(-24, 24))}" stroke="${edge}" stroke-width="${f(between(2, 5))}" fill="none" stroke-linecap="round" opacity=".55"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
<defs><radialGradient id="g" cx=".42" cy=".38" r=".65"><stop offset="0" stop-color="${base}"/><stop offset=".72" stop-color="${base}"/><stop offset="1" stop-color="${edge}"/></radialGradient>
<filter id="t" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="4" seed="${seed % 97}" result="n"/><feDiffuseLighting in="n" surfaceScale="6" lighting-color="#fff" result="l"><feDistantLight azimuth="225" elevation="52"/></feDiffuseLighting><feComposite in="SourceGraphic" in2="l" operator="arithmetic" k1="1.15" k2=".12" result="c"/><feComposite in="c" in2="SourceAlpha" operator="in"/></filter></defs>
<path d="${shape}" fill="#000" opacity=".25" transform="translate(6 12)"/>
<g filter="url(#t)"><path d="${shape}" fill="url(#g)"/>${cracks}</g>
${toppings()}
</svg>`;
}

const gold = ['#e2a955', '#a8631f'], dark = ['#5a3020', '#2e160e'];
const list = {
  'classic': [gold, () => chips(17, '#4a2314', 17)],
  'sea-salt': [['#d9964a', '#8f4d17'], () => chips(8, '#3d1d10', 19) + chips(38, '#fffaf0', 3.5)],
  'oatmeal': [['#cf9a5c', '#8a5a2a'], () => chips(60, '#efd3a0', 7) + chips(16, '#4d1f2a', 11)],
  'double-choco': [dark, () => chips(20, '#2a120b', 18, '#d9a27a') + chips(7, '#8a4c2d', 14)],
  'white-choco': [dark, () => chips(22, '#f6ead2', 15)],
  'choco-hazelnut': [['#8a5232', '#4f2a18'], () => chips(10, '#d8a066', 19) + chips(12, '#3a1a0e', 12)],
  'biscoff': [['#dfae68', '#a96a2c'], () => swirl('#fbf1de') + drizzle('#a8652c') + chips(10, '#c98a46', 9)],
  'red-velvet': [['#a81f35', '#64101f'], () => chips(24, '#fbeede', 13)],
  'matcha': [['#a9b85e', '#6c7c2e'], () => chips(17, '#f8efd8', 17)],
  'strawberry': [['#f0c58a', '#b9813f'], () => swirl('#f7b9c4') + chips(16, '#c92c4a', 10)],
  'confetti': [['#eec075', '#b4782e'], () => sprinkles(75)],
  'rage-box': [['#d99a4c', '#8c4d18'], () => chips(14, '#3d1d10', 22) + chips(8, '#f6ead2', 15) + drizzle('#5a2a14') + sprinkles(20)],
};
Object.entries(list).forEach(([name, [[base, edge], top]], i) => {
  seed = 1000 + i * 7919;
  writeFileSync(new URL(`${name}.svg`, out), cookie(base, edge, top));
});

// Nơ ruy băng
writeFileSync(new URL('bow.svg', out), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 150">
<defs><linearGradient id="r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a3243f"/><stop offset=".5" stop-color="#6e1028"/><stop offset="1" stop-color="#8f1b36"/></linearGradient></defs>
<g fill="url(#r)"><path d="M112 52C80 70 62 108 34 138l22-6 6 16c22-30 44-62 62-82z"/><path d="M128 52c32 18 50 56 78 86l-22-6-6 16c-22-30-44-62-62-82z"/>
<path d="M116 46C90 10 34-2 20 26s14 52 96 30z"/><path d="M124 46c26-36 82-48 96-20s-14 52-96 30z"/><rect x="103" y="36" width="34" height="30" rx="11"/></g>
<g stroke="#4a0718" stroke-width="2" fill="none" opacity=".55"><path d="M104 48C78 40 52 30 36 36M136 48c26-8 52-18 68-12M110 40q10 12 0 24M130 40q-10 12 0 24"/></g></svg>`);

// Đĩa lót ren
const lace = Array.from({ length: 30 }, (_, i) => {
  const a = (i / 30) * Math.PI * 2, x = 200 + Math.cos(a) * 180, y = 200 + Math.sin(a) * 180;
  return `<circle cx="${f(x)}" cy="${f(y)}" r="20"/>`;
}).join('');
const holes = Array.from({ length: 30 }, (_, i) => {
  const a = (i / 30) * Math.PI * 2;
  return `<circle cx="${f(200 + Math.cos(a) * 181)}" cy="${f(200 + Math.sin(a) * 181)}" r="6"/><circle cx="${f(200 + Math.cos(a + 0.105) * 164)}" cy="${f(200 + Math.sin(a + 0.105) * 164)}" r="3.5"/>`;
}).join('');
writeFileSync(new URL('doily.svg', out), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
<g fill="#fff">${lace}<circle cx="200" cy="200" r="180"/></g><g fill="#eccbd0">${holes}</g>
<circle cx="200" cy="200" r="152" fill="#f4eeee"/><circle cx="200" cy="200" r="146" fill="#fffdfb"/><circle cx="200" cy="200" r="112" fill="none" stroke="#eadfdf" stroke-width="3"/></svg>`);

writeFileSync(new URL('favicon.svg', out), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#d99a4c"/><g fill="#6e1028"><circle cx="22" cy="22" r="6"/><circle cx="43" cy="27" r="5"/><circle cx="27" cy="43" r="5"/><circle cx="44" cy="45" r="4"/></g></svg>`);
console.log('ok');
