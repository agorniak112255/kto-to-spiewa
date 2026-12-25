'use strict';
const GATUNKI = {rock:'Rock', pop:'Pop', metal:'Metal', dance:'Disco i dance', retro:'Rock’n’roll i lata 50.–60.', film:'Filmy i seriale', swieta:'Świąteczne'};
const MIESZANKI = [100, 80, 60, 50, 40, 20, 0];   // procent polskich utworów
const DEKADY = [[0,'do 1979'],[1980,'lata 80.'],[1990,'lata 90.'],[2000,'2000–2009'],[2010,'2010–2019'],[2020,'od 2020']];
const TRUD = {
  latwy:  {n:'Łatwy',  s:20, poz:[1],   opis:'20 sekund, największe hity'},
  sredni: {n:'Średni', s:12, poz:[1,2], opis:'12 sekund, znane utwory'},
  trudny: {n:'Trudny', s:7,  poz:[2,3], opis:'7 sekund, mniej oczywiste'},
};
const ODLICZANIE = 5;
const WEB = !!window.PRZEGLADARKA;   // wersja na stronie: bez telefonów-przycisków, z dodatkiem przegladarka.js
let przedGra = dalej => dalej();   // strona pokazuje tu najpierw przygotowanie telefonu
let przygotujUtwor = () => false;   // strona wczytuje tu utwór (i reklamę), zanim telefon zostanie odłożony; true = wróci do gry sama
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** Punkty do pokazania: 1,5 i −0,5. */
const lp = x => String(x).replace('.', ',').replace('-', '−');
const dekada = r => r < 1980 ? 0 : Math.floor(r / 10) * 10;
const tasuj = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pamiec = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

let ust = Object.assign({gatunki:['rock','pop','metal'], pl:50, ukryj:true, dekady:DEKADY.map(d => d[0]), trud:'latwy', rundy:10, tryb:'kolej', naOs:null, gracze:['',''], obs:0, przejecie:false, minS:0, karaOd:2, kara:.5}, pamiec.get('ust2', {}));
/** Po ilu sekundach muzyki można się zgłosić; na zgłoszenie zawsze zostają co najmniej 2 s fragmentu. */
const minSlu = (z, t = TRUD[ust.trud]) => Math.min(z.minS, t.s - 2);
let gra = null, krok = 0, odtw = null;   // krok rośnie przy każdej zmianie ekranu i unieważnia stare zegary

// ---------- wybór utworów ----------
// Dwa gatunki biorą też utwory z pozostałych: stare przeboje poznajemy po roku (niezależnie od wybranych lat), filmowe po polu „film”.
const jestRetro = u => ust.gatunki.includes('retro') && u.rok >= 1950 && u.rok < 1970 && u.gatunek !== 'swieta', jestFilm = u => ust.gatunki.includes('film') && !!u.film;
const opisUtworu = u => `„${u.tytul}”, ${u.rok}${u.film ? `. Znane z: ${u.film}` : ''}`;
function pasujace() {
  const zle = pamiec.get('zepsute', []);
  const baza = UTWORY.filter(u => (jestRetro(u) || ust.dekady.includes(dekada(u.rok)) && (ust.gatunki.includes(u.gatunek) || jestFilm(u))) && !zle.includes(u.id));
  const wpoz = baza.filter(u => TRUD[ust.trud].poz.includes(u.poziom));
  return {baza, wpoz};
}
// Zapisana gra trzyma tylko początek zapasu, więc muszą w nim być utwory z obu pul.
const naPrzemian = (a, b) => Array.from({length:Math.max(a.length, b.length)}, (_, i) => [a[i], b[i]]).flat().filter(Boolean);
function ulozKolejke() {
  const {baza, wpoz} = pasujace(), grane = pamiec.get('grane', []);
  // najpierw niegrane z właściwego poziomu, potem niegrane z innych, na końcu najdawniej grane
  const kiedy = new Map(grane.map((id, i) => [id, i])), pasuje = new Set(wpoz);
  const waga = u => (kiedy.has(u.id) ? 10 + kiedy.get(u.id) : 0) + (pasuje.has(u) ? 0 : 1);
  // Równe szanse: wśród niegranych utworów na przemian po jednym z każdej zaznaczonej dekady, a także ze starych przebojów i z filmowych.
  const ktory = new Map(), licz = {};
  for (const u of tasuj(baza)) { const k = `${!!u.pl} ${waga(u)} ${jestRetro(u) ? 'retro' : jestFilm(u) ? 'film' : dekada(u.rok)}`; ktory.set(u, kiedy.has(u.id) ? 0 : licz[k] = (licz[k] || 0) + 1); }
  const lista = tasuj(baza).sort((a, b) => waga(a) - waga(b) || ktory.get(a) - ktory.get(b));
  const wynik = [], powtorki = [], wyk = new Set();
  for (const u of lista) (wyk.has(u.wykonawca) ? powtorki : (wyk.add(u.wykonawca), wynik)).push(u);
  const wszystkie = [...wynik, ...powtorki], {pl, zagr} = podzial(baza);
  const polskie = wszystkie.filter(u => u.pl), obce = wszystkie.filter(u => !u.pl);
  const gra = tasuj([...polskie.splice(0, pl), ...obce.splice(0, zagr)]);
  // reszta to zapas na wypadek, gdyby YouTube zablokował któryś teledysk
  return [...gra, ...(ust.pl === 100 ? polskie : ust.pl === 0 ? obce : naPrzemian(polskie, obce))];
}
const naOsobe = () => ust.naOs ?? (ust.gracze.length > 4 ? 2 : 3);
const ileRund = () => ust.tryb === 'kolej' ? naOsobe() * ust.gracze.length : ust.rundy;
/** Ile polskich i zagranicznych rund zagramy; brak jednych uzupełniają drugie (poza „tylko"). */
function podzial(baza) {
  const maPl = baza.filter(u => u.pl).length, maZ = baza.length - maPl, n = ileRund();
  let pl = Math.min(maPl, Math.round(n * ust.pl / 100)), zagr = Math.min(maZ, n - Math.round(n * ust.pl / 100));
  if (ust.pl > 0 && ust.pl < 100) { pl = Math.min(maPl, n - zagr); zagr = Math.min(maZ, n - pl); }
  return {pl, zagr, razem:pl + zagr};
}
// Te same osoby pod różnymi nazwami – jedna nie może być „złą" podpowiedzią dla drugiej.
const TE_SAME = [['Kult', 'Kazik', 'Kazik na Żywo', 'KNŻ', 'Yugoton', 'Yugopolis'], ['Doda', 'Virgin'], ['Kombi', 'Kombii', 'Łosowski'], ['Bajm', 'Beata Kozidrak'],
  ['Maanam', 'Kora', 'Püdelsi'], ['Hey', 'Nosowska', 'Katarzyna Nosowska'], ['Wilki', 'Robert Gawliński'], ['Varius Manx', 'Anita Lipnicka', 'Kasia Stankiewicz'], ['Łzy', 'Ania Wyszkoni'],
  ['Chylińska', 'Agnieszka Chylińska', 'O.N.A.', 'ONA'], ['Republika', 'Obywatel G.C.', 'Grzegorz Ciechowski'], ['Myslovitz', 'Artur Rojek', 'Lenny Valentino'], ['Piersi', 'Paweł Kukiz'],
  ['De Mono', 'Andrzej Krzywy'], ['Brathanki', 'Halina Mlynkova'], ['Ich Troje', 'Michał Wiśniewski'], ['Blue Café', 'Tatiana Okupnik'], ['Feel', 'Piotr Kupicha'], ['Goya', 'Magda Wójcik'],
  ['Queen', 'Freddie Mercury'], ['The Beatles', 'John Lennon', 'Paul McCartney', 'George Harrison', 'Ringo Starr', 'Wings'], ['The Police', 'Sting'], ['Genesis', 'Phil Collins', 'Peter Gabriel'], ['Wham!', 'George Michael'],
  ['Eurythmics', 'Annie Lennox'], ['Black Sabbath', 'Ozzy Osbourne', 'Dio'], ['Rainbow', 'Dio', 'Deep Purple'], ['Soundgarden', 'Audioslave', 'Chris Cornell', 'Temple of the Dog'], ['No Doubt', 'Gwen Stefani'],
  ['Black Eyed Peas', 'Fergie', 'will.i.am'], ['Take That', 'Robbie Williams'], ['NSYNC', 'Justin Timberlake'], ["Destiny's Child", 'Beyoncé'], ['Fugees', 'Lauryn Hill'], ['Slipknot', 'Stone Sour'],
  ['One Direction', 'Harry Styles', 'Zayn'], ['Boyzone', 'Ronan Keating'], ['Velvet Underground', 'Lou Reed'], ['Guns N\' Roses', 'Velvet Revolver'], ['Nirvana', 'Foo Fighters'], ['Joy Division', 'New Order'],
  ['Smokie', 'Chris Norman'], ['White Zombie', 'Rob Zombie'], ['Yazoo', 'Erasure'], ['The Jackson 5', 'Michael Jackson'], ['Culture Club', 'Boy George'], ['O-Zone', 'Haiducii'],
  ['Nickelback', 'Chad Kroeger'], ['Eagles', 'Glenn Frey', 'Don Henley'], ['Chicago', 'Peter Cetera'], ['The Four Seasons', 'Frankie Valli'], ['Survivor', 'Jimi Jamison'], ['Spice Girls', 'Geri Halliwell'], ['LemON', 'Igor Herbut'],
  ['Lombard', 'Małgorzata Ostrowska'], ['Bracia', 'Piotr Cugowski'], ['Mafia', 'Andrzej Piaseczny'], ['Jonas Brothers', 'Joe Jonas'], ['The Supremes', 'Diana Ross'], ['Czerwone Gitary', 'Seweryn Krajewski', 'Krzysztof Klenczon'],
  ['Czerwono-Czarni', 'Karin Stanek', 'Kasia Sobczyk', 'Helena Majdaniec', 'Toni Keczer'], ['Niebiesko-Czarni', 'Czesław Niemen', 'Ada Rusowicz', 'Wojciech Korda'], ['Kabaret Starszych Panów', 'Wiesław Michnikowski', 'Kalina Jędrusik', 'Bohdan Łazuka', 'Edmund Fetting']];
const osoby = w => { const c = w.split(/ (?:&|i|feat\.|ft\.|x|\+) |, /); return new Set([...c, ...TE_SAME.filter(g => g.some(x => c.includes(x))).flat()]); };
function opcje(u) {
  const ocena = x => (!x.pl === !u.pl ? 8 : 0) + (x.gatunek === u.gatunek ? 6 : 0) + (x.glos === u.glos ? 3 : 0) - Math.abs(x.rok - u.rok) / 5;
  const swoi = osoby(u.wykonawca), wyk = new Map();
  for (const x of UTWORY) { const o = ocena(x); if (!(wyk.get(x.wykonawca) >= o)) wyk.set(x.wykonawca, o); }
  const ten = uprosc(u.wykonawca);   // „happysad” i „Happysad” to jeden zespół
  const taSama = new Set(UTWORY.filter(x => x.tytul[0] === u.tytul[0] && uprosc(x.tytul) === uprosc(u.tytul)).map(x => x.wykonawca));   // tę samą piosenkę nagrał też ktoś inny: nie może być „złą” odpowiedzią
  const kand = [...wyk].filter(([w]) => uprosc(w) !== ten && !taSama.has(w) && ![...osoby(w)].some(o => swoi.has(o))).map(([w, o]) => [w, o + Math.random() * 4]).sort((a, b) => b[1] - a[1]);
  return tasuj([u.wykonawca, ...kand.slice(0, 3).map(x => x[0])]);
}

// ---------- położenie telefonu ----------
// Aplikacja na Androida woła polozenie(true), gdy telefon leży ekranem do dołu. null = brak czujnika (np. przeglądarka).
let lezy = null, naZmiane = null;
function polozenie(v) { lezy = v; if (naZmiane) naZmiane(v); }
const ukrywamy = () => ust.ukryj && lezy !== null;
// Prowadzący nie może mieć przycisku na ekranie obok teledysku, bo zobaczyłby wykonawcę. Jego „WIEM!” to obrócenie telefonu ekranem do góry.
// Gdy ktoś inny zawołał na głos, prowadzący wycofuje się przyciskiem „To nie ja”.
const prowadzacy = () => gra.gracze.findIndex(g => g.obs);
const obrotToWiem = () => gra.tryb === 'kto' && !gra.hint && prowadzacy() >= 0 && !gra.kol.includes(prowadzacy()) && !maTelefon(gra.gracze[prowadzacy()].n);

// ---------- dźwięki i YouTube ----------
let ac;
function pip(f = 660, t = .12) {
  try {
    ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = f; g.gain.setValueAtTime(.25, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + t);
    o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + t);
  } catch {}
}
/** Aplikacja wibruje sama, bo przeglądarka milczy przy wyciszonym telefonie. iPhone nie pozwala stronom wibrować, tam zostaje dłuższy dźwięk. */
function wibruj(ms) { if (port) polec({co:'wibruj', ms}); else try { navigator.vibrate?.(ms); } catch {} }
const poSygnale = () => WEB ? 'po sygnale' : 'gdy telefon zawibruje';
let ytApi;
function ladujYT() {
  return ytApi ??= new Promise((ok, zle) => {
    const s = document.createElement('script'), limit = setTimeout(() => zle('siec'), 15000);
    window.onYouTubeIframeAPIReady = () => { clearTimeout(limit); ok(); };
    s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { clearTimeout(limit); zle('siec'); };
    document.head.append(s);
  }).catch(e => { ytApi = null; throw e; });
}
function zamknijOdtw() { if (odtw) { try { odtw.destroy(); } catch {} odtw = null; } }

