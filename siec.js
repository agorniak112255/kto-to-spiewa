'use strict';
// Telefony jako przyciski: rozmowa z częścią Androidową (serwer w sieci domowej) i z telefonami graczy.
let port = null, adresGry = null, bladSieci = false, kodQr = '', onZnalezione = null;
const piloty = new Map();   // id połączenia → {n: imię, k: klucz telefonu}
let zegar = -Infinity;       // o ile zegar telefonu (w.t) wyprzedza performance.now()
const OKNO = 250;           // tyle ms po pierwszym naciśnięciu czekamy na wcześniejsze, które szły wolniejszym Wi-Fi
const tenSam = (a, b) => a.trim().toLocaleLowerCase('pl') === b.trim().toLocaleLowerCase('pl');

window.addEventListener('message', e => {
  if (e.data !== 'siec' || e.origin !== '' || !e.ports[0]) return;   // tylko od aplikacji, nie z ramki YouTube
  port = e.ports[0]; port.onmessage = m => zAplikacji(JSON.parse(m.data));
  if (!gra) ekranStart();
  if (!aktual.stan) sprawdzWersje(false);   // raz po włączeniu gry
});
const polec = o => port?.postMessage(JSON.stringify(o));
const serwer = wl => { if (!wl) { piloty.clear(); adresGry = null; } polec({co:'serwer', wl}); };
/** Kiedy telefon tej osoby połączył się ostatnio. */
const polaczonyOd = n => [...piloty.values()].find(p => tenSam(p.n, n))?.od ?? 0;
const maTelefon = n => [...piloty.values()].some(p => tenSam(p.n, n));
/** Który to gracz w grze (-1 = nie ma go). */
const nrGracza = n => gra ? gra.gracze.findIndex(g => tenSam(g.n, n)) : -1;
let ostatniKoniec = null;   // wynik gry dla telefonów, które połączą się na ekranie końcowym

