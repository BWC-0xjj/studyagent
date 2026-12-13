const paths = {
  home: 'M3 10L12 3l9 7v10H15v-7H9v7H3Z',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',
  chart: 'M4 20h16M6 16V9m6 7V4m6 12v-5',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  back: 'M20 12H4m7-7-7 7 7 7',
  down: 'M6 9l6 6 6-6',
  next: 'M9 6l6 6-6 6',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
  sound: 'M3 9v6h4l5 4V5L7 9ZM16 9q3 3 0 6m3-9q6 6 0 12',
  flag: 'M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0',
  spark: 'M10 3Q10 12 2 13q8 0 8 9 1-9 9-9-8-1-9-10M19 2v6M16 5h6',
  check: 'M4 12l5 5L20 6',
  close: 'M6 6l12 12M6 18 18 6',
  bulb: 'M9 18c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9ZM10 21h4',
  user: 'M4 21v-2a8 6 0 0 1 16 0v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  play: 'M7 4v16l13-8Z',
  grid: 'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
  calendar: 'M4 5h16v16H4ZM8 3v4m8-4v4M4 10h16',
  repeat: 'M4 11a8 8 0 1 1 2 7M4 4v7h7',
}
const icon = (key, size = 20) =>
  '<svg aria-hidden="true" width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[key] +
  '"/></svg>'
const svg = (body, view = '0 0 100 100') =>
  '<svg aria-hidden="true" viewBox="' + view + '">' + body + '</svg>'
const group = (x, y, k, body, rot = 0) =>
  '<g transform="translate(' + x + ' ' + y + ') rotate(' + rot + ') scale(' + k + ')">' + body + '</g>'
const ell = (x, y, rx, ry, c) =>
  '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + c + '"/>'
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('')
const apple =
  '<path fill="#74442c" d="M48 32Q48 12 40 8L47 6Q55 17 52 32"/><path fill="#388755" d="M52 23Q54 2 78 5Q73 26 52 23"/><path fill="#fb5542" d="M50 28C-5 4 4 104 47 91Q50 90 54 91C94 104 107 5 50 28"/><path fill="#e84534" d="M16 67Q65 97 86 37C98 61 77 99 54 91Q50 90 47 91Q25 97 16 67"/>' +
  ell(30, 43, 6, 8, '#ffb394')
const star = svg(
  '<path d="M42 12Q50-2 58 12L69 33 91 37Q105 39 94 51L77 68 80 88Q82 100 68 95L50 85 29 95Q17 100 20 86L23 66 6 51Q-4 39 10 37L33 33Z" fill="#ffbe24"/><path d="M42 21L35 37 17 40" stroke="#ffe778" stroke-width="7" stroke-linecap="round" fill="none"/>',
)
const logo = svg(
  '<path d="M9 32Q21 11 41 30Q32 2 52 3Q73 4 62 30Q86 10 93 33Q97 49 74 55Q98 69 82 85Q72 97 54 75L50 97H39L44 75Q18 99 8 79Q1 64 26 54Q1 52 9 32" fill="#159c75"/>' +
    ell(49, 51, 19, 18, '#ffcf4a') +
    ell(43, 49, 2.7, 4, '#273e37') +
    ell(56, 49, 2.7, 4, '#273e37') +
    '<path d="M44 56q5 5 10 0" stroke="#273e37" stroke-width="3" fill="none"/>',
)
const face =
  ell(33, 54, 3.3, 4.8, '#45322c') +
  ell(67, 54, 3.3, 4.8, '#45322c') +
  ell(23, 63, 7, 4, '#ffb4a2') +
  ell(77, 63, 7, 4, '#ffb4a2') +
  '<path d="M43 61q3 6 7 0 4 6 7 0" stroke="#45322c" stroke-width="2.5" stroke-linecap="round" fill="none"/>'
const rabbit =
  '<g transform="rotate(-15 32 25)">' +
  ell(32, 10, 12, 32, '#fffaf0') +
  ell(32, 8, 6, 21, '#ffbfaa') +
  '</g><g transform="rotate(13 68 25)">' +
  ell(68, 10, 12, 32, '#fffaf0') +
  ell(68, 8, 6, 21, '#ffbfaa') +
  '</g>' +
  ell(50, 52, 45, 36, '#fffaf0') +
  face
const avatar = svg(ell(50, 50, 50, 50, '#ffe4b5') + group(11, 25, 0.78, rabbit))
const flower = (x, y, k, c) =>
  group(
    x,
    y,
    k,
    many(5, (i) => group(0, 0, 1, ell(0, -5, 3.5, 5, c), i * 72)) + ell(0, 0, 3.6, 3.6, '#ffb32c'),
  )
