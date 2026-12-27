// One public catalog for fetching, checking and illustrating each weekly question.
export const questionPages=Object.freeze({
  movie:'https://www.genrank.com/ko-kr/q/entertainment-videostreaming-best-general-4',
  ramen:'https://www.genrank.com/ko-kr/q/food-instant-best-spicy-ramen',
  city:'https://www.genrank.com/ko-kr/q/cities-visit-travelers-ko',
  cafe:'https://www.genrank.com/ko-kr/q/cafes-transactional-general',
  pizza:'https://www.genrank.com/ko-kr/q/restaurant-brands-best-general-2',
  music:'https://www.genrank.com/ko-kr/q/entertainment-musicstreaming-best-general-2',
  island:'https://www.genrank.com/ko-kr/q/islands-visit-ko',
  novel:'https://www.genrank.com/ko-kr/q/online-best-general-2',
})
export const catalog=Object.freeze(Object.fromEntries(
  Object.entries(questionPages).map(([topic,url])=>[topic,url.split('/').at(-1)])))
export const topics=Object.freeze(Object.keys(catalog))
export const SLUGS=Object.freeze(Object.values(catalog))

// The API supplies only an entity slug. The origin and path never come from a user.
export function entityPage(slug) {
  return typeof slug==='string' && /^[a-z0-9가-힣][a-z0-9가-힣-]{0,119}$/u.test(slug) &&
    !slug.includes('--') ? 'https://www.genrank.com/ko-kr/e/'+encodeURIComponent(slug) : null
}

// Link only the measured edition. The playable board can also come from
// an older invitation or an offline example without a matching directory.
export function withOrigins(board,edition) {
  if (!board?.reference || !edition?.origins || board.reference!==edition.issue) return board
  try {
    const origins=JSON.parse(edition.origins)
    if (!origins || typeof origins!=='object' || Array.isArray(origins)) return board
    return {...board,origins}
  } catch {
    return board
  }
}