function zAplikacji(w) {
  if (w.co === 'serwer') { if (adresGry !== w.adres || bladSieci !== !!w.blad) { adresGry = w.adres; kodQr = w.qr ?? ''; bladSieci = !!w.blad; odswiezSiec(); } }
  else if (w.co === 'wersja' || w.co === 'pobieram' || w.co === 'pobrano' || w.co === 'instalacja') oAktualizacji(w);
  else if (w.co === 'nie') { if (piloty.delete(w.id)) odswiezSiec(); }
  else if (w.co === 'msg') { let t; try { t = JSON.parse(w.tekst); } catch { return; } zegar = Math.max(zegar, w.t - performance.now()); zTelefonu(w.id, t || {}, w.t); }
  else onZnalezione?.(w);
}
function zTelefonu(id, w, t) {
  if (w.t === 'czesc') {
    const n = String(w.n ?? '').trim().slice(0, 16), k = String(w.k ?? '');
    const odmow = blad => polec({co:'do', id, tekst:JSON.stringify({blad})});
    if (!n) return odmow('Wpisz imię.');
    const inny = [...piloty].find(([i, p]) => i !== id && tenSam(p.n, n));
    if (inny && inny[1].k !== k) return odmow('To imię ma już inny telefon. Wpisz inne.');
    if (inny) { piloty.delete(inny[0]); polec({co:'rozlacz', id:inny[0]}); }   // ten sam telefon łączy się ponownie
    const jaki = dopiszGracza(n);
    if (!jaki) return odmow('W grze jest już 8 graczy.');
    piloty.set(id, {n:jaki, k, od:performance.now()}); polec({co:'do', id, tekst:JSON.stringify({imie:jaki})}); odswiezSiec();
    if (gra) { const i = nrGracza(jaki); polec({co:'do', id, tekst:JSON.stringify({wpis:gra.wpisy?.[i] ?? ''})}); wyslijMoje(i); }
  } else if (w.t === 'b' && piloty.has(id) && (w.r === undefined || w.r === gra?.nr)) {
    const h = Number.isFinite(w.h) ? Math.min(t, Math.max(t - 1500, w.h)) : t;
    wcisnieto(piloty.get(id).n, h);
  } else if (w.t === 'w' && piloty.has(id) && gra?.tryb === 'kto' && w.r === gra.nr) {
    const i = nrGracza(piloty.get(id).n), x = String(w.x ?? '').trim().slice(0, 50);
    if (gra.osobno) { if (x && (x === '—' || !gra.osobno.hinty[i])) { if (w.a && !gra.osobno.odp[i]) gra.osobno.auto[i] = true; odpowiedzOsobno(i, x); } return wyslijMoje(i); }
    if (!gra.kol.includes(i) || !x) return;
    const teraz = gra.e === 'gra' && (!gra.hint || x === '—') && i === odpowiada() && !gra.wpisy[i];   // telefon mógł wysłać ją drugi raz, bo nie dostał potwierdzenia
    if (teraz) gra.wpisy[i] = x;
    polec({co:'do', id, tekst:JSON.stringify({wpis:gra.wpisy[i] ?? ''})});
    if (teraz) ocen();
  } else if (w.t === 'h' && piloty.has(id) && gra?.osobno && w.r === gra.nr) {
    const i = nrGracza(piloty.get(id).n); if (gra.osobno.tu !== i) wezPodpowiedz(i); wyslijMoje(i);
  } else if (w.t === 'o' && piloty.has(id) && gra?.osobno && w.r === gra.nr && [0, 1, 2, 3].includes(w.i)) {
    const i = nrGracza(piloty.get(id).n), moje = gra.osobno.hinty[i]; if (moje) odpowiedzOsobno(i, moje[w.i]); wyslijMoje(i);
  } else if (w.t === 'h' && piloty.has(id) && moznaPodp() && !gra.zgl && w.r === gra.nr) {
    const i = nrGracza(piloty.get(id).n);
    if (i >= 0 && odpowiada() === i) podpowiedz();   // kto odpowiada, temu nikt inny nie odbierze 2 pkt
  } else if (w.t === 'o' && piloty.has(id) && gra?.hint && gra.e === 'gra' && w.r === gra.nr && [0, 1, 2, 3].includes(w.i)) {
    const i = nrGracza(piloty.get(id).n);
    if (i === odpowiada() && !gra.wpisy[i]) { gra.wpisy[i] = gra.hint[w.i]; ocen(); }   // wybiera tylko osoba, która się zgłosiła, raz
  }
}
/** Podpowiedź może wziąć tylko osoba, która się zgłosiła, i nie w dogrywce. */
const moznaPodp = () => gra?.e === 'gra' && gra.tryb === 'kto' && !gra.osobno && !gra.hint && !gra.dogr && odpowiada() !== undefined && zostaloPodp(odpowiada()) > 0;
/** „Każdy odpowiada sam”: mówi telefonowi gracza tylko o nim: jego 4 podpowiedzi, ile mu zostało i co wysłał. */
function wyslijMoje(i) {
  const o = gra?.osobno, n = gra?.gracze[i]?.n; if (!o || !n) return;
  for (const [id, p] of piloty) if (tenSam(p.n, n)) polec({co:'do', id, tekst:JSON.stringify({moje:{r:gra.nr, podp:o.hinty[i] ?? null, zost:zostaloPodp(i), x:o.odp[i] ?? null}})});
}
/** Dodaje gracza (albo znajduje istniejącego o tym imieniu) i zwraca jego imię; null = brak miejsca. */
function dopiszGracza(n) {
  const jest = gra ? gra.gracze.find(g => tenSam(g.n, n))?.n : ust.gracze.find(g => tenSam(g, n));
  if (jest) return jest.trim();
  if (gra) { if (gra.gracze.length >= 8) return null; gra.gracze.push({n, p:0}); }
  const pusty = ust.gracze.findIndex((g, i) => !g.trim() && i !== ust.obs);   // miejsce obsługującego zostaje jego
  if (pusty >= 0) ust.gracze[pusty] = n; else if (ust.gracze.length < 8) ust.gracze.push(n); else if (!gra) return null;
  pamiec.set('ust2', ust); return n;
}

