// Tiny inventory symbols, drawn on the same 18 × 18 grid as the album badges.
const symbols = {
  ribbon: `
    <path fill="currentColor" d="M7 8h4l4 7h-3v2l-3-6-3 6v-2H3z"/>
    <path fill="currentColor" d="M2 2h3l4 4 4-4h3v8h-3L9 8l-4 2H2z"/>
    <path fill="#bd7655" d="M4 6h3v2H4zm7 0h3v2h-3z"/>
    <path fill="#ffcf55" d="M7 5h4v4H7z"/> `,
  medal: `
    <path fill="currentColor" d="M3 1h4l4 6H7zm8 0h4l-4 6H7z"/>
    <path fill="#ef9c2a" d="M6 6h6v1h2v2h1v5h-2v2H5v-2H3V9h1V7h2z"/>
    <path fill="#ffe37d" d="M6 7h6v2h1v4h-2v1H7v-1H5V9h1z"/>
    <path fill="#fffce0" stroke="none" d="M8 8h2v2h2v1h-2v2H8v-2H6v-1h2z"/> `,
  bookmark: `
    <path fill="#bd7655" d="M3 2h12v14H3z"/>
    <path fill="#fff8d1" d="M4 12h10v3H4z"/>
    <path fill="currentColor" d="M3 2h11v10H3z"/>
    <path fill="#ffe37d" d="M9 1h4v8l-2-2-2 2z"/>
    <path stroke="#fff4ad" d="M5 4v6"/> `,
  letter: `
    <path fill="#eaa34c" d="M1 5h16v11H1z"/>
    <path fill="#fffad8" d="M3 2h12v11H3z"/>
    <path stroke="#c1955e" d="M5 4h7M5 6h5"/>
    <path fill="#ffdc8e" d="M1 6l8 5 8-5v10H1z"/>
    <path fill="currentColor" d="M6 9h5v1h1v3h-1v1H7v-1H6z"/> `,
  flower: `
    <path stroke="#4c7533" stroke-width="2" d="M9 8v9m0-3-4-3m4 5 5-5"/>
    <path fill="#94c64a" d="M2 11h4l2 3H5zm9 3 2-4h3l-1 3z"/>
    <path fill="currentColor" d="M7 1h4v2h3v4h-2v3H9V9H8v1H5V7H3V3h4z"/>
    <path fill="#ffe365" d="M7 4h4v3H7z"/> `,
  box: `
    <path fill="currentColor" d="M3 7h12v9H3z"/>
    <path fill="#bd7655" d="M3 2h3l3 3 3-3h3v3H3z"/>
    <path fill="currentColor" d="M2 5h14v4H2z"/>
    <path fill="#ffdd62" d="M7 5h4v11H7z"/>
    <path stroke="#fff1aa" d="M3 6h3m6 0h3"/> `,
};

export function keepsakeIcon(name: string) {
  const symbol = /花|玫瑰|蔷薇|丁香|叶/.test(name) ? symbols.flower :
    /缎带|丝|绳|织带|手环|发带|绶带|腕带/.test(name) ? symbols.ribbon :
    /章|徽|牌|扣|币/.test(name) ? symbols.medal :
    /签|本|书|记录|册/.test(name) ? symbols.bookmark :
    /信|券|卡|票|笺|片|纸/.test(name) ? symbols.letter : symbols.box;
  const color = /白|银|雪/.test(name) ? "#fffbe8" : /青|绿|竹/.test(name) ? "#89c871" :
    /紫|星|夜/.test(name) ? "#b394e2" : /蓝|海|风|空/.test(name) ? "#78ccea" : "#f9806e";
  return `<svg class="souvenir" aria-hidden="true" viewBox="0 0 18 18" shape-rendering="crispEdges"
    color="${color}" stroke="#73371d" stroke-linejoin="round">${symbol}</svg>`;
}
