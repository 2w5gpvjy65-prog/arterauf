// Det som går att köpa: namn, pris och bilder. Används av kundvagnen (js/butik.js) och kassan (worker/index.js),
// så priset som tas betalt kommer alltid härifrån. Ändrar ni ett pris: ändra här, på produktsidan i butik/ och på startsidan.
// Namn, priser och mått är förslag från Elevora tills Artera bekräftat dem.
// Namnen kommer från byar runt Mora: Selja och Noret.
export const FRAKT = 39;

export const KATALOG = {
  selja: {
    namn: 'Selja', pris: 295, typ: 'Skål med handmålade ränder',
    sida: '/butik/selja', bild: '/img/vara/selja-1-500.webp', stripe: '/img/stripe-selja.jpg',
  },
  noret: {
    namn: 'Noret', pris: 245, typ: 'Ljusstake av lerkulor',
    sida: '/butik/noret', bild: '/img/vara/noret-1-500.webp', stripe: '/img/stripe-noret.jpg',
  },
};