/** Naciśnięcie przycisku. Pierwsze od razu ucisza muzykę, a o kolejności decyduje chwila naciśnięcia. */
function wcisnieto(n, h) {
  if (!gra || gra.tryb !== 'kto' || !gra.akt || gra.hint) return;
  const i = nrGracza(n);
  if (i < 0 || gra.kol.includes(i) || odpowiada() !== undefined) return;   // ktoś już odpowiada: reszta ma blokadę
  gra.zgl ??= [];
  if (gra.zgl.some(z => z.i === i)) return;
  if (gra.zgl.push({i, h}) > 1) return;
  zamknijOdtw(); setTimeout(() => pip(990, .12), 40); setTimeout(() => pip(1320, .22), 150);   // dźwięk po zniknięciu obrazu: pierwszy potrafi chwilę ruszać
  const ta = gra, u = gra.u;
  setTimeout(() => {
    if (gra !== ta || gra.u !== u || !gra.akt) return;
    const pierwszy = gra.zgl.reduce((a, b) => b.h < a.h ? b : a).i;
    if (!gra.gracze[pierwszy].obs) gra.obrot = false;
    gra.kol.push(pierwszy); gra.zgl = null; gra.okno = null; ekranZgaduj(); bezDotyku();
  }, OKNO);
}
/** Prowadzący obrócił telefon w trakcie muzyki. Ruch zaczął się ok. 0,1 s przed tym, jak czujnik go rozpoznał, a gra woła to 0,05 s później. */
function zglosProwadzacego() { gra.obrot = true; wcisnieto(gra.gracze[prowadzacy()].n, performance.now() + zegar - 150); }

/** Wszystkie odpowiedzi z tej rundy: [imię, odpowiedź, czy dobra]; pusta odpowiedź = „nie wie”. */
const listaOdpowiedzi = () => gra.osobno ? Object.entries(gra.osobno.odp).map(([i, x]) => [gra.gracze[i].n, x === '—' ? '' : x, gra.osobno.trafni.has(+i), !!gra.osobno.hinty[i]])
  : gra.kol.filter(i => gra.wpisy[i]).map(i => [gra.gracze[i].n, gra.wpisy[i] === '—' ? '' : gra.wpisy[i], gra.trafni.includes(i)]);
