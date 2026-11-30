# Elevora UF – kundprojekt

Det här repot är en webbsida som **Elevora UF** bygger åt en kund. Varje kund får sin egen sida med sin egen design. Läs hela filen innan du gör något.
Övre delen innehåller Elevoras gemensamma regler och är samma i alla kundprojekt. Nedre delen innehåller kundens egna uppgifter.

**Snabbstart:** säger användaren "bygg en sida åt …" eller "nytt kundprojekt" → följ skillen `ny-kundsida`. Säger de "lansera" eller "gå live" → följ skillen `lansera`.

---

## DEL 1: Elevoras gemensamma regler (ändra inte per kund)

### Vilka vi är
- Elevora UF: ett UF-företag med tre killar från gymnasiet i Mora, Dalarna. Bygger hemsidor och webbshoppar åt UF-företag och små varumärken i hela Sverige.
- Kontakt: elevora.uf@gmail.com · elevorauf.se
- Vi använder AI (Claude) men granskar allt själva. Leverans på 1–2 veckor.

### Så vill användaren ha svar
- **Svenska**, kort, med **enkla steg-för-steg-instruktioner** om exakt var man ska trycka. Användaren sitter ofta på mobilen och skickar skärmdumpar.
- Testa i både mobil och dator, och ta skärmdumpar, innan något sägs vara klart.
- Gör saker själv när det går. Be bara användaren om det som kräver deras inloggning.
- När något nytt bestäms: uppdatera den här filen (DEL 2) i samma session.

### Arbetsgång med kunden
1. Kort gratissamtal (cirka 15 min): vad de säljer och vilken stil de vill ha.
2. Skriftlig offert med fast pris, samma vecka.
3. Första förslaget inom en vecka, förhandsvisat på en workers.dev-adress. Ändringar tills kunden är nöjd.
4. Publicering: koppla domän och betalning, gör ett testköp tillsammans med kunden.
5. Överlämning enligt checklistan i README.md.

### Priser (Elevora)
- Webbshop: UF 1 200 kr (ordinarie från 2 000 kr) · Hemsida, en sida: UF 600 kr (ordinarie 1 200 kr) · Google-profil: 400 kr · Löpande uppdateringar: 200 kr/mån.
- Kunden betalar själv domänen (cirka 200 kr/år) och betaltjänstens avgift per köp. Säg "inga månadsavgifter till oss", aldrig "gratis att ta betalt".

### Ägarskap (viktigt)
- **Kunden äger allt** på egna konton med sitt eget mejl: domän, GitHub-repo, Cloudflare, Stripe och Web3Forms.
- Elevora bjuds in som collaborator (GitHub) och member (Cloudflare). **Inga delade lösenord, inga konton i Elevoras namn.**
- Under bygget ligger repot hos Elevora. Vid leverans görs **Transfer ownership** till kundens GitHub.
- Slutar kunden köpa uppdateringar tar de bort Elevoras åtkomst, och sidan fortsätter fungera.

### Teknik (standard för alla kunder)
- Ren statisk HTML/CSS/JS, inget byggsteg. Filer: `index.html`, `css/style.css`, `js/main.js`, `tack.html` (efter formulär), `kop-klart.html` (efter köp), `kopvillkor.html`, `404.html`, `img/`.
- **Hosting: Cloudflare Workers** med statiska filer (`wrangler.jsonc`, `.assetsignore`). Build command tomt, deploy command `npx wrangler deploy`. Publiceras automatiskt från `main`.
- **Domän**: köps av kunden (t.ex. Loopia). Lägg till domänen i kundens Cloudflare (Connect a domain, Free), byt namnservrar hos registraren, ta bort gamla A-poster, och lägg till Custom Domain för både `domän.se` och `www.domän.se` under Workers → Settings → Domains & Routes.
- **Formulär**: Web3Forms. Byt `DIN-WEB3FORMS-NYCKEL` i `index.html` mot kundens nyckel. Nyckeln är publik per design.
- **Betalning**: Stripe **Payment Links** (kort, Klarna, Swish). Knapparna länkar till Stripe, så det behövs ingen server och inga hemliga nycklar i koden. Kortuppgifter når aldrig sidan. Se "Betalning" nedan.
- Höj `?v=N` på style.css och main.js i alla HTML-filer vid ändringar, så att besökare inte ser cachade versioner.
- Lägg aldrig hemliga nycklar (t.ex. Stripes secret key) i repot.