function zrobOdtw(id, start, blad) {
  const div = document.createElement('div'); $('#ekran').replaceChildren(div);
  return new YT.Player(div, {videoId:id, playerVars:{autoplay:1, start, playsinline:1, rel:0, hl:'pl'}, events:{onReady: e => e.target.playVideo(), onError: blad}});
}

/** Gra fragment w widocznym odtwarzaczu; sek = null oznacza „do końca". */
async function graj(u, start, sek) {
  const moj = krok;
  await ladujYT();
  if (moj !== krok) return 'anulowane';
  return new Promise((ok, zle) => {
    let t0 = Date.now(), od = null, zegar, pikniecia = 1;
    const koniec = (f, x) => { clearInterval(zegar); f(x); };
    odtw = zrobOdtw(u.id, start, e => koniec(zle, [100, 101, 150].includes(e.data) ? 'film' : `kod ${e.data}`));
    zegar = setInterval(() => {
      if (moj !== krok) return koniec(ok, 'anulowane');
      // Reklama to nie awaria: czekamy na utwór, bo ponowienie włączyłoby następną reklamę. (reklama() zna tylko odtwarzacz ze strony)
      const reklama = odtw?.reklama?.();
      if (reklama && od === null) { t0 = Date.now(); pikniecia = 1; const s = $('#stan'); if (s) s.textContent = 'Leci reklama YouTube. Muzyka ruszy zaraz po niej.'; }
      // przy telefonie ekranem do dołu słychać, że gra nadal czeka na YouTube
      if (od === null && sek !== null && Date.now() - t0 > pikniecia * 5000) { pikniecia++; pip(440, .08); }
      let t = 0, stan = -1; try { t = odtw.getCurrentTime() || 0; stan = odtw.getPlayerState(); } catch {}
      if (od !== null && sek !== null && t > od) { gra.poz = t; gra.zagrano = (t - od) * 1000; }   // dogrywka gra dalej od tego miejsca
      if (od === null) {
        if (stan === 1 && t >= start) { od = t; gra.zagrano = 0; const s = $('#stan'); if (s) s.textContent = 'Gra! Słuchajcie.'; if (sek === null) koniec(ok, 'gra'); else ruszylo(); }
        else if (Date.now() - t0 > 45000) koniec(zle, 'brak odpowiedzi');
        else if (Date.now() - t0 > 6000) { const s = $('#stan'); if (s) s.textContent = WEB ? 'Czekam na YouTube. Jeśli nic nie gra, dotknij odtwarzacza.' : 'Czekam na YouTube. Może lecieć reklama.'; }
      } else if (!reklama && (t >= od + sek || stan === 0)) koniec(ok, 'koniec');
    }, 80);
  });
}

// ---------- ekrany ----------
/** Kolor całego ekranu: tusz = blokada, czer = źle, miod = dogrywka, mor = dobrze, pusty = zwykły papier. */
function barwa(k = '') { document.documentElement.className = k; const t = $('meta[name=theme-color]'); if (t) t.content = {tusz:'#1e1a17', czer:'#c93224', miod:'#f0b429', mor:'#1b6a66'}[k] || '#f7ecd8'; }
function pokaz(html, kolor = '') { krok++; naZmiane = null; zamknijOdtw(); barwa(kolor); document.querySelector('dialog')?.close(); document.querySelectorAll('.zeton').forEach(z => z.remove()); $('#m').className = ''; $('#m').innerHTML = html; scrollTo(0, 0); }
const klik = (s, f) => document.querySelectorAll(s).forEach(b => b.onclick = () => f(b));
const wyb = (grupa, wart, napis, on = false, kl = '') => `<button class="wyb ${kl}" data-${grupa}="${wart}" aria-pressed="${on}">${napis}</button>`;

// ---------- ekran startowy ----------
/** Wiersze ekranu startowego: co → [nazwa, co jest wybrane, dopisek]. */
function wiersze() {
  const g = ust.gatunki.map(k => GATUNKI[k]), imiona = ust.gracze.map((x, i) => x.trim() || `Gracz ${i + 1}`);
  const lata = DEKADY.filter(d => ust.dekady.includes(d[0])).map(d => d[1]), mieszanka = ust.pl === 100 ? 'tylko polskie' : ust.pl === 0 ? 'tylko zagraniczne' : `${ust.pl}/${100 - ust.pl}`;
  const w = {
    muzyka: ['Muzyka', g.join(', ') || 'Nie wybrano gatunku', `${mieszanka}, ${ust.gatunki.join() === 'retro' ? 'lata 50.–60.' : lata.length === DEKADY.length ? 'wszystkie lata' : lata.join(', ') || 'nie wybrano lat'}`],
    trudnosc: ['Trudność', TRUD[ust.trud].n, TRUD[ust.trud].opis],
    zasady: ['Zasady', ust.tryb === 'kto' ? `Kto pierwszy, ${ust.rundy} rund` : `Po kolei, ${naOsobe()} rundy na osobę`, ust.tryb === 'kto' ? [ust.minS && `„WIEM!” po ${minSlu(ust)} s`, ust.karaOd && `od ${ust.karaOd}. pudła −${lp(ust.kara)} pkt`].filter(Boolean).join(', ') || 'Po złej odpowiedzi 5 sekund dogrywki' : ust.przejecie ? 'Pytanie można przejąć w 5 sekund' : ''],
    gracze: ['Gracze', imiona.join(', '), ust.obs === null || !imiona[ust.obs] ? '' : `Obsługuje ${imiona[ust.obs]}, ${ust.ukryj ? 'nie widzi utworu' : 'widzi utwór'}`],
  };
  if (port) w.telefony = ust.tryb !== 'kto' ? ['Telefony graczy', 'Wyłączone', 'Dotknij, żeby zrobić z nich przyciski']
    : bladSieci ? ['Telefony graczy', 'Nie działa', 'Dotknij, żeby zobaczyć, co zrobić'] : adresGry === '' ? ['Telefony graczy', 'Brak Wi-Fi', 'Potrzebna wspólna sieć albo hotspot']
    : ['Telefony graczy', piloty.size ? `Połączone: ${piloty.size}` : 'Nikt się nie połączył', 'Dotknij, żeby pokazać kod QR'];
  return port && ust.tryb === 'kto' ? {telefony:w.telefony, ...w} : w;   // przy „Kto pierwszy” kod QR jest potrzebny od razu, więc ten wiersz idzie na górę
}
function rysujListe() {
  const e = $('#lista'); if (!e) return;
  const html = Object.entries(wiersze()).map(([k, [n, v, d]]) => `<button class="wiersz" data-ek="${k}"><span><small>${n}</small><b>${esc(v)}</b>${d ? `<em>${esc(d)}</em>` : ''}</span><i aria-hidden="true">›</i></button>`).join('');
  if (e.dataset.html !== html) { e.dataset.html = html; e.innerHTML = html; klik('[data-ek]', b => ekranUst(b.dataset.ek)); }   // bez zmian nie ruszamy, żeby nie zgubić dotknięcia
  $('#start').disabled = !rysujIle();
}
/** Podsumowanie rund i utworów; zwraca, ile rund da się zagrać. */
function rysujIle() {
  const {baza, wpoz} = pasujace(), p = podzial(baza), n = ileRund(), chce = Math.round(n * ust.pl / 100);
  const slowo = (n, a, b, c) => `${n} ${n === 1 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c}`;
  if ($('#ile')) $('#ile').textContent = !p.razem ? 'Żaden utwór nie pasuje. Zaznacz więcej gatunków lub lat.'
    : `${slowo(p.razem, 'runda', 'rundy', 'rund')}, około ${Math.max(5, Math.round(p.razem * 1.75 / 5) * 5)} min. Utwory: ${slowo(p.pl, 'polski', 'polskie', 'polskich')} i ${slowo(p.zagr, 'zagraniczny', 'zagraniczne', 'zagranicznych')}.`
      + (p.razem < n ? ' Na więcej rund brakuje pasujących utworów.' : p.pl !== chce ? ' Na wybraną mieszankę brakuje utworów, więc proporcje są inne.' : '')
      + (wpoz.filter(u => u.pl).length < p.pl || wpoz.filter(u => !u.pl).length < p.zagr ? ' Trafią się też utwory z innych poziomów trudności.' : '');
  return p.razem;
}
function ekranStart(info = '') {
  gra = null;
  const zapis = wczytajZapis();
  pokaz(`
  <header><h1>Kto to śpiewa?</h1></header>
  ${zapis ? `<div class="info"><p style="margin-bottom:10px">Ostatnia gra nie została skończona: runda ${zapis.nr} z ${zapis.rundy}.</p><button class="glowny" id="wroc">Wróć do gry</button></div>` : ''}
  ${port ? '<button id="pilot">Dołącz do serwera gry</button>' : ''}
  <div id="lista"></div>
  <div class="linki"><button class="link" id="pomoc">Jak grać wspólnie?</button><div id="wersja" hidden></div></div>
  <div class="dol"><p id="ile" class="cichy" aria-live="polite"></p><button class="glowny" id="start">Zaczynamy</button></div>`);
  $('#m').classList.add('startowy');
  $('header').insertAdjacentHTML('afterend', '<div id="aktual" class="info" hidden></div>'); rysujAktual();
  if (info) $('header').insertAdjacentHTML('afterend', `<p class="info">${esc(info)}</p>`);
  serwer(ust.tryb === 'kto');
  klik('#pomoc', () => ekranPomoc()); klik('#wroc', () => wznow(zapis)); klik('#start', nowaGra);
  klik('#pilot', () => { serwer(false); ekranDolacz(); });
  pamiec.set('ust2', ust); rysujListe();
}