/** Wysyła stan gry do wszystkich telefonów-przycisków. */
function nadaj(koniec) {
  if (koniec) ostatniKoniec = koniec;
  if (!port || ust.tryb !== 'kto') return;
  const g = gra, w = koniec || {e:g ? g.e : 'start', r:g?.nr, z:g?.rundy, akt:!!g?.akt, kol:g ? g.kol.slice(g.odpadlo).map(i => g.gracze[i].n) : [],
    out:g ? g.kol.slice(0, g.odpadlo).map(i => g.gracze[i].n) : [], dogr:g?.dogr || undefined, min:g?.tryb === 'kto' && !g.dogr && !g.drugi && minSlu(g.zas, g.t) || undefined, za:g?.e === 'gra' && g.czekaj ? Math.max(0, g.czekaj - performance.now()) : undefined, ms:g?.dogr && g.okno && g.akt && g.e === 'gra' ? Math.max(0, g.okno - performance.now()) : undefined,
    osob:g?.osobno && g.e === 'gra' ? {ile:g.gracze.length, czek:czekamyNa().map(i => g.gracze[i].n)} : undefined,
    czas:g?.osobno && g.e === 'gra' ? Math.max(0, g.osobno.do - performance.now()) : g?.e === 'gra' && g.limit && odpowiada() !== undefined ? Math.max(0, g.limit.do - performance.now()) : undefined, zle:g?.e === 'zle' ? g.zle : undefined,
    podp:g?.hint && g.e === 'gra' ? g.hint : undefined, dla:g?.hint && g.czyj !== undefined ? g.gracze[g.czyj].n : undefined,
    mozna:moznaPodp() || undefined, zost:g?.e === 'gra' && !g.hint && odpowiada() !== undefined ? zostaloPodp(odpowiada()) : undefined,
    odp:g?.e === 'odp' ? {kto:g.u.wykonawca, co:`„${g.u.tytul}”, ${g.u.rok}`, razem:!!g.osobno, pkt:Object.entries(g.punkty).filter(x => x[1] > 0).map(([i, p]) => [g.gracze[i].n, p]), lista:listaOdpowiedzi()} : undefined,
    kary:g && Object.values(g.punkty || {}).some(p => p < 0) ? Object.entries(g.punkty).filter(x => x[1] < 0).map(([i, p]) => [g.gracze[i].n, p]) : undefined,
    w:g ? g.gracze.map((x, i) => [x.n, punktow(x, i)]) : ust.gracze.filter(x => x.trim()).map(x => [x, 0])};
  polec({co:'wszyscy', tekst:JSON.stringify(w)});
}
function odswiezSiec() {
  rysujListe(); rysujSiec(); $('#gracze')?.dispatchEvent(new Event('zmiana'));
  if (gra && $('.wyniki')) $('.wyniki').outerHTML = wyniki();
  odswiezOsobno(); odswiezBlokade();
  if (!$('#jeszcze')) nadaj(); else if (ostatniKoniec && ust.tryb === 'kto') polec({co:'wszyscy', tekst:JSON.stringify(ostatniKoniec)});
}
// Adres zmienia się po włączeniu Wi-Fi albo hotspotu, więc na ekranie startowym i w ustawieniach sprawdzamy go co kilka sekund.
setInterval(() => { if (port && !gra && ust.tryb === 'kto' && ($('#lista') || $('#gotowe')) && !document.hidden) polec({co:'serwer', wl:true}); }, 3000);
/** Kod QR jako obraz; biały margines jest potrzebny, żeby aparat go rozpoznał. */
function rysujQr(q) {
  if (!q) return '';
  const w = q.split('/'), n = w.length, d = w.map((r, y) => [...r].map((c, x) => c === '1' ? `M${x + 4} ${y + 4}h1v1h-1z` : '').join('')).join('');
  return `<svg class="qr" role="img" aria-label="Kod QR do dołączenia" viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 8}v${n + 8}H0z"/><path d="${d}"/></svg>`;
}
function rysujSiec() {
  const e = $('#siec'); if (!e) return;
  const kod = adresGry ? adresGry.replace(/:.*/, '').split('.').pop() : '';
  e.innerHTML = adresGry === null ? '<p>Włączam łączenie telefonów…</p>'
    : bladSieci ? '<p><b>Nie udało się włączyć łączenia telefonów.</b> Zamknij grę całkowicie i otwórz ją ponownie.</p>'
    : !adresGry ? '<p><b>Brak Wi-Fi.</b> Połącz wszystkie telefony z tą samą siecią albo włącz na tym telefonie hotspot.</p>'
    : `<p>Wszyscy muszą być w <b>tej samej sieci Wi-Fi</b>.</p>
      ${rysujQr(kodQr)}
      <p><b>Z aplikacją:</b> „Dołącz do serwera gry”, potem „Zeskanuj kod QR” albo kod gry: <b class="kod">${kod}</b></p>
      <p><b>Bez aplikacji, także iPhone:</b> zeskanuj kod aparatem albo wpisz w przeglądarce <b class="adres">http://${adresGry}</b></p>
      <p class="info" aria-live="polite">${piloty.size ? `Połączone: <b>${[...piloty.values()].map(p => esc(p.n)).join(', ')}</b>` : 'Nikt się jeszcze nie połączył.'}</p>`;
  e.insertAdjacentHTML('beforeend', '<button class="link" data-pomoc>Jak grać wspólnie?</button>');
  klik('[data-pomoc]', () => ekranPomoc(() => ekranUst('telefony')));
}

