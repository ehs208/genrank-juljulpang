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