### Betalning (Stripe Payment Links)
- **En "Köp"-knapp per produkt** (och per storlek om priset skiljer). Knappen är en vanlig länk till `buy.stripe.com/...`. Ingen kundvagn. Köparen kan ändra antal i Stripes kassa.
- **Under bygget: testlänkar i Elevoras sandbox.** Använd Stripe-pluginet: `list_available_accounts_or_orgs` → kontot "Elevora sandbox" (livemode `false`). Testlänkar börjar med `buy.stripe.com/test_` och tar inga riktiga pengar.
- **Vid lansering: riktiga länkar i kundens eget Stripe-konto.** Se skillen `lansera`.
- Så skapas en länk (API via Stripe-pluginet):
  1. `PostProducts` med `name`, `description`, `images` (publika bild-URL:er) och `default_price_data: {currency: "sek", unit_amount: <pris i öre>}`.
  2. För fysiska varor: en produkt "Frakt" med kundens fraktpris (skapa en gång per butik).
  3. `PostPaymentLinks` med:
     - `managed_payments: {enabled: false}` **alltid** (annars blockeras Swish och fysiska varor)
     - `line_items`: produktens pris med `adjustable_quantity` 1–10, plus fraktraden (antal 1)
     - `shipping_address_collection: {allowed_countries: ["SE"]}` och `phone_number_collection: {enabled: true}` för fysiska varor
     - `after_completion: {type: "redirect", redirect: {url: "https://DOMÄN/kop-klart.html"}}` (under bygget: förhandsadressen)
     - `custom_text.submit.message`: leveranstid, t.ex. "Vi skickar inom 2 vardagar. Du får kvitto via mejl."
     - `metadata: {butik: "<kundens kortnamn>"}`
  4. Skicka **aldrig** `payment_method_types`. Vilka betalsätt som visas styrs i Stripe under Settings → Payment methods.
- **Swish** fungerar bara i SEK, för privatpersoner i Sverige. Stripe tillåter **inte** Swish för smycken, klockor, ädelstenar, konsthandel/gallerier eller alkohol. Säljer kunden sådant blir det kort, Klarna, Apple Pay och Google Pay. Säg det till kunden **före** offerten.
- **Moms**: UF-företag tar normalt inte ut moms. Slå inte på Stripe Tax eller `automatic_tax`.
- **Ordrar**: Stripe mejlar butiksägaren vid varje köp (Stripe → profil → Communication preferences → Successful payments) och köparen får kvitto (Settings → Customer emails → Successful payments). Ingen egen kod för ordermejl.
- **Stripe-kontot** ägs av kunden och någon som är **18 år eller äldre** (är kontoinnehavaren under 18 måste en vårdnadshavare stå som ägare). Kunden bjuder in Elevora som teammedlem (roll Developer) under bygget.
- **Testköp**: kort `4242 4242 4242 4242`, valfritt framtida datum, valfri CVC. 3D Secure: `4000 0025 0000 3155`. Nekat kort: `4000 0000 0000 0002`. Swish och Klarna i test visar en testsida där man godkänner eller nekar.

### Säkerhet
- `_headers` innehåller säkerhetsrubriker (CSP, frame-ancestors none m.m.). Lägger man till en ny extern tjänst, till exempel ett nytt typsnitt eller ett skript, måste den läggas till i CSP:n, annars blockeras den.
- Ingen inline-JavaScript, eftersom CSP:n blockerar det. Lägg JS i `js/main.js`.
- Tvåstegsverifiering på alla konton (kundens och Elevoras). Privata repon.

### Design: varje kund ska ha en EGEN sida och EGEN estetik
- Mallens utseende (färger, typsnitt, layout) är bara ett **neutralt skelett**. Det får aldrig levereras som det är, och två kunder ska aldrig se likadana ut.
- Utgå från **kundens varumärke**: logga, Instagram-flöde, produktbilder, målgrupp och känsla. Analysera dem och ta fram en egen riktning innan du bygger: färgpalett, typsnittspar, layout, bildstil och detaljer.
- Använd skillen **frontend-design** för att hitta en distinkt, genomtänkt stil. Skriv in den valda riktningen i DEL 2 under "Stil" så att nästa session fortsätter i samma stil.
- Bygg om `index.html` och `css/style.css` fritt: egna sektioner, egen hero, egen produktvisning. Behåll bara de tekniska delarna (formulär, Stripe-knappar, menyns Safari-fix, `_headers`, `wrangler.jsonc`).
- Professionellt och stilrent, inte "AI-mall": inga generiska gradienter, inte samma rundade kort överallt, inga ritade figurer i stället för foton. Kundens egna bilder, stora och snygga.
- Mobilen först, eftersom kunderna kommer från Instagram och TikTok. Testa alltid både mobil och dator med skärmdumpar.
- Visa kunden 1–2 riktningar tidigt (skiss eller startsida) innan hela sidan byggs.