/** Ten telefon staje się przyciskiem w grze prowadzonej na innym telefonie. */
function ekranDolacz(info = '') {
  pokaz(`<div class="pasek"><b>Dołącz do serwera gry</b><button id="wroc">Wróć</button></div>
    ${info ? `<p class="info">${esc(info)}</p>` : ''}
    <section><h3>Twoje imię</h3><div class="gracz"><input id="imie" maxlength="16" value="${esc(pamiec.get('imie', ''))}" placeholder="Np. Zosia" autocomplete="off"></div><p id="brak" role="alert" hidden>Najpierw wpisz imię.</p></section>
    <button class="glowny" id="skanuj">Zeskanuj kod QR</button>
    <section><h3>Znalezione gry</h3><div class="opcje" id="gry"></div><p class="cichy" id="szuka" aria-live="polite"></p><button id="ponow" style="margin-top:10px" hidden>Szukaj jeszcze raz</button></section>
    <section><h3>Nie widać gry?</h3><p class="cichy" style="margin-bottom:9px">Przepisz kod z telefonu, który prowadzi grę.</p>
      <div class="gracz"><input id="kod" inputmode="decimal" maxlength="21" placeholder="Kod gry" aria-label="Kod gry"><button id="zkodu" style="width:auto;padding:0 18px">Dołącz</button></div></section>
    <button data-pomoc>Jak grać wspólnie?</button>`);
  klik('[data-pomoc]', () => ekranPomoc(ekranDolacz));
  const moj = krok, sa = new Set(), gry = $('#gry');
  let zeSkanu = false;
  const mamImie = () => { const n = $('#imie').value.trim(); if (!n) { $('#brak').hidden = false; $('#imie').focus(); } else { $('#brak').hidden = true; pamiec.set('imie', n); } return n; };
  const wejdz = (ip, skan = false) => {
    const n = mamImie(); if (!n) return;
    zeSkanu = skan; $('#szuka').textContent = 'Łączę…'; polec({co:'dolacz', ip, imie:n});
  };
  const szukaj = () => { sa.clear(); gry.innerHTML = ''; $('#ponow').hidden = true; $('#szuka').textContent = 'Szukam w sieci Wi-Fi…'; polec({co:'szukaj'}); };
  onZnalezione = w => {
    if (moj !== krok) return;
    if (w.co === 'znaleziono' && !sa.has(w.ip)) {
      sa.add(w.ip); const b = document.createElement('button'); b.textContent = 'Dołącz: ' + w.nazwa; b.onclick = () => wejdz(w.ip); gry.append(b);
    } else if (w.co === 'koniecSzukania') { $('#ponow').hidden = false; $('#szuka').textContent = sa.size ? '' : 'Nie znalazłem gry. Prowadzący musi wybrać zasady „Kto pierwszy” i być w tej samej sieci Wi-Fi.'; }
    else if (w.co === 'skan') { if (w.ip) wejdz(w.ip, true); else if (w.blad) $('#szuka').textContent = w.blad; }
    else if (w.co === 'nieDolaczono') $('#szuka').textContent = zeSkanu ? 'Nie mogę połączyć się z tą grą. Sprawdź, czy oba telefony są w tej samej sieci Wi-Fi.' : 'Pod tym kodem nie ma gry. Sprawdź kod i sieć Wi-Fi.';
  };
  klik('#wroc', () => ekranStart()); klik('#ponow', szukaj); klik('#skanuj', () => { if (mamImie()) polec({co:'skanuj'}); }); klik('#zkodu', () => { const k = $('#kod').value.trim(); if (k) wejdz(k); else $('#kod').focus(); });
  szukaj();
}

