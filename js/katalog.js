// Det som går att köpa: namn, pris och bilder. Används av kundvagnen (js/butik.js) och kassan (worker/index.js),
// så priset som tas betalt kommer alltid härifrån. Ändrar ni ett pris: ändra här, på produktsidan i butik/ och i butiken på startsidan.
// Namn, priser och mått är förslag från Elevora tills Artera bekräftat dem.
export const FRAKT = 39;

export const KATALOG = {
  sebra: {
    namn: 'Sebra', pris: 295, typ: 'Skål med vågig kant',
    sida: '/butik/sebra', bild: '/img/foto/sebra-1-480.webp', stripe: '/img/stripe-sebra.jpg',
  },
  klase: {
    namn: 'Klase', pris: 245, typ: 'Ljusstake av lerkulor',
    sida: '/butik/klase', bild: '/img/foto/klase-1-480.webp', stripe: '/img/stripe-klase.jpg',
  },
};