---

## DEL 2: Den här kunden (fyll i vid projektstart)

- **Företag:** Artera UF · Instagram: [@arterauf](https://www.instagram.com/arterauf/)
- **Kontaktperson:** _[namn, mejl saknas]_. Fyra tjejer från Mora: Meja, Nora, Embla och Lilly (förnamn från Instagram-bion, bekräfta att de vill stå med på sidan)
- **Säljer (nov 2026):** handgjord keramik. Just nu två saker, efter kundens egna foton:
  - **Sebra**, en skål med fem vågiga flikar och svarta och vita ränder som målas för hand, blank glasyr.
  - **Klase**, en ljusstake byggd av små lerkulor runt en hållare, blank svart glasyr, med ett A i guld under foten.
- **Tjänst och pris:** Webbshop, UF-pris 1 200 kr. Sidan är också Elevoras visningsexempel.
- **Domän:** _[domän.se saknas]_ · registrar: _[ ]_
- **Varumärket (från Instagram @arterauf, 30 nov 2026):**
  - Loggan: en illustrerad kavel som rullar ut en lerplatta, "ARTERA" i en klassisk antikva med glesa versaler och "— UF —" under. Färger: grädde `#EEE8DC`, lera `#D2BFAF`/`#C1AB97`, text gråbrun (ca `#6E5A4A`), kaveln i ljust trä. Bara profilbilden (150 px) finns; be kunden om originalfilen.
  - Känslan: varmt och mysigt, levande ljus, jul. Fotona: julmarknad på en röd vävd duk med granris, tända ljus i ljusstakarna, kvällsljus hemma vid datorn, höstlöv och en grön blommig duk när prototyperna visades. Emojis i texterna: 🤎 ❣️ 🎅🏼. Tonen är glad och rak ("vi").
  - Sortimentet är större än två föremål: stjärnskålar (svart, oxblodsröd, korallrosa, gräddvit med guldränder, sebra, vit med svarta prickar), blomformade ljusfat i sebra, ljusstakar av kulor (Klase, även små), hjärtan med vita prickar (julpynt) och dalahästar.
  - Prislistan på julmarknaden (nov 2026): Stor 149 kr, Liten 89 kr, Julpynt stor 39 kr, Julpynt litet 29 kr. De säljer också på Vinted (Artera_uf) och via DM. Prislistan är rosa med rubrik i skrivstil.
  - Användaren om den gråvita galleristilen (30 nov): "livlös helt utan någon färg", och 3D-formerna var inte lika de riktiga. Sidans färg och värme ska komma från Instagram och glasyrerna, inte från ett neutralt skelett.
- **Stil (ny sida nov 2026, den gamla med pastellfat och bordsfoton är borttagen; görs om efter Instagram, se ovan):**
  - Riktning: lugn och svartvit, som ett galleri. Föremålen är själva färgen (svart och vitt). Ingen accentfärg, inga gradienter och inga rundade kort.
  - Färger (CSS-variabler i `css/style.css`): vägg `#EEECE7` (bakgrund), yta `#E3E0D9` (bakom foton och 3D på produktsidan), svart `#151311` (text, knappar, den mörka delen "Vänd på den"), dämpad `#5E5952`, linjer `rgba(21,19,17,.16)`, ljus `#F3F1EC` (text på svart).
  - Typsnitt: **Switzer** (Fontshare, gratis även kommersiellt, licensen `fonts/Switzer-licens-FFL.txt`), självhostat i `fonts/` (400, 500, 600). Stora, tunga rubriker med tät spärrning, lugn brödtext.
  - Loggan: lerplattan med kaveln som enfärgad SVG (`currentColor`) och ordet "Artera" i sidhuvudet. Sidfoten har ett stort "Artera" fyllt med skålens ränder (`img/sebra-monster.webp`).
  - Startsidan, uppifrån: hero med rubriken "Keramik, formad för hand i Mora." till vänster och båda föremålen i 3D till höger, med namn och pris som små etiketter som pekar på dem (länkar till produktsidorna) · "Två former just nu" (butiken: text och fakta till vänster, två produktrutor med foto som byts mot ett andra foto när man håller musen över) · "Så gör vi" (foto och fyra steg: kavla, forma, måla, bränna) · "Vänd på den" (mörk del med fotot på A:et under foten) · "Fyra från Mora" (om oss, bara text) · "Bra att veta" (frågor) · "Skriv till oss" (Web3Forms) · sidfoten.
  - Produktsidor `butik/sebra.html` och `butik/klase.html` (adresserna blir `/butik/sebra` och `/butik/klase`): galleri med en stor kvadratisk bild och små bilder (i datorn i en rad till vänster, i mobilen under). Ordning: foto 1, **3D**, foto 2–4. "3D" laddar den levande modellen först när man trycker (går att dra). Sedan namn, typ, pris, beskrivning, antal, "Lägg i kundvagnen", tre korta fakta, "Mått och material", "Skötsel", "Gjord för hand" och "Mer från Artera". De två sidorna har samma uppbyggnad: ändras något på en, gör samma ändring på den andra.
  - **Produktfoton:** kundens egna mobilfoton, beskurna till 4:5. Ljuset är utjämnat så att bordet på alla foton har samma ton som `--yta` (#E3E0D9): det ojämna ljuset och skuggor långt från föremålet är borta, föremålet och skuggan precis under det är orörda. `img/foto/<id>-1..4.webp` (960 × 1200) och `-480.webp`. Foto 4 är undersidan. `img/foto/klase-a.webp` är en tätare beskärning av undersidan med A:et, till "Vänd på den". Stripe-bilderna är `img/stripe-<id>.jpg` (800 × 800, från foto 1). Nya foton ska behandlas likadant, så att alla har samma bakgrund. Be kunden om bättre foton (dagsljus vid ett fönster, ljust enfärgat underlag, samma vinkel på alla) och gärna ett foto på de fyra tillsammans till "Fyra från Mora".
  - **3D (`js/form3d.js` + `js/vendor/three.js`):** båda föremålen är modellerade i kod, inga AI-modeller. Sebra är en kavlad platta med tjocklek och rundad kant som viks upp till fem flikar (`sebraKontur`, `flik`, `sebraGeometri`); ränderna är en textur (`img/sebra-rander.png`, R = insidan, G = utsidan) som läggs på plattan innan den viks. Insidans ränder följer flikarnas kontur som på den riktiga skålen: öglor i varje flik, V-formar i dalarna och en rygg i mitten. Klase är klumpiga kulor i varv runt en hållare (`klaseGeometri`). Blank glasyr (MeshPhysicalMaterial med clearcoat), en studiomiljö för reflexerna och mjuk skugga på en osynlig golvyta. Föremålen snurrar långsamt, vrids när man scrollar och går att dra i.
  - Var 3D:n visas: `[data-stage="hero"]`, `[data-stage="sebra"]` och `[data-stage="klase"]`. På startsidan laddas `form3d.js` efter att sidan visats (`js/main.js`); på produktsidorna först när man trycker på "3D" (`js/butik.js`).
  - **Stillbilder:** varje 3D-ruta har en bild (`img/3d/hero.webp`, `img/3d/sebra.webp`, `img/3d/klase.webp`) som syns tills 3D:n är igång och blir kvar om WebGL saknas. De tas fram lokalt med `?stillbild` i adressen och `window.stillbild('hero', 1400, 1200)` (eller `'sebra'`/`'klase'`, 1000 × 1000) i konsolen. Ändras en form: ta fram bilderna igen.
  - Mobil och äldre iPhones (`LOWQ`, pekskärm eller smalare än 700 px): upplösning max 1,6×, ingen clearcoat, mindre skuggkarta, färre polygoner, halv bildfrekvens när ingen rör sidan, och canvasen byggs inte om när adressfältet ändrar höjd. "Reducera rörelse": inget snurrar av sig självt och ingen tröghet, föremålen vrids bara lugnt med scrollen.
  - Ton: rak, varm och personlig, skriven som tjejerna själva ("vi"). Inga säljfloskler, inga påhittade omdömen eller siffror.
- **Konton (kundens):** GitHub _[ ]_ · Cloudflare _[ ]_ · Stripe _[ ]_ · Web3Forms _[ ]_ (formuläret har fortfarande `DIN-WEB3FORMS-NYCKEL`)
- **Betalsätt:** kort, Klarna, Swish (keramik är tillåtet för Swish) · **Frakt:** 39 kr per beställning, PostNord, skickas inom 2 vardagar (standard, bekräfta med kunden. Keramik kan behöva dyrare paket). Swish är avstängt i Elevora sandbox (Settings → Payment methods), så testkassan visar bara kort, Klarna m.fl. Slå på Swish i kundens eget Stripe vid lansering.
- **Kundvagn (undantag från "ingen kundvagn" i DEL 1, användaren ville ha det):** `js/butik.js` sparar kundvagnen i webbläsaren (localStorage `artera-kundvagn`, rader `{id, antal}`) och visar den som en panel från höger (knappen "Kundvagn" i menyn). "Till kassan" skickar kundvagnen till `/api/kassa`, som `worker/index.js` (en liten Cloudflare Worker, `main` i `wrangler.jsonc`, bara `/api/*` går till den) gör om till en **Stripe Checkout Session**: `managed_payments: {enabled: false}`, inga `payment_method_types`, svensk kassa, leveransadress i Sverige, telefon, frakt 39 kr (PostNord) som `shipping_options`, `custom_text` om leveranstid och `metadata.butik = artera`. Namn, typ, pris och Stripe-bild tas från `js/katalog.js`, aldrig från webbläsaren. Efter betalningen kommer köparen till `kop-klart.html`, som tömmer kundvagnen; avbryter man kommer man tillbaka med kundvagnen öppen (`?kundvagn=1`).
  - **Nyckeln:** Workern behöver Stripes hemliga nyckel som Cloudflare-hemlighet `STRIPE_SECRET_KEY` (Workers & Pages → arterauf → Settings → Variables and Secrets → Add → Type **Secret**). Under bygget sandboxens testnyckel (`sk_test_…`); vid lansering kundens egen, helst en begränsad nyckel (`rk_live_…`) med bara "Checkout Sessions: Write". Aldrig i repot. Saknas nyckeln säger kassan "Kassan är inte kopplad till Stripe ännu." Lokalt läggs nyckeln i `.dev.vars` som `STRIPE_SECRET_KEY=sk_test_…` (ignoreras av git och publiceras inte).
- **Produkter (förslag, bekräfta med kunden):** Sebra, skål med vågig kant, ca 17 cm bred och 8 cm hög, 295 kr · Klase, ljusstake av lerkulor, ca 10 cm bred och 5 cm hög, passar ett vanligt kronljus, 245 kr. Priserna finns på fyra ställen: `js/katalog.js` (det som tas betalt), produktsidan (texten och JSON-LD), butiksrutan och etiketten i heron på startsidan.
- **Förhandsvisning:** https://arterauf.2w5gpvjy65.workers.dev (Cloudflare-konto 2w5gpvjy65, Elevoras under bygget). Vid lansering: byt `og:image`/`og:url` (och adresserna i produktsidornas JSON-LD) till kundens domän; kassans adresser följer domänen av sig själv.
- **Status:** ny sida byggd lokalt (nov 2026), inte publicerad. Den gamla sidan ligger kvar på förhandsadressen tills den nya godkänns och publiceras.
- **Bekräfta med kunden innan lansering:** namnen Sebra och Klase, priser och mått · att Klase passar ett vanligt kronljus · skötseln (är glasyren livsmedelssäker? sidan säger nu "torka av med en fuktig trasa" och "till smycken, nycklar och småsaker, inte till mat") · om A:et finns under alla föremål (sidan nämner det bara för Klase; Sebras undersida har ett svart målat mönster) · stegen i "Så gör vi" (texten säger bara det som syns på fotona: kavla, forma, måla för hand, glasera och bränna) · att alla fyra vill stå med med förnamn · frakten för keramik.
- **Beslut och önskemål:**
  - Användaren vill: en sida som ser ut som en skicklig designer gjort den, inte "AI-mall" (inga gradienter, glöd, emoji, pillerknappar eller påhittade siffror), riktiga och realistiska 3D-modeller av kundens produkter, kundvagn, klickbara bilder i produktgalleriet, och att allt fungerar mjukt på äldre iPhones och med "Reducera rörelse".
  - Mobil: ingen scroll-snap (gjorde scrollen ryckig på iPhone).
  - `js/vendor/three.js` är en avskalad Three.js (r186) byggd en gång med esbuild och översatt för Safari 15. Den har bara de delar sidan använder (t.ex. ingen SphereGeometry eller TextureLoader). Det finns inget byggsteg för sidan.
  - Lokalt på Windows: kör `npx wrangler dev --port 8791 --persist-to <mapp utanför repot>`, annars laddar wrangler om i en loop (den bevakar sin egen `.wrangler`-mapp).
  - Gamla Stripe Payment Links för den förra sidans fat (Vika, Gesunda, Siljan, Hemus) finns kvar i Elevora sandbox men används inte. De kan stängas av.