/** Instrukcja łączenia telefonów. */
function ekranPomoc(powrot = ekranStart) {
  const ustawienia = (co, n) => port ? `<button data-ust="${co}">${n}</button>` : '';
  pokaz(`<div class="pasek"><b>Jak grać wspólnie?</b><button id="zpomocy">Wróć</button></div>
    <p>Jeden telefon prowadzi grę i puszcza muzykę. Pozostałe są przyciskami „WIEM!”.</p>
    <section class="pomoc"><h2>1. Połączcie telefony</h2>
      <h3>Macie Wi-Fi</h3><p>Wszystkie telefony łączą się z tą samą siecią. Nie może to być sieć dla gości.</p>${ustawienia('wifi', 'Otwórz ustawienia Wi-Fi')}
      <h3>Nie macie Wi-Fi</h3><p>Telefon prowadzący wyłącza Wi-Fi, zostawia dane komórkowe i włącza hotspot. Pozostałe łączą się z nim jak z Wi-Fi.</p>${ustawienia('hotspot', 'Otwórz ustawienia hotspotu')}</section>
    <section class="pomoc"><h2>2. Telefon prowadzący</h2><p>Wybierz zasady <b>„Kto pierwszy”</b>, a na ekranie startowym dotknij <b>„Telefony graczy”</b>. Zobaczysz kod QR, kod gry i adres dla pozostałych.</p></section>
    <section class="pomoc"><h2>3. Pozostałe telefony</h2>
      <h3>Z aplikacją</h3><p>Naciśnij <b>„Dołącz do serwera gry”</b>, wpisz imię i zeskanuj kod QR z telefonu prowadzącego albo wybierz znalezioną grę.</p>
      <h3>iPhone albo bez aplikacji</h3><p>Skieruj zwykły aparat na kod QR i otwórz link. Możesz też wpisać w przeglądarce adres z telefonu prowadzącego, razem z <b>http://</b> na początku.</p></section>
    <section class="pomoc"><h2>4. Gracie</h2><p>Prowadzący naciska „Zaczynamy” i obraca telefon ekranem do dołu. Może go trzymać w ręce albo położyć. Kto wie, naciska <b>„WIEM!”</b>, a prowadzący zamiast tego obraca telefon z powrotem. Muzyka milknie, a ta osoba wpisuje wykonawcę w swoim telefonie. Literówki i sama część nazwy też się liczą. Kto gra bez własnego telefonu, wpisuje odpowiedź na telefonie prowadzącym. </p><p>Gdy muzyka się skończy i nikt się nie zgłosi, <b>każdy odpowiada sam</b> na swoim telefonie i ma na to 30 sekund. Wpisana nazwa daje 2 punkty. Można też wybrać <b>1 z 4 wykonawców</b> za 1 punkt: widzi ich tylko ta osoba. Każdy ma <b>2 takie podpowiedzi na całą grę</b>. Wynik pojawia się, gdy odpowiedzą wszyscy.</p><p>Gdy ktoś się zgłosi, pozostali mają blokadę, a ta osoba ma <b>30 sekund</b> na odpowiedź. Kto ma swój telefon, odpowiada i bierze podpowiedź tylko na nim. Jej odpowiedź i ocenę widać na wszystkich telefonach. Po złej odpowiedzi jest jedna <b>dogrywka</b>: 5 sekund muzyki dla pozostałych. Gdy nikt się nie zgłosi, runda się kończy.</p><p>W „Zasadach” ustawisz, <b>po ilu sekundach</b> można się zgłosić i <b>od którego pudła</b> odejmować punkty.</p></section>
    <section class="pomoc"><h2>Telefon nie widzi gry?</h2><ul>
      <li>Sprawdź, czy oba telefony są w tej samej sieci.</li><li>Zeskanuj kod QR albo przepisz kod gry z telefonu prowadzącego.</li><li>Wyłącz VPN, jeśli go używasz.</li><li>Na telefonie prowadzącym gra musi być otwarta.</li></ul></section>
    <button class="glowny" id="rozumiem">Rozumiem</button>`);
  klik('#zpomocy, #rozumiem', () => powrot()); klik('[data-ust]', b => polec({co:'ustawienia', ktore:b.dataset.ust}));
}

