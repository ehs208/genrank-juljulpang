// Inline linework keeps the ferry and the stamp ink crisp on small screens.
const paths={
  anchor:'M12 8v13M9 13h6M3 15c0 4 5 6 9 6s9-2 9-6M1 17l2-3 3 2m12 0 3-2 2 3M15 5a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z',
  point:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0Zm-4 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  back:'M8 4 2.5 10 8 15.5M3 10h12a6 6 0 1 1 0 12h-4',
  pin:'M4 20l6-6m-6-2 8 8 1.5-5.5L20 8l1-2-3-3-2 1-6.5 6.5Z',
  out:'M8 5H4v15h15v-4M12 3h9v9M21 3l-11 11',
  left:'m14 5-7 7 7 7',
  right:'m10 5 7 7-7 7',
  down:'m5 9 7 7 7-7',
  add:'M4 12h16M12 4v16',
  cross:'m5 5 14 14M5 19 19 5',
  check:'m3 12 6 6L21 5',
  share:'M5 10H3v11h18V10h-2M12 14V2M7 7l5-5 5 5',
  swap:'M2 8h18l-5-5m7 13H4l5 5',
  copy:'M10 8h9q2 0 2 2v10q0 2-2 2h-9q-2 0-2-2V10q0-2 2-2Zm5-4q0-2-2-2H5Q3 2 3 4v11q0 1 2 1',
  ticket:'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4ZM8 5v2m0 4v2m0 4v2',
  calendar:'M3 5h18v16H3ZM7 2v6m10-6v6M3 11h18M7 16h3',
  camera:'M3 8h4l2-3h6l2 3h4v12H3ZM16 14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z'
}
export const ink=key=>`<svg class="tr-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[key]}"/></svg>`

export const pennant=`<svg viewBox="0 0 34 28" class="tr-pennant" aria-hidden="true" fill="currentColor">
  <path d="M1 18c8 0 10-5 15-16v16H1Zm18-13c2 6 6 11 12 13H19ZM1 21h31l-5 5H8Z"/>
</svg>`

// A two-ink seascape. Shorelines continue into the white of the page.
export const ferry=`<svg viewBox="0 0 460 266" class="tr-ferry" aria-hidden="true" focusable="false" fill="none">
  <circle cx="296" cy="76" r="57" fill="#f45f3c"/>
  <g fill="#faf9f5"><path d="M196 62h114l-49 3h-73ZM276 87h95l-65 4-49-1zM201 110h110l-25 6H185z"/></g>
  <path fill="#dce6f1" d="M57 162q26-4 43-14c7-4 18-5 23-8 12-6 20-7 24-6 9-6 19-22 34-21l12-6 20 6 10 9 7-1 29 12 13 2 16 12 44 9-9 5z"/>
  <path fill="#95b6d7" d="M10 171l30-3 27-7 10-1 24-7 12-2 22-11 23-4 13-4 18 7 8 7 16 7 37 15z"/>
  <g fill="#124697">
    <path d="M25 188l23-4 36-1 40-3 34 3 77-5 16 6 95-7 104 4-166 8-32-2-17 5-54-3-33 2-21-3-29 2-26-2zM5 197l58-3 67 3-72 3zM148 196l157-4 69 6-167 3zM326 204l86-2 28 4-64 2zM89 207l93-3-40 5-30 1zM120 215l34 1-4 3-60-1zM187 206l115-1 28 3-93 3zM261 215l127-3-28 4-73 3zM182 225l81-3-3 4-121 1zM55 204l31 2-5 2H50zM209 236l73-2 12 3-55 2zM98 233l54-2-12 4zM297 224l40-1-9 4h-41zM186 247l62-1-13 3-59 1Z"/>
    <path d="M121 174c13-5 27-7 43-8l10-7 20-6 13-1 11-9h11l20-9 13 3 19-6 13-7 16 2 12-4 7 3 13-1 18 14 3 5 9 2 6 6 17 2 10 7 13 4 32 12-75-1-48 3-55-2-43 3-44-3z"/>
    <path d="M309 130l6-50h19l6 52zM311 81l-3-6h33l-3 6zM311 62l13-10 14 10zM322 54v-8h4v8zM313 62h23v13h-23z"/>
    <path d="M252 136v-16h25v13l-20 4zM248 120l15-9 17 9zM285 134v-16h17v12zM282 118l10-7 13 7z"/>
  </g>
  <path stroke="#124697" stroke-width="2" d="M308 74v-6h33v6M338 69v5m-27-6v6"/>
  <path fill="#faf9f5" d="M317 64h6v10h-6zM326 64h6v10h-6zM317 82h11l2 36-14 4-4 3zM255 122h16v9l-16 4zM287 120h12v8l-12 3z"/>
  <path fill="#124697" d="M318 88h3v6h-3zM318 100h3v5h-3zM318 113h5v9h-5zM258 124h5v10h-5zM266 124h3v4h-3zM290 122h3v7h-3z"/>
  <g fill="#faf9f5">
    <path d="M162 169l44-11-16 8 20-1-46 8zM225 154l38-13-20 11-37 7zM250 158l39-17-22 14zM285 138l35-8-18 7-41 14zM300 154l19-12 15-4-16 10zM208 173l46-10-31 10zM281 159l15-10-5 7zM344 133l23 17-16-6zM367 158l28 2 11 8-16-5zM321 172l22-14 26 3-31 3zM397 170l29 3-21 1zM239 186l37-5 17 3zM55 187l42-2-9 3zM272 198l50-2-34 3z"/>
    <path d="M65 176l46-3-6 9H72z"/>
  </g>
  <g fill="#124697"><path d="M64 175h48l-8 7H73zM87 137v35H68c8-6 15-19 19-35zM91 146l15 26H91z"/></g>
  <path d="M133 83q10-3 16 5 4-10 16-11m11-10q6-2 12 3 2-7 10-7m-96 38q6-2 10 3 3-7 11-6" stroke="#124697" stroke-width="3.4" stroke-linecap="round"/>
</svg>`