/** Osobny ekran jednego ustawienia, otwierany z wiersza na ekranie startowym. */
function ekranUst(co) {
  const tresc = {
    muzyka: () => `
      <section><h3>Gatunki</h3><div class="rzad">${Object.entries(GATUNKI).map(([k, n]) => wyb('g', k, n)).join('')}</div></section>
      <section><h3>Polskie / zagraniczne</h3><div class="rzad rowno">${wyb('p', 100, 'Tylko polskie')}${wyb('p', 0, 'Tylko zagraniczne')}</div>
        <div class="rzad rowno ciasno">${MIESZANKI.filter(p => p % 100).map(p => wyb('p', p, `${p}/${100 - p}`)).join('')}</div></section>
      <section><h3>Lata</h3><div class="trzy">${DEKADY.map(([k, n]) => wyb('d', k, n)).join('')}</div></section>`,
    trudnosc: () => `<div class="opcje">${Object.entries(TRUD).map(([k, t]) => wyb('t', k, `${t.n}<small>${t.opis}</small>`, false, 'trud')).join('')}</div>`,
    zasady: () => `<div class="opcje">
        <button class="wyb trud" data-z="kolej">Po kolei<small>Każdy ma swoją rundę. Gdy nie wie, ktoś inny może ją przejąć.</small></button>
        <button class="wyb trud" data-z="kto">Kto pierwszy<small>${WEB ? 'Kto pierwszy zawoła, ten odpowiada.' : 'Telefony graczy są przyciskami. Kto nie ma telefonu, zgłasza się na głos.'}</small></button>
        ${port ? '<button id="pokazkod">Pokaż kod QR dla graczy</button>' : ''}</div>
      <section id="r-kolej"><h3>Rundy na osobę</h3><div class="rzad rowno">${[2, 3, 4].map(n => wyb('o', n, n)).join('')}</div></section>
      <section id="r-kto"><h3>Liczba rund</h3><div class="rzad rowno">${[5, 10, 15, 20].map(n => wyb('r', n, n)).join('')}</div></section>
      <section id="r-min"><h3>Od kiedy można się zgłosić</h3><div class="rzad rowno ciasno">${[0, 3, 5, 10, 15].map(n => wyb('wm', n, `${n} s`)).join('')}</div><p id="min-opis" class="cichy"></p></section>
      <section id="r-kara"><h3>Punkty ujemne: od którego pudła</h3><div class="rzad rowno ciasno">${[0, 1, 2, 3, 4].map(n => wyb('ko', n, n ? `${n}.` : 'Brak')).join('')}</div><div id="r-ile" class="rzad rowno ciasno">${[.5, 1, 2].map(n => wyb('ka', n, `−${lp(n)} pkt`)).join('')}</div><p id="kara-opis" class="cichy"></p></section>
      <section id="r-dogr"><p class="cichy">Kto się zgłosi, ma 30 sekund i jedną próbę. Po złej odpowiedzi jest dogrywka: 5 sekund muzyki dla pozostałych, za 1 pkt. Gdy nikt się nie zgłosi, po muzyce każdy odpowiada sam: nazwa 2 pkt, wybór 1 z 4 to 1 pkt.</p></section>
      <section id="r-prz"><h3>Gdy ktoś nie zgadnie</h3><div class="opcje">
        <button class="wyb trud" data-j="0">Bez przejmowania<small>Prowadzący od razu odsłania odpowiedź.</small></button>
        <button class="wyb trud" data-j="1">Przejęcie pytania<small>Pozostali mają 5 sekund, żeby się zgłosić. Za 1 pkt, każdy ma jedną próbę.</small></button></div></section>`,
    gracze: () => `<p class="cichy">Zaznacz „Obsługuje” przy osobie, która trzyma ten telefon. Jeśli ona nie gra, nie zaznaczaj nikogo.</p>
      <section><div id="gracze"></div><button id="dodaj">Dodaj gracza</button></section>
      <section><h3 id="kto-obs"></h3><div class="opcje">
        <button class="wyb trud" data-u="1">Nie widzi utworu<small>Też zgaduje. Muzyka gra tylko, gdy telefon jest obrócony ekranem do dołu.</small></button>
        <button class="wyb trud" data-u="0">Widzi utwór<small>Prowadzi grę. Na jej ekranie widać teledysk i tytuł.</small></button></div></section>`,
    telefony: () => ust.tryb === 'kto' ? '<div id="siec"></div>'
      : '<p>Telefony pozostałych graczy mogą być przyciskami „WIEM!”. Działają przy zasadach <b>„Kto pierwszy”</b>: kto pierwszy naciśnie, ten odpowiada.</p><button id="wlacz">Wybierz „Kto pierwszy”</button>',
  };
  pokaz(`<h2 id="tytul">${{muzyka:'Muzyka', trudnosc:'Trudność', zasady:'Zasady', gracze:'Gracze', telefony:'Telefony graczy'}[co]}</h2>${tresc[co]()}
    <div class="dol">${co === 'gracze' || co === 'telefony' ? '' : '<p id="ile" class="cichy" aria-live="polite"></p>'}<button class="glowny" id="gotowe">Gotowe</button></div>`);
  $('#m').classList.add('ustaw');
  klik('#gotowe', () => ekranStart());
  klik('#pokazkod', () => ekranUst('telefony'));
  klik('#wlacz', () => { ust.tryb = 'kto'; pamiec.set('ust2', ust); serwer(true); ekranUst('telefony'); });
  klik('[data-z]', b => { if (ust.tryb === b.dataset.z) return; ust.tryb = b.dataset.z; serwer(ust.tryb === 'kto'); odswiez(); });
  klik('[data-j]', b => { ust.przejecie = b.dataset.j === '1'; odswiez(); });
  klik('[data-wm]', b => { ust.minS = +b.dataset.wm; odswiez(); });
  klik('[data-ko]', b => { ust.karaOd = +b.dataset.ko; odswiez(); });
  klik('[data-ka]', b => { ust.kara = +b.dataset.ka; odswiez(); });
  klik('[data-o]', b => { ust.naOs = +b.dataset.o; odswiez(); });
  const przelacz = (tab, v) => tab.includes(v) ? tab.filter(x => x !== v) : [...tab, v];
  klik('[data-g]', b => { ust.gatunki = przelacz(ust.gatunki, b.dataset.g); odswiez(); });
  klik('[data-d]', b => { ust.dekady = przelacz(ust.dekady, +b.dataset.d); odswiez(); });
  klik('[data-u]', b => { ust.ukryj = b.dataset.u === '1'; odswiez(); });
  klik('[data-p]', b => { ust.pl = +b.dataset.p; odswiez(); });
  klik('[data-t]', b => { ust.trud = b.dataset.t; odswiez(); });
  klik('[data-r]', b => { ust.rundy = +b.dataset.r; odswiez(); });
  if (co === 'gracze') {
    klik('#dodaj', () => { ust.gracze.push(''); gracze(); odswiez(); $('#gracze .gracz:last-child input').focus(); });
    $('#gracze').addEventListener('zmiana', () => { if (!$('#gracze').contains(document.activeElement)) gracze(); odswiez(); });
    gracze();
  }
  function gracze() {
    $('#gracze').innerHTML = ust.gracze.map((g, i) => `<div class="gracz"><input maxlength="16" data-i="${i}" value="${esc(g)}" placeholder="Gracz ${i + 1}" aria-label="Imię gracza ${i + 1}"><button class="wyb obs" data-obs="${i}" aria-label="Gracz ${i + 1} obsługuje ten telefon">Obsługuje</button>${ust.gracze.length > 1 ? `<button data-usun="${i}" aria-label="Usuń gracza ${i + 1}">✕</button>` : ''}</div>`).join('');
    document.querySelectorAll('[data-i]').forEach(p => p.oninput = () => { ust.gracze[p.dataset.i] = p.value; podpisObs(); pamiec.set('ust2', ust); });
    klik('[data-usun]', b => { const i = +b.dataset.usun; ust.gracze.splice(i, 1); ust.obs = ust.obs === i ? null : ust.obs > i ? ust.obs - 1 : ust.obs; gracze(); odswiez(); });
    klik('[data-obs]', b => { const i = +b.dataset.obs; ust.obs = ust.obs === i ? null : i; odswiez(); });
    $('#dodaj').hidden = ust.gracze.length >= 8;
  }
  function podpisObs() {
    const i = ust.obs, n = i === null ? '' : ust.gracze[i]?.trim() || `Gracz ${i + 1}`;
    if ($('#kto-obs')) $('#kto-obs').textContent = `Osoba obsługująca telefon${n ? ': ' + n : ''}`;
  }
  function odswiez() {
    podpisObs();
    document.querySelectorAll('.wyb').forEach(b => { const d = b.dataset;
      b.setAttribute('aria-pressed', d.wm ? ust.minS === +d.wm : d.ko ? ust.karaOd === +d.ko : d.ka ? ust.kara === +d.ka : d.j ? ust.przejecie === (d.j === '1') : d.obs ? ust.obs === +d.obs : d.g ? ust.gatunki.includes(d.g) : d.d ? ust.dekady.includes(+d.d) : d.p ? ust.pl === +d.p : d.u ? ust.ukryj === (d.u === '1') : d.t ? ust.trud === d.t : d.z ? ust.tryb === d.z : d.o ? naOsobe() === +d.o : ust.rundy === +d.r); });
    if (co === 'zasady') { $('#r-kolej').hidden = $('#r-prz').hidden = ust.tryb !== 'kolej'; $('#r-kto').hidden = $('#r-min').hidden = $('#r-kara').hidden = $('#r-dogr').hidden = ust.tryb !== 'kto'; $('#r-ile').hidden = !ust.karaOd;
      const m = minSlu(ust);
      $('#min-opis').textContent = !ust.minS ? '„WIEM!” działa od początku muzyki.' : `Po ${m} s ${WEB ? 'zabrzmi sygnał' : 'ten telefon zawibruje'} i „WIEM!” zadziała.${m < ust.minS ? ` Fragment trwa teraz tylko ${TRUD[ust.trud].s} s.` : ''}`;
      $('#kara-opis').textContent = !ust.karaOd ? 'Zła odpowiedź nic nie kosztuje.' : `Każdy ma własny licznik pudeł na całą grę. ${ust.karaOd > 1 ? `${ust.karaOd === 2 ? 'Pierwsze jest' : `Pierwsze ${ust.karaOd - 1} są`} za darmo, następne kosztują` : 'Każde kosztuje'} ${lp(ust.kara)} pkt.`; if ($('#pokazkod')) $('#pokazkod').hidden = ust.tryb !== 'kto'; }
    rysujSiec(); rysujIle(); pamiec.set('ust2', ust);
  }
  odswiez();
}

function nowaGra() {
  const kol = ulozKolejke(), {razem} = podzial(pasujace().baza);
  if (!razem) return ekranStart();
  gra = {kolejka:kol, rundy:razem, nr:0, tryb:ust.tryb, t:TRUD[ust.trud], zas:{minS:ust.tryb === 'kto' ? ust.minS : 0, karaOd:ust.tryb === 'kto' ? ust.karaOd : 0, kara:ust.kara}, kol:[], e:'cisza', gracze:ust.gracze.map((g, i) => ({n:g.trim() || `Gracz ${i + 1}`, p:0, obs:i === ust.obs}))};
  gra.gracze.forEach((g, i) => { while (gra.gracze.some((x, j) => j < i && tenSam(x.n, g.n))) g.n = `${g.n.slice(0, 14)} 2`; });   // dwa razy to samo imię
  przypnijTelefony();
  ladujYT().catch(() => {});
  przedGra(nastepna);
}
function nastepna() {
  if (gra.nr >= gra.rundy || !gra.kolejka.length) return ekranKoniec();
  gra.nr++; wezUtwor(); nowaRunda(); bezDotyku();   // drugie dotknięcie „Następna runda” trafiłoby w punkty
}
function nowaRunda() { zeruj(); zapisz(); ust.ukryj && lezy !== null ? czekajNaPolozenie() : ekranGotowi(); }
/** Czyści zgłoszenia. W trybie „po kolei” pierwszeństwo ma od razu osoba, której jest runda. */
function zeruj() { gra.wpisy = {}; gra.obrot = false; gra.odpadlo = 0; gra.dogr = false; gra.pkt1 = null; gra.limit = null; gra.zle = null; gra.punkty = {}; gra.pokazane = {}; gra.osobno = null; gra.okno = null; gra.czekaj = null; gra.zagrano = undefined; gra.trafni = []; gra.e = 'cisza'; gra.akt = false; gra.zgl = null; gra.kto = null; gra.kol = gra.tryb === 'kolej' ? [(gra.nr - 1) % gra.gracze.length] : []; }
/** Muzyka ruszyła: od teraz działają przyciski w telefonach graczy. */
function ruszylo() {
  const ms = gra.tryb !== 'kto' || gra.dogr || gra.drugi ? 0 : minSlu(gra.zas, gra.t) * 1000;
  gra.e = 'gra'; gra.akt = !ms; gra.czekaj = ms ? performance.now() + ms : null; gra.minMs = ms; gra.okno = gra.dogr ? performance.now() + DOGRYWKA * 1000 : null; nadaj();
  if (gra.dogr) odliczDogrywke(krok);
  if (ms) otworzZgloszenia(gra, gra.czekaj, krok);
}
/** Najpierw trzeba posłuchać (ustawienie „Od kiedy można się zgłosić”). Potem wibracja i dźwięk, bo telefon prowadzący leży ekranem do dołu. */
function otworzZgloszenia(ta, czekaj, moj) {
  if (gra !== ta || gra.czekaj !== czekaj || krok !== moj) return;
  // Liczy się zagrana muzyka, więc zacięcie albo reklama wydłuża czekanie. Telefony dowiadują się o tym, gdy ich odliczanie rozjedzie się o sekundę.
  const ms = gra.zagrano === undefined ? czekaj - performance.now() : gra.minMs - gra.zagrano, s = $('#stan');
  if (ms > 0 && Math.abs(gra.czekaj - performance.now() - ms) > 1000) { czekaj = gra.czekaj = performance.now() + ms; nadaj(); }
  if (ms <= 0) { gra.czekaj = null; gra.akt = true; if (s) s.textContent = 'Można się zgłaszać!'; pip(1320, WEB ? .4 : .1); wibruj(400); return nadaj(); }
  if (s) s.textContent = `Słuchajcie. „WIEM!” za ${Math.ceil(ms / 1000)} s.`;
  setTimeout(otworzZgloszenia, Math.min(ms, 150), ta, czekaj, moj);
}
/** Punkty za trwającą rundę widać od razu, ale na stałe dopisujemy je dopiero przy przejściu dalej, bo prowadzący może poprawić ocenę. */
const podloga = () => gra.zas?.karaOd ? -Infinity : 0;   // poniżej zera schodzi się tylko w grze z punktami ujemnymi
const punktow = (g, i) => Math.max(podloga(), g.p + (gra.punkty?.[i] || 0));
function dolicz() {
  for (const i of pudla()) gra.gracze[i].pudla = (gra.gracze[i].pudla || 0) + 1;
  gra.gracze.forEach((g, i) => { g.p = punktow(g, i); }); gra.punkty = {}; gra.wpisy = {}; gra.osobno = null;
}
/** Kto spudłował w tej rundzie: zgłosił się i nie odpowiedział dobrze albo po muzyce sam wysłał złą odpowiedź („Nie wiem” i niedokończony wpis nic wtedy nie kosztują). */
function pudla() {
  if (gra.tryb !== 'kto') return [];
  const o = gra.osobno;
  if (o) return o.trafni ? Object.keys(o.odp).map(Number).filter(i => o.odp[i] !== '—' && !o.trafni.has(i) && !o.auto[i]) : [];
  const po = i => gra.kol.includes(gra.kto) && gra.kol.indexOf(i) > gra.kol.indexOf(gra.kto);   // po uznanej odpowiedzi nie powinno być dogrywki
  return (gra.kol || []).filter(i => gra.wpisy?.[i] && (gra.e === 'zle' || gra.dogr || gra.e === 'odp') && !(gra.e === 'odp' && gra.kto !== -1 && (gra.kto === i || gra.trafni.includes(i) || po(i))));
}
/** Dopisuje kary do punktów rundy. Liczymy je od nowa przy każdej zmianie oceny, więc „Popraw ocenę” cofa też karę. */
function zKarami(punkty) {
  const {karaOd, kara} = gra.zas || {};
  if (karaOd) for (const i of pudla()) if ((gra.gracze[i].pudla || 0) + 1 >= karaOd) punkty[i] = -kara;
  return punkty;
}
const znak = p => (p > 0 ? '+' : '') + lp(p);