// ---------- aktualizacje ----------
// stan: sprawdza, aktualna, brak (gra nie zna adresu), blad, nowa, pobiera, gotowa, instaluje; reczne = ktoś dotknął „Sprawdź aktualizacje”
let aktual = {};
function sprawdzWersje(reczne) { aktual = {...aktual, stan:'sprawdza', reczne, info:''}; polec({co:'sprawdz'}); rysujAktual(); }
function oAktualizacji(w) {
  const a = aktual;
  if (w.co === 'wersja') {
    if (['pobiera', 'gotowa', 'instaluje'].includes(a.stan)) return;
    Object.assign(a, {moja:w.moja, stan:w.brak ? 'brak' : w.blad ? 'blad' : w.nowa ? 'nowa' : 'aktualna', nowa:w.nowa, opis:w.opis, zgoda:w.zgoda, pozniej:false});
    if (w.moja) { const byla = pamiec.get('wersja', null); if (byla && byla !== w.moja) a.swieza = w.biezacy ?? ''; pamiec.set('wersja', w.moja); }
  }
  else if (w.co === 'pobieram') w.blad ? Object.assign(a, {stan:'nowa', info:`Nie udało się pobrać (${w.blad}). Spróbuj jeszcze raz.`}) : Object.assign(a, {stan:'pobiera', procent:w.procent});
  else if (w.co === 'pobrano') { a.stan = 'gotowa'; if (!gra && $('#aktual')) { a.stan = 'instaluje'; polec({co:'instaluj'}); } }   // w trakcie gry okno instalacji by przeszkadzało
  else Object.assign(a, {stan:'nowa', info:/VERIFICATION/.test(w.blad) ? 'Instalację zatrzymał Google Play Protect. Możesz dalej grać w obecnej wersji.' : w.blad ? `Nie udało się zainstalować (${w.blad}).` : ''});
  rysujAktual();
}
function rysujAktual() {
  const g = $('#aktual'), d = $('#wersja'); if (!g || !d) return;
  const a = aktual, jest = ['nowa', 'pobiera', 'gotowa', 'instaluje'].includes(a.stan);
  g.hidden = a.swieza === undefined && (!jest || a.pozniej);
  if (a.swieza !== undefined) {
    g.innerHTML = `<p><b>Gra zaktualizowała się do wersji ${esc(a.moja)}.</b></p>${a.swieza ? `<p>${esc(a.swieza)}</p>` : ''}<div class="rzad"><button id="akt-ok">OK</button></div>`;
    klik('#akt-ok', () => { delete a.swieza; rysujAktual(); });
  }
  else g.innerHTML = g.hidden ? '' : `<p><b>Jest nowa wersja gry: ${esc(a.nowa)}</b></p>${a.opis ? `<p>${esc(a.opis)}</p>` : ''}${a.info ? `<p role="alert">${esc(a.info)}</p>` : ''}`
    + (a.zgoda === false && a.stan !== 'instaluje' ? '<p>Za pierwszym razem telefon poprosi o zgodę na instalowanie z tej aplikacji. Dotknij „Ustawienia”, włącz zgodę i potwierdź aktualizację.</p>' : '')
    + (a.stan === 'pobiera' ? `<p>Pobieram: ${a.procent}%</p>`
      : a.stan === 'instaluje' ? '<p>Potwierdź aktualizację w oknie telefonu i chwilę poczekaj. Gra sama się zamknie, potem otwórz ją ponownie. Jeśli Google Play Protect zablokuje instalację, możesz dalej grać w obecnej wersji.</p><div class="rzad"><button id="akt-tak">Spróbuj jeszcze raz</button></div>' : `<div class="rzad"><button id="akt-tak" class="akt-tak">${a.stan === 'gotowa' ? 'Zainstaluj' : 'Zaktualizuj'}</button><button id="akt-nie">Później</button></div>`);
  d.hidden = !port || a.stan === 'brak' || !a.stan;
  d.innerHTML = `<button class="link" id="akt-spr">Sprawdź aktualizacje</button><p class="cichy" aria-live="polite">${a.reczne && a.moja ? `Wersja ${esc(a.moja)}. ` : ''}${a.reczne && a.stan === 'sprawdza' ? 'Sprawdzam…' : a.reczne && a.stan === 'aktualna' ? 'Masz najnowszą wersję.' : a.reczne && a.stan === 'blad' ? 'Nie udało się sprawdzić. Potrzebny jest internet.' : jest && a.pozniej ? `Jest nowsza: ${esc(a.nowa)}.` : ''}</p>`;
  klik('#akt-tak', () => { const got = a.stan === 'gotowa'; a.info = ''; Object.assign(a, got ? {stan:'instaluje'} : {stan:'pobiera', procent:0}); polec({co:got ? 'instaluj' : 'pobierz'}); rysujAktual(); });
  klik('#akt-nie', () => { a.pozniej = true; rysujAktual(); });
  klik('#akt-spr', () => { if (jest) { a.pozniej = false; rysujAktual(); $('#aktual').scrollIntoView({block:'center'}); } else sprawdzWersje(true); });
}