const cloud = '<path fill="#fffef5" d="M0 30Q-5 10 21 12C22-10 57-12 62 9Q81 1 87 20Q107 16 109 30Z"/>'
const tree =
  '<path d="M-4 0L-2-33h6L6 0" fill="#9c8150"/>' +
  ell(0, -40, 17, 29, '#73bc75') +
  ell(-5, -46, 11, 21, '#87cd77')
const basket =
  '<path fill="none" stroke="#ac6331" stroke-width="8" d="M15 56Q17-18 51 4Q83-5 89 56"/>' +
  group(4, 5, 0.54, apple, -12) +
  group(53, -4, 0.5, apple, 14) +
  group(28, 11, 0.53, apple) +
  '<path d="M0 40H101L91 86Q88 94 80 94H21Q12 94 10 86Z" fill="#e48b35"/><path d="M4 55H97M9 72H93M17 88H86" stroke="#ffbb56" stroke-width="8"/><path d="M26 40l6 54M50 40v54M75 40l-6 54" stroke="#bd6b28" stroke-width="4"/><rect y="34" x="-4" width="109" height="13" rx="6" fill="#ffcb66"/>'
const duck =
  '<path d="M8 54Q19 68 43 53Q66 39 78 65C87 97 6 103 8 54" fill="#ffbf24"/>' +
  ell(60, 40, 26, 25, '#ffcd35') +
  ell(84, 45, 12, 6, '#ff863e') +
  ell(68, 35, 3, 4, '#3c3229') +
  ell(59, 45, 5, 3, '#ff9862') +
  ell(37, 69, 18, 10, '#ffe476')
const bus =
  '<rect x="3" y="22" width="94" height="58" rx="13" fill="#ffba24"/><rect x="3" y="63" width="94" height="11" rx="3" fill="#f99026"/>' +
  many(
    3,
    (i) => '<rect x="' + (11 + i * 29) + '" y="31" width="23" height="25" rx="5" fill="#fff9e9"/>',
  ) +
  many(2, (i) => ell(24 + i * 52, 80, 12, 12, '#344959') + ell(24 + i * 52, 80, 5, 5, '#ddd'))
const pie =
  '<path d="M48 8A42 42 0 1 0 90 51H48" fill="#30b992"/><path d="M54 2A43 43 0 0 1 97 45H54" fill="#ffb623"/><path d="M48 51L19 80A41 41 0 0 0 90 51" fill="#538dec"/>'
