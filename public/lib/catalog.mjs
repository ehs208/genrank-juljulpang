// One public catalog for fetching, checking and illustrating each weekly question.
export const catalog=Object.freeze({
  movie:'entertainment-videostreaming-best-general-4',
  ramen:'food-instant-best-spicy-ramen',
  city:'cities-visit-travelers-ko',
  cafe:'cafes-transactional-general',
  pizza:'restaurant-brands-best-general-2',
  music:'entertainment-musicstreaming-best-general-2',
  island:'islands-visit-ko',
  novel:'online-best-general-2',
})
export const topics=Object.freeze(Object.keys(catalog))
export const SLUGS=Object.freeze(Object.values(catalog))
