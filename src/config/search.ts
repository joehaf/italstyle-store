/**
 * Search help: English and everyday words → the Spanish words used in product
 * names and categories. Lowercase, without accents. Add words freely.
 */
export const SEARCH_SYNONYMS: Record<string, string[]> = {
  // garments
  tuxedo: ['esmoquin'], tuxedos: ['esmoquin'], tux: ['esmoquin'], smoking: ['esmoquin'], esmoking: ['esmoquin'], frac: ['esmoquin'],
  suit: ['traje', 'esmoquin'], suits: ['traje', 'esmoquin'],
  jacket: ['saco', 'chaqueta', 'blazer'], blazer: ['saco', 'blazer'], americana: ['saco'], chaqueta: ['saco', 'chaqueta'],
  shirt: ['camisa'], shirts: ['camisa'], overshirt: ['sobrecamisa'],
  pants: ['pantalon'], trousers: ['pantalon'], pant: ['pantalon'], chinos: ['chino'], jeans: ['jean', 'denim'],
  shorts: ['bermuda', 'short'], bermudas: ['bermuda'],
  tie: ['corbata'], ties: ['corbata'],
  bowtie: ['corbatin'], 'bow-tie': ['corbatin'], pajarita: ['corbatin'], lacito: ['corbatin'], papillon: ['corbatin'], corbatin: ['corbatin'],
  braces: ['tirante'], suspenders: ['tirante'], tirantes: ['tirante'],
  belt: ['cinturon'], belts: ['cinturon'], correa: ['cinturon'],
  shoes: ['zapato', 'mocasin', 'sneaker'], shoe: ['zapato', 'mocasin', 'sneaker'], loafers: ['mocasin'], sneakers: ['sneaker', 'tenis'], tenis: ['sneaker', 'tenis'],
  sweater: ['sueter', 'jersey', 'punto'], jumper: ['sueter', 'punto'], knit: ['punto', 'sueter'], cardigan: ['cardigan', 'punto'],
  tshirt: ['camiseta'], 't-shirt': ['camiseta'], tee: ['camiseta'], franela: ['camiseta'],
  vest: ['chaleco', 'gilet'], waistcoat: ['chaleco'], gilet: ['chaleco', 'gilet'],
  coat: ['abrigo', 'chaqueta', 'trench'], overcoat: ['abrigo'], bomber: ['bomber'],
  socks: ['media'], underwear: ['ropa interior', 'boxer'], boxers: ['boxer'],
  swimwear: ['bano'], swimsuit: ['bano'], swim: ['bano'],
  sunglasses: ['gafas', 'lentes'], glasses: ['gafas', 'lentes'], lentes: ['gafas', 'lentes'],
  wallet: ['billetera', 'cartera'], bag: ['bolso'], scarf: ['bufanda'], cap: ['gorra'], hat: ['gorra', 'sombrero'],
  cufflinks: ['gemelo', 'mancuerna'], mancuernas: ['gemelo', 'mancuerna'], bracelet: ['pulsera'],
  'pocket-square': ['panuelo'], panuelo: ['panuelo'],
  // occasions
  boda: ['esmoquin', 'traje'], wedding: ['esmoquin', 'traje'], gala: ['esmoquin'],
  // colours
  black: ['negro'], blue: ['azul'], navy: ['azul marino'], white: ['blanco'], grey: ['gris'], gray: ['gris'],
  brown: ['marron'], green: ['verde'], red: ['rojo'], pink: ['rosa'], 'light-blue': ['celeste'], beige: ['beige'],
};