const blocks = many(3, (i) =>
  group(
    [8, 53, 30][i],
    [51, 51, 8][i],
    1,
    '<rect width="40" height="40" rx="9" fill="' +
      ['#fa8260', '#22b99a', '#ffbb2b'][i] +
      '"/>' +
      ell(20, 20, 7, 7, '#fff9de'),
  ),
)
const drawings = {
  apple,
  duck,
  bus,
  pie,
  blocks,
  basket,
  fraction:
    '<circle cx="48" cy="52" r="38" fill="#1fb992"/><path d="M48 52V14a38 38 0 0 1 38 38Z" fill="#ffd478"/><path d="M48 15v74M11 52h75" stroke="white" stroke-width="4"/>',
  glass:
    '<path fill="#fff" stroke="#2a8791" stroke-width="5" d="M14 14H85L76 88H24Z"/><path fill="#42bbdc" d="M21 43Q37 31 51 43T79 43L73 85H27Z"/><path stroke="white" stroke-width="4" d="M28 54h14M30 65h8M32 76h14"/><circle cx="58" cy="63" r="6" fill="#b8f1ff"/>',
  walk: '<path stroke="#2c596b" stroke-width="7" fill="none" stroke-linecap="round" d="M25 61L14 82M25 61L38 82M74 61L86 82M74 61L62 82"/><rect x="13" y="34" width="24" height="34" rx="11" fill="#16aa87"/><rect x="62" y="34" width="24" height="34" rx="11" fill="#ff894a"/><circle cx="25" cy="23" r="14" fill="#e39963"/><circle cx="74" cy="23" r="14" fill="#714d40"/>',
  paper:
    '<path fill="#0b937d" d="M7 21L93 7 77 93Z"/><path fill="#47c6b1" d="M7 21L34 89 77 93Z"/><path fill="#ffba68" d="M34 89L48 43 77 93Z"/>',
  cube: '<path fill="#49adca" d="M10 28L55 10 91 27 91 70 46 91 10 73Z"/><path fill="#1a9c86" d="M10 28L46 46V91L10 73Z"/><path fill="#ffcc6b" d="M10 28L55 10 91 27 46 46Z"/>',
  ship: '<path fill="#275769" d="M6 60H94L75 83H22Z"/><path fill="#ff8245" d="M45 55V5L85 55Z"/><path fill="#11b095" d="M39 55V20L13 55Z"/><path fill="none" stroke="#53b8de" stroke-width="6" d="M7 84q10 9 20 0t20 0t20 0t20 0"/>',
  tree:
    '<path d="M16 50L49 27 84 12M16 50L49 73 84 88M49 27L84 38M49 73L84 62" fill="none" stroke="#386773" stroke-width="5"/>' +
    [
      [16, 50],
      [49, 27],
      [49, 73],
      [84, 12],
      [84, 38],
      [84, 62],
      [84, 88],
    ]
      .map(([x, y], i) => ell(x, y, 9, 9, i < 3 ? '#0fa587' : '#ff985a'))
      .join(''),
}
function landscape(art) {
  const heroItem = art === 'apple' ? basket : drawings[art]
  return (
    '<svg class="landscape" viewBox="0 0 1100 310" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">' +
    '<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#a9e4fb"/><stop offset="1" stop-color="#f5fff0"/></linearGradient><linearGradient id="veil"><stop stop-color="#e1f7fd"/><stop offset=".34" stop-color="#e1f7fd" stop-opacity=".95"/><stop offset=".61" stop-color="#e1f7fd" stop-opacity="0"/></linearGradient></defs><path fill="url(#sky)" d="M0 0h1100v310H0z"/>' +
    group(392, 48, 0.92, cloud) +
    group(574, 106, 1.32, cloud) +
    group(835, 37, 0.65, cloud) +
    group(940, 122, 1.2, cloud) +
    '<path d="M0 260Q390 185 530 204Q710 108 860 209Q999 146 1100 180V310H0" fill="#a3da92"/><path d="M0 235Q420 149 733 241Q964 155 1100 214V310H0" fill="#7ec978"/>' +
    [432, 494, 544, 570, 612, 889, 930, 972]
      .map((x, i) => group(x, 221 + (i % 2) * 12, 1 + (i % 3) * 0.35, tree))
      .join('') +
    '<path d="M0 242Q270 185 588 255Q780 191 1100 217V310H0" fill="#b3e474"/><path d="M0 286Q545 219 690 283Q898 233 1100 246V310H0" fill="#97d86c"/>' +
    '<path d="M1007 239Q1030 164 988 106L1005 96 1038 145 1073 62 1103 89Q1048 173 1067 241Z" fill="#ac693d"/>' +
    [
      [995, 49, 76],
      [1045, 73, 74],
      [1103, 82, 80],
      [929, -2, 66],
    ]
      .map(([x, y, r]) => ell(x, y, r, r * 0.89, '#41ad69'))
      .join('') +
    [
      [984, 6, 74],
      [1063, 27, 82],
      [1120, 64, 58],
      [941, 0, 58],
    ]
      .map(([x, y, r]) => ell(x, y, r, r, '#69c763'))
      .join('') +
    (art === 'apple'
      ? group(936, 37, 0.49, apple, -14) +
        group(1024, 50, 0.57, apple, 14) +
        group(1063, -15, 0.54, apple)
      : '') +
    ell(790, 265, 151, 17, '#74bd5d') +
    group(
      667,
      54,
      1.88,
      ell(51, 87, 31, 32, '#f9ebd3') +
        ell(26, 111, 15, 9, '#fff8e9') +
        ell(72, 111, 15, 9, '#fff8e9') +
        '<path d="M20 95Q50 103 82 93L78 110Q58 120 23 110" fill="#239e83"/><path d="M24 76L12 93 34 86 52 96 76 76Z" fill="#ff943e"/>' +
        rabbit +
        group(0, 74, 1, ell(13, 15, 10, 14, '#fffaf0'), -12) +
        ell(81, 86, 10, 14, '#fffaf0'),
      -4,
    ) +
    group(831, 155, 1.24, heroItem, 3) +
    group(588, 196, 0.8, duck) +
    many(28, (i) =>
      group(
        399 + ((i * 137) % 697),
        276 + ((i * 29) % 34),
        0.65 + (i % 3) * 0.2,
        '<path d="M0 0l-4-6M5 0l3-6" stroke="#6abe59" stroke-width="3" stroke-linecap="round"/>',
      ),
    ) +
    [
      [564, 285],
      [657, 261],
      [969, 257],
      [1012, 291],
      [1076, 270],
      [477, 252],
      [930, 299],
      [537, 295],
      [990, 238],
    ]
      .map(([x, y], i) => flower(x, y, 1 + (i % 3) * 0.28, i % 3 ? '#fffdf2' : '#ffe44d'))
      .join('') +
    '<path d="M0 0h1100v310H0z" fill="url(#veil)"/></svg>'
  )
}

export { icon, svg, star, avatar, logo, landscape, drawings, many, apple, duck }