// ---------- zapis gry ----------
function zapisz() {
  const {rundy, nr, tryb, gracze, u, zas} = gra, t = Object.keys(TRUD).find(k => TRUD[k] === gra.t);
  pamiec.set('zapis', {rundy, nr, tryb, t, gracze, zas, u:u.id, kolejka:gra.kolejka.slice(0, rundy - nr + 40).map(x => x.id)});
}
function wczytajZapis() {
  const z = pamiec.get('zapis', null);
  return z && TRUD[z.t] && z.gracze?.length && z.nr <= z.rundy && UTWORY.some(u => u.id === z.u) ? z : null;
}
function wznow(z) {
  const wg = new Map(UTWORY.map(u => [u.id, u]));
  ust.tryb = z.tryb; pamiec.set('ust2', ust); serwer(z.tryb === 'kto');
  gra = {rundy:z.rundy, nr:z.nr, tryb:z.tryb, t:TRUD[z.t], zas:z.zas ?? {minS:0, karaOd:0, kara:.5}, gracze:z.gracze, kolejka:(z.dalej ? z.kolejka : [z.u, ...z.kolejka]).map(id => wg.get(id)).filter(Boolean)};
  przypnijTelefony();
  ladujYT().catch(() => {});
  if (z.dalej) przedGra(nastepna); else { wezUtwor(); przedGra(nowaRunda); }   // utwór, którego odpowiedź albo podpowiedź już widziano, się nie powtarza
}
/** Telefony graczy dostają imię dokładnie takie jak w grze; kto dołączył, a nie ma go na liście (albo go z niej usunięto), też gra. */
function przypnijTelefony() {
  for (const [id, p] of piloty) { p.n = dopiszGracza(p.n) ?? p.n; polec({co:'do', id, tekst:JSON.stringify({imie:p.n})}); }
}
function wezUtwor() {
  const u = gra.u = gra.kolejka.shift();
  const d = u.dl || 200;
  // YouTube od razu wydaje tylko pierwszą minutę; dalsze miejsca ładują się bardzo długo albo wcale. Po 20 s zwykle już ktoś śpiewa.
  // Zostaje też miejsce na drugi, dalszy fragment.
  const kon = Math.min(55, d - 10), s = gra.t.s;
  gra.start = Math.round(20 + Math.random() * Math.max(0, kon - 2 * s - 20)); gra.start2 = Math.min(gra.start + s, kon - s); gra.hint = null; gra.typy = {}; gra.poz = null; gra.drugi = false;
}
/** Podmienia utwór na zapasowy z tej samej puli (polski na polski), żeby zachować mieszankę. */
function zastap() {
  const zapas = gra.rundy - gra.nr, i = gra.kolejka.findIndex((x, k) => k >= zapas && !x.pl === !gra.u.pl);
  if (i > 0) gra.kolejka.unshift(...gra.kolejka.splice(i, 1));
  wezUtwor();
}
const pasek = () => `<div class="pasek"><b>Runda ${gra.nr} z ${gra.rundy}</b><button id="wyjdz">Zakończ grę</button></div>`;
/** Kafelki z punktami: żółty ma ten, kto zdobył punkty w tej rundzie. */
function wyniki() {
  const p = gra.gracze.map(punktow), ile = p.length, naj = Math.max(...p), sam = ile > 1 && naj > 0 && p.filter(x => x === naj).length === 1, o = gra.gracze.find(g => g.obs);
  return `<button class="wyniki" onclick="poprawWynik()"><span class="kafle${ile > 4 ? ' duzo' : ile === 4 ? ' cztery' : ''}" style="--n:${ile > 4 ? Math.ceil(ile / 2) : ile}">${gra.gracze.map((g, i) => `<span class="kaf${gra.punkty?.[i] > 0 ? ' zdobyl' : gra.punkty?.[i] ? ' strata' : ''}${sam && gra.e === 'odp' && ile <= 4 && p[i] === naj ? ' prow' : ''}"><small>${esc(g.n)}</small><b>${lp(p[i])}</b></span>`).join('')}</span><span class="podkaf"><span>${o ? `Obsługuje: ${esc(o.n)}` : ''}</span><i>Popraw</i></span></button>`;
}
/** Odświeża kafelki, a punkty, których jeszcze nie było widać, dolatują na konto. */
function pokazPunkty() {
  $('.wyniki').outerHTML = wyniki(); zapiszWynik(true);
  const nowe = Object.entries(gra.punkty).filter(([i, p]) => gra.pokazane[i] !== p), k = document.querySelectorAll('.kaf'); gra.pokazane = {...gra.punkty};
  document.querySelectorAll('.zeton').forEach(z => z.remove()); $('.zdobyte')?.classList.remove('czeka');
  if (!$('#ekran')) lecaPunkty(nowe.map(([i, p]) => [k[i], p]), $('.zdobyte'));   // żeton nie może przelecieć nad odtwarzaczem
}
/** Żetony z punktami lecą ze środka ekranu na kafelki graczy. Ekran pokazuje już nowy wynik; lot tylko na chwilę cofa liczbę. lista: [kafelek, ile] */
function lecaPunkty(lista, skad) {
  if (!lista[0]?.[0].offsetWidth || !document.body.animate || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  skad?.classList.add('czeka');
  const na = (x, y, reszta) => `translate(${x - 44}px,${y - 44}px) ${reszta}`;
  lista.forEach(([k, ile], nr) => {
    const b = k.querySelector('b'), jest = +b.textContent.replace(',', '.').replace('−', '-'), bylo = jest - ile, s = skad?.getBoundingClientRect(), z = document.createElement('div');
    b.textContent = lp(bylo); k.classList.add('czeka'); z.className = ile < 0 ? 'zeton minus' : 'zeton'; z.textContent = znak(ile); z.setAttribute('aria-hidden', 'true'); document.body.append(z);
    const x = (s ? s.left + s.width / 2 : innerWidth / 2) + (nr - (lista.length - 1) / 2) * Math.min(80, 260 / lista.length), y = s ? s.top + s.height / 2 + 24 : innerHeight / 2;
    const doszedl = () => {
      z.remove(); k.classList.remove('czeka'); if (nr === lista.length - 1) skad?.classList.remove('czeka');
      if ((lp(bylo) + lp(jest)).length < 6) b.innerHTML = `<s>${lp(bylo)}→</s>${lp(jest)}`; else b.textContent = lp(jest); setTimeout(() => { b.textContent = lp(jest); }, 900);
      k.insertAdjacentHTML('beforeend', '<svg class="promienie" viewBox="0 0 120 50" aria-hidden="true"><path d="M60 24V4M36 29 24 12M84 29l12-17M20 42 2 34M100 42l18-8"/></svg>'); setTimeout(() => k.querySelector('.promienie')?.remove(), 900);
      k.animate([{transform:'none'}, {transform:'translateY(-14px) scale(1.18)', offset:.25}, {transform:'translateY(-14px) scale(1.18)', offset:.75}, {transform:'none'}], {duration:900, easing:'ease-out'});
    };
    // Cel mierzymy dopiero przed lotem: po wpisaniu odpowiedzi chowa się klawiatura i kafelki zjeżdżają niżej.
    z.animate([{transform:na(x, y, 'scale(0)')}, {transform:na(x, y, 'scale(1.15)'), offset:.32}, {transform:na(x, y, 'scale(1)')}], {duration:650, delay:nr * 350, fill:'both'}).onfinish = () => {
      const r = k.getBoundingClientRect(); if (!r.width || !z.isConnected) return doszedl();
      z.animate([{transform:na(x, y, 'scale(1)')}, {transform:na(r.left + r.width / 2, r.top + r.height / 2, 'scale(.6) rotate(20deg)')}], {duration:650, easing:'cubic-bezier(.5,-.25,.8,.6)', fill:'both'}).onfinish = doszedl;
    };
  });
}
const pktPierwszego = () => gra.hint || gra.dogr ? 1 : 2;
const imie = i => esc(gra.gracze[i].n);
function poprawWynik() {
  if (odtw || gra.e === 'gra' || gra.e === 'zle') return;   // nic nie może zasłaniać odtwarzacza, a w trakcie odpowiadania łatwo trafić przypadkiem
  const d = document.createElement('dialog'); document.body.append(d);
  const rysuj = () => { d.innerHTML = `<h2>Popraw wynik</h2><div class="punkty">${gra.gracze.map((g, i) => `<span>${esc(g.n)}</span><button data-m="${i}" aria-label="Odejmij punkt: ${esc(g.n)}">−</button><b>${lp(punktow(g, i))}</b><button data-pl="${i}" aria-label="Dodaj punkt: ${esc(g.n)}">+</button>`).join('')}</div><button class="glowny" id="gotowe">Gotowe</button>`;
    const o = (s, v) => d.querySelectorAll(`[data-${s}]`).forEach(b => b.onclick = () => { const i = b.dataset[s], g = gra.gracze[i]; g.p = Math.max(podloga() - (gra.punkty?.[i] || 0), g.p + v * (gra.zas?.karaOd && gra.zas.kara % 1 ? .5 : 1)); rysuj(); });
    o('m', -1); o('pl', 1); d.querySelector('#gotowe').onclick = () => d.close(); };
  d.onclose = () => { d.remove(); if (gra) { const e = $('.wyniki'); if (e) e.outerHTML = wyniki(); zapiszWynik(); nadaj(); } };
  rysuj(); d.showModal();
}
/** Zapisuje punkty (razem z tymi z trwającej rundy) i podpowiedzi. dalej = w tej rundzie coś już zdradzono, więc po wznowieniu gra idzie do następnej. */
function zapiszWynik(dalej = false) {
  const z = pamiec.get('zapis', null); if (!z || !gra) return;
  const p = pudla(); z.gracze = gra.gracze.map((g, i) => ({...g, p:punktow(g, i), pudla:(g.pudla || 0) + p.includes(i)})); if (dalej) z.dalej = true; pamiec.set('zapis', z);
}

function ekranGotowi(blad = '', zmiana = false) {
  zeruj(); nadaj();
  pokaz(`${pasek()}<div class="srodek">${blad ? `<p class="info">${blad}</p>` : ''}
    <div class="winyl"><span>?</span></div>
    <div class="centr"><h2>${czyjaKolej()}</h2><p>${!ust.ukryj ? 'Po naciśnięciu „Puść" zobaczysz teledysk z tytułem. Trzymaj ekran tak, żeby gracze go nie widzieli.'
      : lezy !== null ? 'Naciśnij „Puść" i połóż telefon ekranem do dołu. Muzyka ruszy dopiero wtedy, więc nikt nie zobaczy utworu.'
      : `Naciśnij „Puść" i odłóż telefon ekranem do dołu. Masz na to ${ODLICZANIE} sekund, bo na ekranie będzie widać teledysk.`}${oCzekaniu()}</p></div>
    <button class="glowny" id="pusc">Puść</button>${zmiana ? '<button id="inny">Wylosuj inny utwór</button>' : ''}</div>${wyniki()}`);
  klik('#inny', () => { zastap(); zapisz(); ekranGotowi(); });
  klik('#pusc', odliczaj); klik('#wyjdz', wyjdz);
}
const oCzekaniu = () => gra.tryb === 'kto' && !gra.drugi && minSlu(gra.zas, gra.t) ? ` Zgłosić się można po ${minSlu(gra.zas, gra.t)} s muzyki, ${poSygnale()}.` : '';
const czyjaKolej = () => gra.tryb === 'kto' ? 'Kto pierwszy?' : `Teraz: ${imie((gra.nr - 1) % gra.gracze.length)}`;
function odliczaj() { return !ust.ukryj ? puszczaj() : lezy !== null ? czekajNaPolozenie() : odliczajSekundy(); }
function czekajNaPolozenie() {
  if (przygotujUtwor(czekajNaPolozenie)) return;
  nadaj(); const info = gra.zaWczesnie ? `<p class="info"><b>Za wcześnie!</b> Zgłosić się można po ${minSlu(gra.zas, gra.t)} s muzyki, ${poSygnale()}. Fragment zagra od nowa.</p>` : ''; gra.zaWczesnie = false;
  if (gra.dogr) pokaz(`${pasek()}<div class="srodek centr"><h2 class="wielki">Dogrywka!</h2><p class="wiekszy">Obróć telefon <b>ekranem do dołu</b>. Muzyka ruszy sama na 5 sekund.</p>
    <p class="wiekszy">${obrotToWiem() ? 'Wiesz? Obróć go z powrotem.' : 'Dwa szybkie sygnały oznaczają koniec.'}${bezTelefonu().some(i => !gra.gracze[i].obs) ? ` Gdy ktoś zawoła na głos, też obróć telefon${obrotToWiem() ? ' i dotknij „To nie ja”' : ''}.` : ''}</p></div>${wyniki()}`, 'miod');
  else   pokaz(`${pasek()}<div class="srodek">${info}<div class="winyl kreci"><span>↓</span></div>
    <div class="centr"><h2>${czyjaKolej()}</h2><p>${obrotToWiem() ? '<b>Obróć telefon ekranem do dołu.</b> Możesz trzymać go w ręce. Muzyka ruszy sama.</p><p style="margin-top:12px"><b>Gdy wiesz, obróć go z powrotem:</b> to Twoje „WIEM!”. ' + (minSlu(gra.zas, gra.t) && !gra.drugi ? `Działa po ${minSlu(gra.zas, gra.t)} s muzyki, ${poSygnale()}. ` : '') + 'Dwa szybkie sygnały oznaczają koniec fragmentu.' + (gra.gracze.some(g => !g.obs && !maTelefon(g.n)) ? ' Gdy ktoś zawoła na głos, też obróć telefon i dotknij „To nie ja”.' : '') : `<b>Połóż telefon ekranem do dołu.</b> Muzyka ruszy sama, a pojedyncze piknięcia oznaczają ładowanie.${oCzekaniu()} ${gra.tryb === 'kto' ? 'Podnieś go, gdy ktoś się zgłosi albo po dwóch szybkich sygnałach.' : 'Podnieś go po dwóch szybkich sygnałach.'}`}</p></div></div>${wyniki()}`);
  klik('#wyjdz', wyjdz);
  const moj = krok; let t;
  const sprawdz = v => { clearTimeout(t); if (v) t = setTimeout(() => { if (moj === krok && lezy) { pip(); puszczaj(); } }, 700); };
  naZmiane = sprawdz; sprawdz(lezy);
}
async function odliczajSekundy() {
  if (przygotujUtwor(odliczajSekundy)) return;
  pokaz(`${pasek()}<div class="srodek"><div class="winyl kreci"><span id="licz">${ODLICZANIE}</span></div>
    <div class="centr"><h2>${gra.dogr ? 'Dogrywka! ' : ''}Ekranem do dołu!</h2><p>${gra.dogr ? 'Muzyka zagra 5 sekund.' : 'Na końcu fragmentu usłyszycie dwa sygnały.'}</p></div></div>${wyniki()}`, gra.dogr ? 'miod' : '');
  klik('#wyjdz', wyjdz);
  const moj = krok;
  for (let i = ODLICZANIE; i > 0; i--) { $('#licz').textContent = i; pip(); await new Promise(r => setTimeout(r, 1000)); if (moj !== krok) return; }
  return puszczaj();
}
async function puszczaj() {
  pokaz(`${pasek()}${gra.dogr ? '<div class="centr"><h2>Dogrywka!</h2><div class="licznik" id="sek">5</div></div>' : ''}<div id="ekran"></div><p id="stan" class="centr" aria-live="polite">Ładuję utwór…</p>${wyniki()}`, gra.dogr ? 'miod' : '');
  klik('#wyjdz', wyjdz);
  const teraz = krok;
  if (ukrywamy()) naZmiane = v => {   // ktoś podniósł telefon: odtwarzacz znika od razu, zanim widać ekran
    if (v) return;
    naZmiane = null;
    const zagralo = gra.akt, wczesnie = !!gra.czekaj, reszta = () => {
      if (teraz !== krok) return;
      if (wczesnie) { zamknijOdtw(); setTimeout(() => pip(330, .3), 40); zeruj(); gra.zaWczesnie = true; return czekajNaPolozenie(); }   // jeszcze nie wolno się zgłosić: fragment zacznie się od nowa
      if (zagralo && obrotToWiem()) return zglosProwadzacego();   // o kolejności decyduje chwila, także gdy czyjeś zgłoszenie już czeka
      zamknijOdtw(); setTimeout(() => pip(330, .3), 40);   // najpierw znika obraz, dopiero potem reszta
      if (gra.dogr) {
        if (gra.zgl) return;
        if (zagralo && bezTelefonu().length) return ekranKtoDogrywka();
        gra.e = 'cisza'; gra.akt = false; gra.okno = null; return czekajNaPolozenie();   // nikt nie mógł zawołać na głos, więc to pomyłka
      }
      zagralo ? gra.zgl || (gra.tryb === 'kto' ? ekranKtoSieZglasza() : ekranZgaduj('Telefon został podniesiony, więc fragment się przerwał.')) : ekranGotowi('Telefon został podniesiony, zanim ruszyła muzyka.');
    };
    if (WEB) return reszta();
    $('#ekran').style.visibility = 'hidden'; setTimeout(reszta, 50);   // usuwanie odtwarzacza bywa wolne, więc najpierw znika obraz
  };
  for (let proba = 1; ; proba++) {
    try {
      if (await graj(gra.u, gra.start, gra.dogr ? DOGRYWKA : gra.t.s) !== 'koniec' || gra.zgl) return;
      pip(880, .18); setTimeout(() => pip(880, .3), 260);
      return gra.dogr ? koniecDogrywki() : gra.tryb === 'kto' ? koniecMuzyki() : ekranZgaduj();
    } catch (e) {
      if (teraz !== krok) return;
      zamknijOdtw();
      if (gra.dogr) { if (gra.zgl) return; if (proba < 3 && e !== 'siec') continue; return ekranOdpowiedz(); }   // w dogrywce nie wolno podmienić utworu
      const mozna = proba < 5 && e !== 'siec' && gra.kolejka.length > 0;
      if (e === 'film') pamiec.set('zepsute', [...pamiec.get('zepsute', []), gra.u.id]);   // YouTube nie pozwala go tu odtworzyć
      // Nikt nie musi podnosić telefonu: przy zwykłym błędzie próbujemy jeszcze raz, potem bierzemy inny utwór.
      if (gra.zgl) return;   // ktoś już się zgłosił
      gra.e = 'cisza'; gra.akt = false; gra.czekaj = null; nadaj();   // „WIEM!” wróci razem z muzyką
      if (mozna) { if (e === 'film' || proba > 1) { zastap(); zapisz(); } $('#stan').textContent = 'Ładuję utwór…'; continue; }
      pip(220, .5);
      if (e === 'film' && gra.kolejka.length) zastap();
      return ekranGotowi(e === 'siec' ? 'Nie mogę połączyć się z YouTube. Sprawdź internet i spróbuj ponownie.' : `Utwór się nie wczytał (${esc(e)}). Spróbuj ponownie albo wylosuj inny.`, e !== 'siec' && gra.kolejka.length > 0);
    }
  }
}
// ---------- odpowiedzi wybrane z czterech podpowiedzi ----------
// gra.typy („Po kolei”): numer gracza → {o: numer odpowiedzi}
// gra.czyj: kto się zgłosił, zanim pokazano podpowiedzi. gra.pyta: prowadzący dopisuje odpowiedzi innych, więc o każdą pytamy, czyja jest.
let otwarta = null;
/** Komu od razu zapisać odpowiedź dotkniętą na tym telefonie: osobie, która się zgłosiła, albo jedynej bez własnego telefonu. undefined = trzeba zapytać. */
function odKogo() {
  if (gra.pyta) return undefined;
  const tutaj = gra.gracze.map((g, i) => i).filter(i => !maTelefon(gra.gracze[i].n));
  return tutaj.includes(gra.czyj) ? gra.czyj : tutaj.length === 1 ? tutaj[0] : undefined;
}
function rysujTypy() {
  const e = $('#typy'); if (!e) return;
  const typy = Object.entries(gra.typy);
  e.innerHTML = gra.hint.map((o, k) => {
    const kto = typy.filter(([, t]) => t.o === k).map(([i]) => imie(i));
    return `<button class="wyb trud" data-typ="${k}" aria-pressed="${kto.length > 0}" aria-expanded="${otwarta === k}">${esc(o)}${kto.length ? `<small>${kto.join(', ')}</small>` : ''}</button>`
      + (otwarta === k ? `<div class="kto"><h3>Kto tak powiedział?</h3><div class="troje">${gra.gracze.map((g, i) => `<button class="wyb" data-os="${i}" aria-pressed="${gra.typy[i]?.o === k}">${imie(i)}</button>`).join('')}</div></div>` : '');
  }).join('') + (gra.gracze.length > 1 && odKogo() !== undefined ? '<button class="link" id="inny">Dopisz odpowiedź innej osoby</button>' : '');
  klik('#inny', () => { gra.pyta = true; if ($('#czyja')) $('#czyja').textContent = PYTANIE; rysujTypy(); });
  klik('[data-typ]', b => { const k = +b.dataset.typ, kto = odKogo(); if (kto !== undefined) return ustawTyp(kto, k); otwarta = otwarta === k ? null : k; rysujTypy(); });
  klik('[data-os]', b => ustawTyp(+b.dataset.os, otwarta));
}
/** Zapisuje odpowiedź gracza; ponowne wskazanie tej samej osoby przez prowadzącego ją cofa. */
const PYTANIE = 'Dotknij odpowiedzi i wybierz, kto ją powiedział.';
function ustawTyp(i, o) {
  if (gra.typy[i]?.o === o) delete gra.typy[i]; else gra.typy[i] = {o};
  rysujTypy();
}
// ---------- przejęcie pytania („Po kolei”) ----------
// Kto odpowie źle, odpada w tej rundzie, a pozostali mają 5 s na zgłoszenie się (na samo pisanie nie ma limitu).
// gra.odpadlo: ile osób z początku gra.kol już odpadło. Zostają na liście, bo od kolejności zależą punkty. gra.okno: do kiedy można się zgłosić.
const CZAS_PRZEJECIA = 5000;
const przejecia = () => ust.przejecie && gra.tryb === 'kolej' && !gra.hint && gra.gracze.length > 1;
const odpowiada = () => gra.kol[gra.odpadlo];
/** Ocenia wpisaną odpowiedź osoby, która teraz odpowiada, i oddaje pytanie następnej. */
function osadz() {
  if (gra.tryb === 'kto') return ocen();
  const zle = [];
  for (let i; (i = odpowiada()) !== undefined && gra.wpisy[i]; gra.odpadlo++) {
    if (dobraOdpowiedz(gra.wpisy[i], gra.u.wykonawca)) { bezDotyku(); return ekranOdpowiedz(); }
    zle.push(gra.wpisy[i] === '—' ? `${imie(i)} oddaje pytanie.` : `${imie(i)}: ${esc(gra.wpisy[i])}. Tym razem nie.`);
  }
  if (gra.odpadlo >= gra.gracze.length) { bezDotyku(); return ekranOdpowiedz(); }
  pip(330, .25); gra.okno = odpowiada() === undefined ? performance.now() + CZAS_PRZEJECIA : null;
  if (gra.okno) setTimeout(() => pip(880, .15), 300);
  ekranZgaduj(zle.join('<br>')); bezDotyku();
}
/** Odlicza czas na przejęcie; ktoś mógł nacisnąć w ostatniej chwili, więc zamyka z małym zapasem. Ekranu nie rysuje od nowa, żeby nic nie uciekło spod palca. */
function odliczPrzejecie(moj) {
  if (moj !== krok || !gra?.okno) return;
  const zostalo = gra.okno - performance.now();
  if (zostalo > -400 || gra.zgl) { $('#sek').textContent = Math.max(0, Math.ceil(zostalo / 1000)); return setTimeout(odliczPrzejecie, 100, moj); }
  gra.okno = null; gra.akt = false; pip(220, .3);
  $('#przejmij').innerHTML = WEB ? 'Czas minął. Jeśli ktoś zdążył zawołać, wybierz jego imię.' : 'Czas minął, nikt nie przejął pytania.';
  const ja = $('[data-zg].glowny'); if (ja) ja.disabled = true;
  nadaj();
}
/** Gdy ekran zmienia się sam, przez chwilę nie przyjmuje dotknięć, żeby nikt nie trafił w zły przycisk. */
function bezDotyku() { const m = $('#m'); m.style.pointerEvents = 'none'; setTimeout(() => { m.style.pointerEvents = ''; }, 600); }

// ---------- „Kto pierwszy”: blokada, ocena i dogrywka ----------
// Odpowiada tylko osoba, która zgłosiła się pierwsza, i ma jedną próbę. Po złej odpowiedzi jest jedna dogrywka dla pozostałych: 5 s muzyki.
// gra.kol: kto już się zgłaszał w tej rundzie (najwyżej dwie osoby). gra.dogr: trwa dogrywka. gra.zle: zła odpowiedź pokazywana wszystkim.
const DOGRYWKA = 5, CZAS_OCENY = 3000, CZAS_ODP = 30;
const bezTelefonu = () => gra.gracze.map((g, i) => i).filter(i => !gra.kol.includes(i) && !maTelefon(gra.gracze[i].n)).sort((a, b) => !!gra.gracze[b].obs - !!gra.gracze[a].obs);
const KLODKA = '<svg class="klodka" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><rect x="4" y="10.5" width="16" height="11" rx="2" fill="currentColor"/><path d="M7.5 10V7a4.5 4.5 0 0 1 9 0v3"/></svg>';
const przyciskPodp = i => zostaloPodp(i) ? `<button id="hint">Pokaż 4 wykonawców (1 pkt, ${zostaloPodp(i) === 1 ? 'została 1' : `zostały ${zostaloPodp(i)}`})</button>` : `<button id="hint" disabled>${imie(i)} nie ma już podpowiedzi</button>`;
/** Ktoś się zgłosił: jego imię na cały ekran, a reszta czeka. Kto ma swój telefon, odpowiada tylko na nim, a ten ekran nie ma wtedy żadnych przycisków. */
function ekranBlokada() {
  const ma = odpowiada(), tel = maTelefon(gra.gracze[ma].n);
  if (!gra.limit) { gra.limit = {do:performance.now() + CZAS_ODP * 1000, pip:6}; pilnujCzasu(gra, gra.limit); }   // podpowiedź ani zmiana ekranu nie dają dodatkowego czasu
  const zerwany = !tel && gra.limit.tel; gra.limit.tel = tel || zerwany; gra.limit.teraz = tel;
  const opis = tel ? `${gra.hint ? 'Wybiera z 4 podpowiedzi' : 'Wpisuje odpowiedź'} w swoim telefonie.${gra.gracze.length > 2 ? ' Nikt inny nie może teraz odpowiadać.' : ''}`
    : `${zerwany ? `Telefon gracza ${imie(ma)} stracił połączenie. ` : ''}${gra.hint ? 'Dotknij swojej odpowiedzi.' : 'Wpisz, kto to śpiewa.'} Jest jedna próba, za <b>${pktPierwszego()} pkt</b>.`;
  pokaz(`${pasek()}<div class="srodek"><div class="centr">${tel ? KLODKA : ''}<h2>Odpowiada</h2><div class="wielki zloty">${imie(ma)}</div><p class="wiekszy">${opis}</p><div class="licznik${tel ? '' : ' maly'}" id="czas" aria-label="Pozostały czas">${zostaloCzasu()} s</div></div>
    ${tel ? '' : gra.hint ? `<div class="opcje">${gra.hint.map((o, k) => `<button data-moja="${k}">${esc(o)}</button>`).join('')}</div>`
      : `<form id="wpisz" class="opcje"><input id="wpis" maxlength="50" placeholder="Zespół lub wykonawca" aria-label="${imie(ma)}: zespół lub wykonawca" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done"><button class="glowny" id="odp" disabled>Sprawdź odpowiedź</button></form>`}
    ${tel || gra.hint || gra.dogr ? '' : przyciskPodp(ma)}
    ${tel ? '' : `<button id="niewie">${imie(ma)} nie wie</button>`}
    ${gra.obrot && gra.gracze[ma].obs && !gra.hint ? '<button id="nieja">To nie ja, zgłosił się ktoś inny</button>' : ''}</div>${wyniki()}`, 'tusz');
  const odpowiedz = x => { if (!gra.wpisy[ma]) { gra.wpisy[ma] = x; ocen(); } };
  klik('#hint', () => { podpowiedz(); bezDotyku(); }); klik('#niewie', () => odpowiedz('—'));
  klik('[data-moja]', b => odpowiedz(gra.hint[+b.dataset.moja]));
  klik('#nieja', () => { gra.obrot = false; gra.limit = null; gra.kol.pop(); gra.dogr ? ekranKtoDogrywka() : ekranKtoSieZglasza(); });
  if ($('#wpis')) {
    $('#wpis').oninput = () => { $('#odp').disabled = !$('#wpis').value.trim(); };
    $('#wpisz').onsubmit = e => { e.preventDefault(); const x = $('#wpis').value.trim(); if (x) odpowiedz(x); };
  }
  klik('#wyjdz', wyjdz); nadaj();
}
/** Telefon osoby, która odpowiada, stracił połączenie albo wrócił: odpowiedź przechodzi tutaj albo z powrotem do niej, bo wtedy liczy się tylko jej telefon. */
function odswiezBlokade() {
  if (gra?.tryb !== 'kto' || gra.e !== 'gra') return;
  const o = gra.osobno;
  if (o) { if (o.tu !== undefined && !gra.gracze[o.tu].obs && !o.odp[o.tu] && maTelefon(gra.gracze[o.tu].n) && o.do - performance.now() > 3000) cofnijPrzekaz(); return; }
  if (!gra.limit || odpowiada() === undefined) return;
  if (maTelefon(gra.gracze[odpowiada()].n) !== gra.limit.teraz) { ekranBlokada(); bezDotyku(); }
}
const zostaloCzasu = () => Math.max(0, Math.ceil((gra.limit.do - performance.now()) / 1000));
/** 30 s na odpowiedź. Po czasie liczy się to, co jest wpisane; telefon gracza wysyła swój wpis sam, więc ma na to 0,8 s zapasu. */
function pilnujCzasu(ta, limit) {
  if (gra !== ta || gra.limit !== limit || gra.e !== 'gra') return;
  const ma = odpowiada(), ms = limit.do - performance.now(), s = zostaloCzasu();
  if ($('#czas')) $('#czas').textContent = `${s} s`;
  if (s > 0 && s <= 5 && s < limit.pip) { limit.pip = s; pip(520, .07); }
  if (ms <= ($('#wpis') || !maTelefon(gra.gracze[ma].n) ? 0 : -800)) { const x = $('#wpis')?.value.trim(); limit.minal = !x; gra.wpisy[ma] ||= x || '—'; return ocen(); }
  setTimeout(pilnujCzasu, 100, ta, limit);
}
/** Ocenia jedyną odpowiedź osoby, która się zgłosiła. Zła wisi 3 s na wszystkich ekranach, a potem rusza dogrywka albo runda się kończy. */
function ocen() {
  const i = odpowiada(), x = gra.wpisy[i];
  if (gra.e !== 'gra' || !x) return;
  if (gra.hint ? x === gra.u.wykonawca : dobraOdpowiedz(x, gra.u.wykonawca)) { pip(660, .12); setTimeout(() => pip(990, .25), 130); ekranOdpowiedz(); return bezDotyku(); }
  const dalej = !gra.dogr && gra.gracze.length > 1;
  gra.e = 'zle'; gra.akt = false; gra.zle = {n:gra.gracze[i].n, x:x === '—' ? '' : x, dalej, czas:!!gra.limit?.minal}; gra.punkty = zKarami({});
  const kara = gra.punkty[i], ostrz = !kara && gra.zas?.karaOd && (gra.gracze[i].pudla || 0) + 2 >= gra.zas.karaOd ? gra.zas.kara : 0;   // następne pudło już będzie kosztować
  if (kara) gra.zle.kara = kara; if (ostrz) gra.zle.ostrz = -ostrz;
  pokaz(`${pasek()}<div class="srodek centr" role="status"><div class="wielki zle">ŹLE</div>${gra.zle.x ? `<p class="wiekszy">${imie(i)} odpowiada:</p><h2 class="podany">${esc(x)}</h2>` : `<h2 class="podany">${imie(i)}${gra.zle.czas ? ': czas minął' : ' nie wie'}</h2>`}
    ${kara ? `<h2 class="zdobyte">${znak(kara)} pkt</h2>` : ostrz ? `<p class="wiekszy">Następne pudło: ${znak(-ostrz)} pkt</p>` : ''}<p class="wiekszy">${dalej ? 'Za chwilę dogrywka!' : 'Koniec rundy.'}</p></div>${wyniki()}`, 'czer');
  pip(220, .45); klik('#wyjdz', wyjdz); nadaj(); pokazPunkty();
  const moj = krok; setTimeout(() => { if (moj === krok && gra) dalej ? dogrywka() : ekranOdpowiedz(); }, CZAS_OCENY);
}
function dogrywka() {
  gra.pkt1 = pktPierwszego();   // gdyby prowadzący jednak uznał pierwszą odpowiedź
  Object.assign(gra, {odpadlo:gra.kol.length, dogr:true, limit:null, hint:null, czyj:undefined, zgl:null, obrot:false, e:'cisza', akt:false, start:Math.floor(gra.poz ?? gra.start)});   // YouTube przyjmuje tylko pełne sekundy
  nadaj(); odliczaj();
}
function odliczDogrywke(moj) {
  if (moj !== krok || !gra?.okno) return;
  if ($('#sek')) $('#sek').textContent = Math.max(0, Math.ceil((gra.okno - performance.now()) / 1000));
  setTimeout(odliczDogrywke, 100, moj);
}
/** Cały fragment zagrał. Chwila zapasu dla zgłoszeń, które jeszcze idą przez Wi-Fi; potem każdy odpowiada sam. */
function koniecMuzyki() {
  const moj = krok; naZmiane = v => { if (!v && obrotToWiem()) zglosProwadzacego(); }; zamknijOdtw();
  setTimeout(() => { if (moj === krok && gra && !gra.zgl) ekranZgaduj(); }, 300);
}
/** Muzyka dogrywki się skończyła. Pół sekundy zapasu dla zgłoszeń, które jeszcze idą przez Wi-Fi. */
function koniecDogrywki() {
  if (bezTelefonu().some(i => !ukrywamy() || !gra.gracze[i].obs)) return ekranKtoDogrywka(true);   // ktoś mógł zawołać na głos w ostatniej chwili
  const moj = krok; naZmiane = v => { if (!v && obrotToWiem()) zglosProwadzacego(); }; zamknijOdtw();
  setTimeout(() => { if (moj === krok && gra && !gra.zgl) ekranOdpowiedz(); }, 500);
}
/** Ktoś bez telefonu zawołał w dogrywce na głos: prowadzący wybiera kto. czas = runda sama się zamknie po 5 s. */
function ekranKtoDogrywka(czas = false) {
  const bez = bezTelefonu(), ja = !WEB && bez.length && gra.gracze[bez[0]].obs ? bez.shift() : -1;
  gra.e = 'gra'; gra.akt = true; gra.okno = czas ? performance.now() + DOGRYWKA * 1000 : null;
  pokaz(`${pasek()}<div class="srodek"><div class="centr"><h2 class="wielki">Dogrywka!</h2>${czas ? '<div class="licznik" id="sek">5</div>' : ''}<p class="wiekszy">Kto się zgłasza?</p></div>
    ${ja >= 0 ? `<button class="glowny" data-zg="${ja}">WIEM!</button>` : ''}
    ${bez.length ? `<div class="troje">${bez.map(i => `<button data-zg="${i}">${imie(i)}</button>`).join('')}</div>` : ''}
    <button id="nikt">Nikt się nie zgłosił</button></div>${wyniki()}`, 'miod');
  klik('[data-zg]', b => { if (odpowiada() === undefined && !gra.zgl) { gra.kol.push(+b.dataset.zg); gra.okno = null; ekranBlokada(); bezDotyku(); } });
  klik('#nikt', () => { if (!gra.zgl) ekranOdpowiedz(); }); klik('#wyjdz', wyjdz); nadaj(); bezDotyku();
  const moj = krok; if (czas) { odliczDogrywke(moj);
    setTimeout(() => { if (moj === krok && gra && !gra.zgl) { gra.akt = false; nadaj(); } }, 500);   // te 5 s są na zawołanie na głos; w telefonach czas już minął
    setTimeout(() => { if (moj === krok && gra && !gra.zgl) ekranOdpowiedz(); }, DOGRYWKA * 1000 + 500); }
}

/** Cztery odpowiedzi do wyboru; od teraz dobra odpowiedź daje 1 pkt. W „Kto pierwszy” bierze je ten, kto się zgłosił, w „Po kolei” są dla wszystkich. */
// „Kto pierwszy”: każdy ma 2 podpowiedzi na całą grę.
const PODPOWIEDZI = 2;
const zostaloPodp = i => Math.max(0, PODPOWIEDZI - (gra.gracze[i].podp || 0));
function podpowiedz(info) {
  gra.hint = opcje(gra.u); gra.typy = {}; gra.czyj = odpowiada(); gra.pyta = false;
  if (gra.czyj !== undefined) { const g = gra.gracze[gra.czyj]; g.podp = (g.podp || 0) + 1; }
  zapiszWynik(true);
  ekranZgaduj(info);
}
// ---------- „Kto pierwszy”: muzyka się skończyła i nikt się nie zgłosił ----------
// Każdy odpowiada sam, na swoim telefonie: wpisuje nazwę (2 pkt) albo bierze 1 z 4 (1 pkt, ubywa tylko jemu). Osoby bez telefonu robią to kolejno na tym.
// gra.osobno: do = wspólny koniec czasu, odp = odpowiedzi („—” = brak), hinty = czyje 4 podpowiedzi, tu = kto teraz odpowiada na tym telefonie,
// zegar = jego koniec czasu, wstrz = ile zostało komuś, kto oddał telefon, trafni = kto dostał punkty.
function zacznijOsobno() {
  const koniec = performance.now() + CZAS_ODP * 1000, o = gra.osobno = {do:koniec, odp:{}, hinty:{}, auto:{}, szkic:{}, wstrz:{}, zegar:koniec, trafni:null, pip:6}, ja = gra.gracze.findIndex(g => g.obs);
  gra.e = 'gra'; gra.akt = false; gra.okno = null;
  if (ja >= 0 && !maTelefon(gra.gracze[ja].n)) o.tu = ja;
  ekranOsobno(); bezDotyku(); for (const i of gra.gracze.keys()) wyslijMoje(i);
  pilnujOsobno(gra, o);
}
const czekamyNa = () => [...gra.gracze.keys()].filter(i => !gra.osobno.odp[i]);
/** Oddaje ten telefon następnej osobie; komu go zabrano w połowie, temu zegar stoi. */
function przekaz(i) {
  const o = gra.osobno, t = performance.now();
  if (o.tu !== undefined && !o.odp[o.tu]) { o.wstrz[o.tu] = o.zegar - t; o.szkic[o.tu] = $('#wpis')?.value; }
  o.tu = i; o.zegar = t + (o.wstrz[i] ?? CZAS_ODP * 1000); o.pip = 6; ekranOsobno(); bezDotyku();
}
function ekranOsobno() {
  const o = gra.osobno, i = o.tu, moje = i === undefined ? null : o.hinty[i];
  pokaz(`${pasek()}<div class="srodek osob"><div class="centr"><h2>${i === undefined ? 'Odpowiada każdy sam' : moje ? 'Wybierz jedną' : gra.gracze[i].obs ? 'Twoja odpowiedź' : `${imie(i)}, Twoja odpowiedź`}</h2><div class="licznik maly" id="czas" aria-label="Pozostały czas"></div></div>
    ${i === undefined ? '' : moje ? `<div class="opcje">${moje.map((x, k) => `<button data-moja="${k}">${esc(x)}</button>`).join('')}</div>`
      : `<form id="wpisz" class="opcje"><input id="wpis" maxlength="50" value="${esc(o.szkic[i] || '')}" placeholder="Zespół lub wykonawca" aria-label="${imie(i)}: zespół lub wykonawca" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done"><button class="glowny" id="odp">Wyślij (2 pkt)</button></form>${przyciskPodp(i)}`}
    <div id="reszta"></div></div>${wyniki()}`);
  if (i !== undefined) {
    const wyslij = x => { if (!o.odp[i]) odpowiedzOsobno(i, x); };
    klik('#hint', () => { wezPodpowiedz(i); bezDotyku(); }); klik('[data-moja]', b => wyslij(moje[+b.dataset.moja])); o.niewie = () => wyslij('—');
    if ($('#wpis')) {
      const czy = () => { $('#odp').disabled = !$('#wpis').value.trim(); }; czy(); $('#wpis').oninput = czy;
      $('#wpisz').onsubmit = e => { e.preventDefault(); const x = $('#wpis').value.trim(); if (x) wyslij(x); };
    }
  }
  klik('#wyjdz', wyjdz); odswiezOsobno(); nadaj();
}
/** Dotknięto złego imienia: ta osoba nic nie traci, a telefon wraca do prowadzącego albo do listy. */
function cofnijPrzekaz() {
  const o = gra.osobno, ja = gra.gracze.findIndex(g => g.obs);
  if (ja >= 0 && !o.odp[ja] && !maTelefon(gra.gracze[ja].n)) return przekaz(ja);
  o.wstrz[o.tu] = o.zegar - performance.now(); o.szkic[o.tu] = $('#wpis')?.value; o.tu = undefined; ekranOsobno(); bezDotyku();
}
/** Zmienia tylko dół ekranu, żeby odpowiedź z innego telefonu nie przerwała komuś pisania na tym. */
function odswiezOsobno() {
  const o = gra?.osobno, e = $('#reszta'); if (!o || !e || gra.e !== 'gra') return;
  const czek = czekamyNa(), bez = bezTelefonu().filter(i => czek.includes(i) && i !== o.tu), n = gra.gracze.length, obcy = o.tu !== undefined && !gra.gracze[o.tu].obs, nikt = czek.length === n && !Object.keys(o.hinty).length;
  const dalej = nikt && !obcy;
  const html = (o.tu === undefined && !dalej ? '' : `<div class="rzad rowno">${o.tu === undefined ? '' : '<button id="niewie">Nie wiem</button>'}${dalej ? '<button id="znowu">Dalszy fragment</button>' : ''}${obcy && n > 1 && !o.hinty[o.tu] ? '<button id="cofnij">To nie ta osoba</button>' : ''}</div>`)
    + (obcy ? '' : (bez.length ? `<h3>${bez.length === n ? 'Kto teraz odpowiada?' : 'Bez telefonu, odpowiadają tutaj:'}</h3><div class="troje">${bez.map(i => `<button data-daj="${i}">${imie(i)}</button>`).join('')}</div>` : '')
      + (nikt ? `${bezTelefonu().length && !ukrywamy() ? '<button id="zawolal">Ktoś zawołał w trakcie muzyki</button>' : ''}` : ''))
    + (n > 1 ? `<p class="centr" aria-live="polite">Odpowiedzi: <b>${n - czek.length} z ${n}</b>.${o.tu === undefined ? ` Czekamy na: <b>${czek.map(imie).join(', ')}</b>.` : ''}</p>` : '')
    + (o.tu === undefined ? '<button id="koniec">Zakończ i pokaż wynik</button>' : '');
  if (e.ostatnio === html) return;
  if (e.ostatnio && o.tu === undefined) bezDotyku();   // przyciski się przesuwają, więc palec mógłby trafić w inny
  e.innerHTML = e.ostatnio = html;
  klik('[data-daj]', b => przekaz(+b.dataset.daj)); klik('#koniec', () => { for (const i of czekamyNa()) o.odp[i] = '—'; ekranWynikOsobno(); });
  klik('#zawolal', () => { gra.osobno = null; ekranKtoSieZglasza(); });
  klik('#znowu', dalszyFragment); klik('#niewie', () => o.niewie()); klik('#cofnij', cofnijPrzekaz);
}
/** Cztery odpowiedzi tylko dla tej osoby; każdy dostaje własny zestaw. */
function wezPodpowiedz(i) {
  const o = gra.osobno; if (gra.e !== 'gra' || !gra.gracze[i] || o.odp[i] || o.hinty[i] || !zostaloPodp(i)) return;
  const g = gra.gracze[i]; g.podp = (g.podp || 0) + 1; o.hinty[i] = opcje(gra.u); zapiszWynik(true);
  if (o.tu === i) ekranOsobno(); else odswiezOsobno();
}
function odpowiedzOsobno(i, x) {
  const o = gra.osobno; if (gra.e !== 'gra' || !gra.gracze[i] || o.odp[i]) return;
  o.odp[i] = x; pip(660, .08); if (!czekamyNa().length) return ekranWynikOsobno();
  if (o.tu !== i) { odswiezOsobno(); return nadaj(); }
  const ja = gra.gracze.findIndex(g => g.obs); o.tu = undefined;
  ja >= 0 && !o.odp[ja] && !maTelefon(gra.gracze[ja].n) ? przekaz(ja) : (ekranOsobno(), bezDotyku());
}
/** Po czasie liczy się to, co jest wpisane. Telefony wysyłają swój wpis same, więc mają 0,8 s zapasu. Kto nie ma telefonu i jeszcze nie zaczął, na tego czekamy. */
function pilnujOsobno(ta, o) {
  if (gra !== ta || gra.osobno !== o || gra.e !== 'gra') return;
  const t = performance.now(), ms = (o.tu === undefined ? o.do : o.zegar) - t, s = Math.max(0, Math.ceil(ms / 1000));
  const liczy = o.tu !== undefined || s > 0 && czekamyNa().some(i => maTelefon(gra.gracze[i].n));   // kto nie ma telefonu, dostanie swój czas dopiero, gdy zacznie
  if ($('#czas')) $('#czas').textContent = liczy ? `${s} s` : '';
  if (liczy && s > 0 && s <= 5 && s < o.pip) { o.pip = s; pip(520, .07); }
  const po = [];
  if (o.tu !== undefined && ms <= 0) po.push([o.tu, $('#wpis')?.value.trim() || '—']);
  for (const i of czekamyNa()) if (i !== o.tu && maTelefon(gra.gracze[i].n) && t > Math.max(o.do, polaczonyOd(gra.gracze[i].n)) + 800) po.push([i, '—']);   // kto właśnie wrócił, zdąży dosłać to, co miał wpisane
  for (const [i, x] of po) { if (!o.odp[i]) o.auto[i] = true; odpowiedzOsobno(i, x); if (gra?.osobno === o && gra.e === 'gra') wyslijMoje(i); }
  setTimeout(pilnujOsobno, 100, ta, o);
}
function ekranWynikOsobno() {
  const u = gra.u, o = gra.osobno, wsz = [...gra.gracze.keys()], ile = i => o.hinty[i] ? 1 : 2, licz = () => { gra.punkty = zKarami(Object.fromEntries([...o.trafni].map(i => [i, ile(i)]))); };
  o.trafni = new Set(wsz.filter(i => o.odp[i] && o.odp[i] !== '—' && (o.hinty[i] ? o.odp[i] === u.wykonawca : dobraOdpowiedz(o.odp[i], u.wykonawca))));
  gra.e = 'odp'; gra.akt = false; licz(); o.trafni.size ? (pip(660, .12), setTimeout(() => pip(990, .25), 130)) : pip(220, .45);
  const wiersze = () => wsz.sort((a, b) => (gra.punkty[b] || 0) - (gra.punkty[a] || 0) || a - b).map(i => `<li${gra.punkty[i] > 0 ? ' class="ma"' : ''}><span>${imie(i)}: ${o.odp[i] === '—' ? 'bez odpowiedzi' : esc(o.odp[i]) + (o.hinty[i] ? ' (1 z 4)' : '')}</span><b>${gra.punkty[i] ? znak(gra.punkty[i]) : '✗'}</b></li>`).join('');
  pokaz(`${pasek()}<div class="srodek centr ciasny razem${wsz.length > 4 ? ' tlok' : ''}" role="status">${o.trafni.size ? '<div class="wielki">DOBRZE</div>' : '<h2>Nikt nie zgadł</h2>'}<p class="wiekszy">To śpiewa</p>
    <h2 class="podany${o.trafni.size ? '' : ' czerwony'}">${esc(u.wykonawca)}</h2><p class="wiekszy">${esc(opisUtworu(u))}</p><div id="wybor"><ul class="rzedy${wsz.length > 4 ? ' gesto' : ''}">${wiersze()}</ul></div></div>
    ${stopkaOdp(false, '<button id="popraw">Popraw ocenę</button>')}`, o.trafni.size ? 'mor' : '');
  klik('#popraw', p => {
    p.remove(); const opis = i => `${znak(gra.punkty[i] || 0)} pkt`;
    $('#wybor').innerHTML = `<h3>Kto ma dostać punkty?</h3><div class="troje">${gra.gracze.map((g, i) => `<button class="wyb trud" data-k="${i}" aria-pressed="${o.trafni.has(i)}">${imie(i)}<small>${opis(i)}</small></button>`).join('')}</div>`;
    klik('[data-k]', b => { const i = +b.dataset.k; o.trafni.has(i) ? o.trafni.delete(i) : o.trafni.add(i); b.setAttribute('aria-pressed', o.trafni.has(i)); licz(); b.querySelector('small').textContent = opis(i); pokazPunkty(); nadaj(); });
  });
  podepnijSluchaj(); pokazPunkty(); klik('#dalej', () => { dolicz(); nastepna(); }); klik('#wyjdz', wyjdz); nadaj(); bezDotyku();
}
/** Ktoś zawołał na głos w trakcie muzyki: prowadzący wybiera kto. Gdy nikt, każdy odpowiada sam. */
function ekranKtoSieZglasza() {
  const bez = bezTelefonu(), ja = !WEB && bez.length && gra.gracze[bez[0]].obs ? bez.shift() : -1;
  if (ja < 0 && !bez.length) return ekranZgaduj();
  gra.e = 'gra'; gra.akt = true;
  pokaz(`${pasek()}<div class="srodek"><div class="centr"><h2>Kto się zgłasza?</h2></div>
    ${ja >= 0 ? `<button class="glowny" data-zg="${ja}">WIEM!</button>` : ''}
    ${bez.length ? `<div class="troje">${bez.map(i => `<button data-zg="${i}">${imie(i)}</button>`).join('')}</div>` : ''}
    <button id="nikt">Nikt. Każdy odpowiada sam</button></div>${wyniki()}`);
  klik('[data-zg]', b => { if (odpowiada() === undefined && !gra.zgl) { gra.kol.push(+b.dataset.zg); ekranZgaduj(); bezDotyku(); } });
  klik('#nikt', () => { if (!gra.zgl) ekranZgaduj(); }); klik('#wyjdz', wyjdz); nadaj();
}
function dalszyFragment() { gra.start = gra.start2; gra.drugi = true; zeruj(); ust.ukryj && lezy !== null ? czekajNaPolozenie() : ekranGotowi(); }

function ekranZgaduj(info = '') {
  otwarta = null;
  const g = pamiec.get('grane', []).filter(x => x !== gra.u.id), kto = gra.tryb === 'kto', ma = odpowiada(), przejmij = gra.odpadlo > 0 && ma === undefined, jedna = przejecia(); pamiec.set('grane', [...g, gra.u.id]);
  gra.e = 'gra'; gra.akt = true;
  if (kto && ma !== undefined) return ekranBlokada();
  if (gra.dogr) return ekranKtoDogrywka();
  if (kto) return zacznijOsobno();
  const bez = przejmij && ma === undefined && !gra.hint ? bezTelefonu() : [];
  const ja = !WEB && bez.length && gra.gracze[bez[0]].obs ? bez.shift() : -1;   // po fragmencie nie ma już teledysku, więc prowadzący dostaje zwykły przycisk
  const tytul = przejmij ? 'Kto przejmuje?' : ma === undefined ? 'Kto to śpiewa?' : `${imie(ma)}, kto to śpiewa?`;
  const opis = gra.hint ? `Każda dobra odpowiedź: <b>1 pkt</b>. <span id="czyja">${gra.gracze.length === 1 ? 'Dotknij swojej odpowiedzi.' : odKogo() === undefined ? PYTANIE : `${imie(odKogo())}, dotknij swojej odpowiedzi.`}</span>`
    : przejmij ? '<span id="przejmij">Zostało <b id="sek">5</b> s. Dobra odpowiedź: <b>1 pkt</b>.</span>'
    : ma === undefined ? 'Kto wie, niech się zgłosi.' : `Dobra odpowiedź: <b>${gra.odpadlo ? 1 : pktPierwszego()} pkt</b>. ${jedna ? 'Wpisz ją poniżej. Jest tylko jedna próba.' : `Wpisz ją albo powiedz na głos.${gra.gracze.length > 1 ? ' Reszta też podaje swój typ, zanim odsłonicie odpowiedź.' : ''}`}`;
  const pole = !gra.hint && ma !== undefined;
  pokaz(`${pasek()}<div class="srodek">${info ? `<p class="info">${info}</p>` : ''}
    <div class="centr"><h2>${tytul}</h2><p>${opis}</p></div>
    ${ja >= 0 ? `<button class="glowny" data-zg="${ja}">WIEM!</button>` : ''}
    ${bez.length ? `<div><h3>Kto się zgłasza?</h3><div class="troje">${bez.map(i => `<button data-zg="${i}">${imie(i)}</button>`).join('')}</div></div>` : ''}
    ${pole ? `<form id="wpisz" class="gracz"><input id="wpis" maxlength="50" placeholder="Zespół lub wykonawca" aria-label="${imie(ma)}: zespół lub wykonawca" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done"></form>` : ''}
    ${gra.hint ? '<div id="typy" class="opcje"></div>' : gra.odpadlo ? '' : przyciskPodp(ma)}
    ${gra.odpadlo ? '' : '<button id="znowu">Puść dalszy fragment</button>'}
    ${jedna && ma !== undefined ? `<button id="niewie">${imie(ma)} nie wie, niech próbują inni</button>` : ''}
    <button ${ja >= 0 ? '' : 'class="glowny"'} id="odp">Pokaż odpowiedź</button></div>${wyniki()}`);
  if (gra.hint) rysujTypy();
  klik('#hint', () => podpowiedz());
  klik('[data-zg]', b => { if (odpowiada() === undefined && !gra.zgl) { gra.kol.push(+b.dataset.zg); gra.okno = null; ekranZgaduj(); bezDotyku(); } });
  klik('#niewie', () => { gra.wpisy[ma] = '—'; osadz(); });
  klik('#znowu', dalszyFragment);
  klik('#odp', () => {
    // Odpowiedź dotknięta, ale nie wiadomo czyja: raz o to prosimy, drugie dotknięcie i tak odsłania.
    const h = $('.kto h3');
    if (gra.hint && otwarta !== null && h && !h.dataset.byl && !Object.values(gra.typy).some(t => t.o === otwarta)) {
      h.dataset.byl = 1; h.textContent = 'Najpierw wybierz, kto tak powiedział.'; h.style.color = 'var(--czerwony)'; h.scrollIntoView({block:'center'}); return;
    }
    const x = $('#wpis')?.value.trim(); if (x) { gra.wpisy[ma] = x; if (jedna) return osadz(); } ekranOdpowiedz(); });
  if (pole) {
    $('#wpis').oninput = () => { $('#odp').textContent = $('#wpis').value.trim() ? 'Sprawdź odpowiedź' : 'Pokaż odpowiedź'; };
    $('#wpisz').onsubmit = e => { e.preventDefault(); if ($('#wpis').value.trim()) $('#odp').click(); };
  }
  klik('#wyjdz', wyjdz); nadaj();
  if (przejmij) odliczPrzejecie(krok);
}
/** Dół ekranu z odpowiedzią: punkty i „Następna runda” widać zawsze, także gdy reszta się przewija. */
const stopkaOdp = (czeka, obok = '') => `<div class="rzad rowno">${obok}<button id="sluchaj">Posłuchaj od początku</button></div><div id="dalej-gra"></div>
    <div class="stopa">${wyniki()}<button class="glowny" id="dalej" ${czeka ? 'disabled' : ''}>${gra.nr >= gra.rundy ? 'Zobacz wyniki' : 'Następna runda'}</button></div>`;
function podepnijSluchaj() {
  const u = gra.u;
  klik('#sluchaj', b => { b.remove(); $('.stopa').classList.add('zwykla');   // dół nie może zasłaniać odtwarzacza
    $('#dalej-gra').innerHTML = '<div id="ekran"></div><p id="stan" class="cichy"></p>'; pokazPunkty(); graj(u, 0, null).catch(() => { const s = $('#stan'); if (s) s.textContent = 'Nie udało się odtworzyć.'; }); });
}
/** Odsłonięcie po podpowiedziach: gra sama zaznacza, kto trafił, a prowadzący może to zmienić. */
function ekranOdpowiedzTypy() {
  const u = gra.u, dobra = gra.hint.indexOf(u.wykonawca), licz = () => { gra.punkty = Object.fromEntries([...trafili].map(i => [i, 1])); }, trafili = new Set(Object.keys(gra.typy).map(Number).filter(i => gra.typy[i].o === dobra));
  gra.e = 'odp'; gra.akt = false; gra.zgl = null; licz();
  // Gra mówi, kto dostaje punkt. Imiona do zmiany pokazują się dopiero po „Popraw ocenę”, żeby dotknięcie swojego imienia nie dodało punktu.
  const l = [...trafili], kto = l.length > 1 ? `${l.slice(0, -1).map(imie).join(', ')} i ${imie(l.at(-1))} dostają po 1 pkt.` : l.length ? `${imie(l[0])} dostaje 1 pkt.` : 'Nikt nie dostaje punktu.';
  const wynik = `<div class="info wynik"><h2>${l.length ? 'Dobrze!' : Object.keys(gra.typy).length ? 'Niestety, nie.' : 'Nikt nie odpowiedział.'}</h2><p class="zdobyte"><b>${kto}</b></p>
    <ul>${gra.gracze.map((g, i) => `<li>${imie(i)}: ${gra.typy[i] ? `${trafili.has(i) ? '✓' : '✗'} ${esc(gra.hint[gra.typy[i].o])}` : 'bez odpowiedzi'}</li>`).join('')}</ul></div><button id="popraw">Popraw ocenę</button>`;
  pokaz(`${pasek()}
    <div class="karta"><h2>${esc(u.wykonawca)}</h2><p>${esc(opisUtworu(u))}</p></div>
    <section id="wybor">${wynik}</section>
    ${stopkaOdp(false)}`);
  klik('#popraw', () => {
    const opis = i => trafili.has(i) ? '+1 pkt' : '0 pkt';
    $('#wybor').innerHTML = `<h3>Kto ma dostać punkt?</h3><p class="cichy" style="margin-bottom:9px">Dotknij imienia, żeby dodać albo zabrać punkt za tę rundę.</p>
      <div class="troje">${gra.gracze.map((g, i) => `<button class="wyb trud" data-k="${i}" aria-pressed="${trafili.has(i)}">${imie(i)}<small>${opis(i)}</small></button>`).join('')}</div>`;
    klik('[data-k]', b => { const i = +b.dataset.k; trafili.has(i) ? trafili.delete(i) : trafili.add(i); b.setAttribute('aria-pressed', trafili.has(i)); b.querySelector('small').textContent = opis(i); licz(); pokazPunkty(); nadaj(); });
  });
  podepnijSluchaj(); pokazPunkty();
  klik('#dalej', () => { dolicz(); nastepna(); });
  klik('#wyjdz', wyjdz); nadaj();
}
/** Wynik rundy „Kto pierwszy” na cały ekran: zielony, gdy ktoś zgadł, papierowy, gdy nikt. */
function ekranFinal(i, pkt, popraw) {
  const u = gra.u, x = gra.wpisy[i], zle = gra.kol.filter(j => j !== i && gra.wpisy[j]);
  const lista = zle.map(j => `<li>${imie(j)}: ${gra.wpisy[j] === '—' ? 'nie wie' : `✗ ${esc(gra.wpisy[j])}`}${gra.punkty[j] < 0 ? `, <b>${znak(gra.punkty[j])} pkt</b>` : ''}</li>`).join('');
  pokaz(`${pasek()}<div class="srodek centr ciasny" role="status">${i >= 0 ? `<div class="wielki">DOBRZE</div><p class="wiekszy">${imie(i)} odpowiada:${x && x !== '—' && uprosc(x) !== uprosc(u.wykonawca) ? ` ${esc(x)}` : ''}</p>` : '<h2>Nikt nie zgadł</h2><p class="wiekszy">To śpiewa</p>'}
    <h2 class="podany${i >= 0 ? '' : ' czerwony'}">${esc(u.wykonawca)}</h2><p class="wiekszy">${esc(opisUtworu(u))}</p>
    ${i >= 0 ? `<h2 class="zloty zdobyte">${imie(i)}: +${pkt} pkt</h2>${zle.filter(j => gra.punkty[j] < 0).map(j => `<p class="wiekszy">${imie(j)}: ${znak(gra.punkty[j])} pkt</p>`).join('')}` : lista ? `<ul class="bledy">${lista}</ul>` : ''}</div>
    ${stopkaOdp(false, '<button id="popraw">Popraw ocenę</button>')}`, i >= 0 ? 'mor' : '');
  klik('#popraw', popraw); podepnijSluchaj(); pokazPunkty(); klik('#dalej', () => { dolicz(); nastepna(); }); klik('#wyjdz', wyjdz); nadaj();
}
function ekranOdpowiedz() {
  if (gra.hint && gra.tryb !== 'kto') return ekranOdpowiedzTypy();
  const u = gra.u, ma = gra.kol[0], reszta = [...gra.kol.slice(1), ...gra.gracze.map((x, i) => i).filter(i => !gra.kol.includes(i))];
  gra.e = 'odp'; gra.akt = false; gra.zgl = null;
  // Wpisane odpowiedzi gra ocenia sama, w kolejności zgłoszeń; prowadzący może to zmienić.
  const wpisali = gra.kol.filter(i => gra.wpisy[i]), dobrze = i => gra.wpisy[i] === u.wykonawca || dobraOdpowiedz(gra.wpisy[i], u.wykonawca);
  gra.trafni = wpisali.filter(dobrze);
  // Ktoś wcześniejszy mógł odpowiedzieć na głos; wtedy wybiera prowadzący.
  const t = gra.trafni[0], pewne = t === undefined || gra.kol.slice(0, gra.kol.indexOf(t)).every(i => gra.wpisy[i]);
  gra.kto = !pewne ? null : t ?? (wpisali.length && wpisali.length === gra.kol.length ? -1 : null);
  const b = (i, t) => `<button class="wyb${gra.wpisy[i] ? ' trud' : ''}" data-k="${i}" aria-pressed="${gra.kto === i}">${t}${gra.wpisy[i] ? `<small>${gra.trafni.includes(i) ? '✓' : '✗'} ${esc(gra.wpisy[i])}</small>` : ''}</button>`, pierwszy = gra.pkt1 ?? pktPierwszego();
  const pkt = i => i === ma || ma === undefined ? pierwszy : 1, licz = () => { gra.punkty = zKarami(gra.kto >= 0 && gra.kto !== null ? {[gra.kto]:pkt(gra.kto)} : {}); }, inni = `<div class="troje">${reszta.map(i => b(i, imie(i))).join('')}</div>`;
  const wpisy = l => l.map(i => `<li>${imie(i)}: ${gra.trafni.includes(i) ? '✓' : '✗'} ${esc(gra.wpisy[i])}</li>`).join('');
  const pelny = `<h3>Kto zgadł?</h3><div class="opcje">${ma === undefined ? inni : b(ma, `${imie(ma)}: +${pierwszy} pkt`) + (reszta.length ? `<p class="cichy">Jeśli nie, to kto inny? (+1 pkt)</p>${inni}` : '')}${b(-1, 'Nikt nie zgadł')}</div>`;
  licz();
  // Gdy gra zna wynik, mówi tylko, kto dostaje punkty; pytamy dopiero wtedy, gdy odpowiedź padła na głos albo była zła.
  const wybor = gra.kto === null ? pelny
    : gra.kto >= 0 ? `<div class="info wynik"><h2>Dobrze!</h2><p><b>${imie(gra.kto)} dostaje ${pkt(gra.kto)} pkt.</b></p><ul>${wpisy(wpisali)}</ul></div><button id="popraw">Popraw ocenę</button>`
    : `<div class="info wynik"><h2>Niestety, nie.</h2><ul>${wpisy(wpisali)}</ul></div>` + (gra.gracze.length > wpisali.length
      ? `<h3 style="margin-top:18px">Czy ktoś inny zgadł na głos? (+1 pkt)</h3><div class="opcje"><div class="troje">${reszta.filter(i => !gra.wpisy[i]).map(i => b(i, imie(i))).join('')}</div>${b(-1, 'Nikt')}</div>` : '') + '<button id="popraw" style="margin-top:11px">Popraw ocenę</button>';
  const zwykly = co => pokaz(`${pasek()}
    <div class="karta"><h2>${esc(u.wykonawca)}</h2><p>${esc(opisUtworu(u))}</p></div>
    <section id="wybor">${co}</section>
    ${stopkaOdp(gra.kto === null)}`);
  if (gra.tryb === 'kto' && gra.kto !== null) return ekranFinal(gra.kto, gra.kto >= 0 ? pkt(gra.kto) : 0, () => { zwykly(pelny); podepnijWybor(); });
  zwykly(wybor); podepnijWybor();
  function podepnijWybor() {
    const podepnij = () => klik('[data-k]', x => {
      gra.kto = +x.dataset.k; licz(); document.querySelectorAll('[data-k]').forEach(y => y.setAttribute('aria-pressed', y === x));
      $('#dalej').disabled = false; pokazPunkty(); nadaj();
    });
    podepnij(); podepnijSluchaj(); pokazPunkty();
    klik('#popraw', () => { $('#wybor').innerHTML = pelny; podepnij(); });
    klik('#dalej', () => { dolicz(); nastepna(); }); klik('#wyjdz', wyjdz); nadaj();
  }
}
function ekranKoniec() {
  dolicz();
  const t = [...gra.gracze].sort((a, b) => b.p - a.p), naj = t.filter(g => g.p === t[0].p);
  const naglowek = t.length === 1 ? 'Koniec gry!' : t[0].p < 0 ? 'Wszyscy na minusie!' : t[0].p === 0 ? (t.some(g => g.p < 0) ? 'Nikt nie jest na plusie!' : 'Nikt nie zgadł!') : naj.length > 1 ? 'Remis!' : `Wygrywa ${esc(t[0].n)}!`;
  nadaj({e:'koniec', nag:naglowek.replace(/&#(\d+);/g, (_, k) => String.fromCharCode(k)), akt:false, kol:[], w:t.map(g => [g.n, g.p])});
  gra = null; pamiec.set('zapis', null);
  pokaz(`<div class="srodek"><h1>${naglowek}</h1><ol class="tabela">${t.map(g => `<li><span>${esc(g.n)}</span><b>${lp(g.p)} pkt</b></li>`).join('')}</ol>
    <button class="glowny" id="jeszcze">Gramy jeszcze raz</button><button id="zmien">Zmień ustawienia</button></div>`);
  klik('#jeszcze', nowaGra); klik('#zmien', () => ekranStart());
}
function wyjdz() { if (confirm('Zakończyć tę grę?')) ekranKoniec(); }
/** Przycisk „wstecz" w Androidzie; zwraca false, gdy można zamknąć aplikację. */
function wstecz() { if (gra) { wyjdz(); return true; } if ($('#jeszcze') || $('#zkodu') || $('#zpomocy') || $('#gotowe')) { ekranStart(); return true; } return false; }
ekranStart(location.hash === '#brak' ? 'Połączenie z grą zostało przerwane.' : '');
if (location.hash) history.replaceState(null, '', location.pathname);
