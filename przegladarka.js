'use strict';
// Dodatek do gry w przeglądarce (iPhone, Android bez aplikacji). Wczytywany po gra.js; w aplikacji na Androida go nie ma.
const IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1 || /[?&]iphone\b/.test(location.search);

// ---------- jeden stały odtwarzacz ----------
// iPhone pozwala włączać muzykę z programu tylko temu odtwarzaczowi, którego ktoś raz dotknął. Dlatego nie tworzymy nowego co rundę,
// tylko wkładamy kolejne utwory do tego samego i kładziemy go nad miejscem #ekran.
let pudlo = null, staly = null, gotowyStaly = null, biezacy = null, odblokowany = !IPHONE, zgodaCzujnika = null;
let wstepne = null;   // utwór wczytywany w tle: pierwszy od startu gry, następne już przy odpowiedzi
let wczytany = null;   // utwór, który już raz ruszył (po reklamie) i czeka zatrzymany
function ulozPudlo() {
  if (!pudlo) return;
  const e = biezacy && $('#ekran'), r = e?.getBoundingClientRect();
  pudlo.style.cssText = r ? `position:absolute;left:${r.left + scrollX}px;top:${r.top + scrollY}px;width:${r.width}px;height:${r.height}px;background:#000` : 'position:absolute;left:-9999px;top:0;width:320px;height:200px';
}
const usunStaly = () => { pudlo?.remove(); pudlo = staly = gotowyStaly = wczytany = null; };
setInterval(() => { if (biezacy) ulozPudlo(); }, 150); addEventListener('resize', ulozPudlo);

const przerwijWstepne = () => { if (wstepne) { clearInterval(wstepne.zegar); wstepne = null; schowajReklame(); } };
zrobOdtw = (id, start, blad) => {
  if (wstepne?.id === id && biezacy === wstepne.o) {   // ten utwór już się wczytuje: przejmujemy go razem z trwającą reklamą
    const w = wstepne; przerwijWstepne(); Object.assign(w.o, {blad, start, przejety:true}); ulozPudlo(); staly?.playVideo?.(); return w.uchwyt;
  }
  przerwijWstepne();
  const o = biezacy = {id, start, blad, od:Date.now(), swiezy:false, ruszyl:false};
  const czeka = wczytany === id; if (!czeka) wczytany = null;
  if (!gotowyStaly) {
    pudlo = document.createElement('div'); const d = document.createElement('div'); pudlo.append(d); document.body.append(pudlo);
    gotowyStaly = new Promise(ok => {
      staly = new YT.Player(d, {width:'100%', height:'100%', videoId:id, playerVars:{autoplay:1, start, playsinline:1, rel:0, hl:'pl'}, events:{
        onReady: ok, onError: e => biezacy?.blad(e),
        onStateChange: e => { if (biezacy && (e.data !== 1 || Date.now() - biezacy.od > 300)) biezacy.swiezy = true; }}});
    });
    // Odtwarzacz czasem nie wstaje, np. przy słabym internecie. Wtedy zgłaszamy błąd, a gra wczytuje go od nowa.
    const ten = gotowyStaly; let wstal = false; ten.then(() => { wstal = true; });
    setTimeout(() => { if (!wstal && gotowyStaly === ten) { const b = biezacy; biezacy = null; usunStaly(); b?.blad({data:'nie wstał'}); } }, 12000);
    gotowyStaly.then(() => biezacy === o ? staly.playVideo() : biezacy || staly.pauseVideo());
  } else gotowyStaly.then(() => { if (biezacy !== o) return; if (czeka) { staly.seekTo(start, true); staly.playVideo(); } else staly.loadVideoById({videoId:id, startSeconds:start}); });
  ulozPudlo();
  const czas = () => staly?.getCurrentTime?.() || 0;
  return {
    getCurrentTime: czas,
    // Tuż po zmianie utworu odtwarzacz podaje jeszcze stan i czas poprzedniego.
    getPlayerState() {
      const s = biezacy === o && o.swiezy && staly?.getPlayerState ? staly.getPlayerState() : -1;
      if (s === 1 && !o.ruszyl) {
        if (Math.abs(czas() - o.start) > 5) { if (o.przejety) { o.przejety = false; staly.seekTo(o.start, true); } return -1; }
        o.ruszyl = true; wczytany = id;   // kolejny fragment tego utworu nie wymaga nowej reklamy
      }
      return s;
    },
    /** Przed utworem leci reklama: stan to nadal „nie zaczęto”, ale czas płynie. */
    reklama() {
      if (biezacy !== o || !staly?.getPlayerState || staly.getPlayerState() !== -1) return false;
      const c = czas(); if (o.czas !== undefined && c !== o.czas) o.plynie = Date.now();
      o.czas = c; return Date.now() - o.plynie < 2000;
    },
    destroy() {
      if (biezacy !== o) return;
      biezacy = null; ulozPudlo();
      if (staly?.pauseVideo) staly.pauseVideo(); else usunStaly();   // jeszcze się nie wczytał
    },
  };
};

// ---------- położenie telefonu, dźwięk, ekran ----------
addEventListener('deviceorientation', e => {
  if (e.beta === null || e.gamma === null) return;
  const z = Math.cos(e.beta * Math.PI / 180) * Math.cos(e.gamma * Math.PI / 180);   // 1 = ekranem do góry, -1 = ekranem do dołu
  const v = z < -.85 ? true : z > -.6 ? false : lezy ?? false;
  if (v !== lezy) polozenie(v);
});
addEventListener('click', () => {
  try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch {}
}, true);
let czuwanie = null;   // ekran nie gaśnie w trakcie gry
async function nieGas() { try { if (gra && !document.hidden && (!czuwanie || czuwanie.released)) czuwanie = await navigator.wakeLock?.request('screen'); } catch {} }
addEventListener('visibilitychange', nieGas, true);

// ---------- przygotowanie przed pierwszą rundą ----------
przedGra = dalej => {
  nieGas();
  const czujnik = ust.ukryj && zgodaCzujnika === null && typeof window.DeviceOrientationEvent?.requestPermission === 'function';
  if (odblokowany && !czujnik) return dalej();
  pokaz(`<h2>Przygotuj telefon</h2>
    ${czujnik ? '<section><h3>Czujnik położenia</h3><p>Dzięki niemu muzyka rusza dopiero, gdy telefon leży ekranem do dołu.</p><button id="czujnik" style="margin-top:9px">Włącz czujnik</button></section>' : ''}
    ${odblokowany ? '' : '<section><h3>Dźwięk</h3><p id="proba">Dotknij odtwarzacza, żeby ruszył. iPhone pozwala włączyć muzykę dopiero po takim dotknięciu. To tylko próba, ten utwór nie wypadnie w grze.</p><div id="ekran" style="margin-top:9px"></div><p id="stan" class="cichy"></p></section>'}
    <p class="info">Wyłącz tryb cichy i pogłośnij telefon, żeby było słychać także sygnały gry.</p>
    <div class="dol"><button class="glowny" id="gramy">Gramy</button></div>`);
  const moj = krok, sprawdz = () => { $('#gramy').disabled = !odblokowany; };
  klik('#czujnik', async b => {
    let w; try { w = await DeviceOrientationEvent.requestPermission(); } catch { w = 'denied'; }
    zgodaCzujnika = w === 'granted';
    if (moj === krok) b.outerHTML = `<p role="status"><b>${zgodaCzujnika ? 'Czujnik działa.' : `Bez czujnika też zagracie: muzyka ruszy po ${ODLICZANIE} sekundach.`}</b></p>`;
  });
  const pierwszy = () => wczytajWTle(() => gra.u || gra.kolejka[0]);   // pierwszy utwór (i jego reklama) rusza, zanim ktoś dotknie „Gramy”
  klik('#gramy', () => dalej()); sprawdz();
  if (!odblokowany) probaDzwieku(moj, () => { odblokowany = true; sprawdz(); pierwszy(); }); else pierwszy();
};
/** Pokazuje utwór spoza tej gry i czeka, aż ktoś go dotknie i muzyka naprawdę ruszy. */
async function probaDzwieku(moj, gotowe, proba = 1) {
  const wGrze = new Set([gra.u, ...gra.kolejka.slice(0, gra.rundy + 10)]), wyk = new Set([...wGrze].map(u => u?.wykonawca));
  const u = tasuj(UTWORY.filter(u => u.poziom === 1 && !wyk.has(u.wykonawca)))[0];
  try { await ladujYT(); } catch { if (moj === krok) $('#stan').textContent = 'Nie mogę połączyć się z YouTube. Sprawdź internet i otwórz stronę ponownie.'; return; }
  if (moj !== krok) return;
  let t = null;
  odtw = zrobOdtw(u.id, 20, () => { clearInterval(zegar); if (moj === krok && proba < 5) { zamknijOdtw(); probaDzwieku(moj, gotowe, proba + 1); } });
  const zegar = setInterval(() => {
    if (moj !== krok) return clearInterval(zegar);
    if (odtw.reklama()) $('#stan').textContent = 'Leci reklama YouTube. Poczekaj, aż ruszy utwór.';
    if (odtw.getPlayerState() !== 1) return;
    t ??= odtw.getCurrentTime();
    if (odtw.getCurrentTime() < t + 1.5) return;
    clearInterval(zegar); zamknijOdtw(); $('#ekran').remove(); $('#proba').innerHTML = '<b>Dźwięk działa.</b>'; gotowe();
  }, 200);
}

// ---------- wczytanie utworu przed odłożeniem telefonu ----------
// YouTube może puścić długą reklamę, którą trzeba ręcznie pominąć. Dlatego utwór wczytujemy, gdy telefon jest jeszcze w ręku:
// reklama jest na ekranie, a gdy rusza sam utwór, od razu go zatrzymujemy i chowamy.
przygotujUtwor = (dalej, proba = 1) => {
  if (wczytany === gra.u.id) return false;
  pokaz(`${pasek()}<div class="srodek"><div class="centr"><h2>${czyjaKolej()}</h2><p id="stan" aria-live="polite">Przygotowuję utwór…</p></div><div id="miejsce"></div></div>${wyniki()}`);
  klik('#wyjdz', wyjdz);
  const moj = krok, id = gra.u.id; let ruch = Date.now(), zegar;
  const jeszcze = film => {
    clearInterval(zegar); if (moj !== krok) return; zamknijOdtw(); wczytany = null;
    if (gra.dogr) return proba < 3 ? przygotujUtwor(dalej, proba + 1) : ekranOdpowiedz();   // w dogrywce nie wolno podmienić utworu
    if (film) { pamiec.set('zepsute', [...pamiec.get('zepsute', []), id]); }
    if (proba >= 5) return ekranGotowi('Utwór się nie wczytał. Sprawdź internet i spróbuj ponownie.', gra.kolejka.length > 0);
    if ((film || proba > 1) && gra.kolejka.length) { zastap(); zapisz(); }
    przygotujUtwor(dalej, proba + 1);
  };
  const pokazOdtw = tekst => { if (!$('#ekran')) { $('#miejsce').innerHTML = '<div id="ekran"></div>'; ulozPudlo(); } $('#stan').textContent = tekst; };
  ladujYT().then(() => {
    if (moj !== krok) return;
    odtw = zrobOdtw(id, gra.start, e => jeszcze([100, 101, 150].includes(e.data)));
    zegar = setInterval(() => {
      if (moj !== krok) return clearInterval(zegar);
      if (staly?.getPlayerState?.() === 1 && biezacy?.swiezy) { $('#miejsce').innerHTML = ''; ulozPudlo(); }   // rusza utwór: chowamy go, zanim widać tytuł
      if (odtw.getPlayerState() === 1) { clearInterval(zegar); zamknijOdtw(); wczytany = id; return dalej(); }
      if (odtw.reklama()) { ruch = Date.now(); pokazOdtw('Leci reklama YouTube. Gdy pojawi się przycisk „Pomiń”, dotknij go.'); }
      else if (Date.now() - ruch > 45000) jeszcze(false);
      else if (Date.now() - ruch > 12000 && staly) pokazOdtw('Dotknij odtwarzacza, żeby ruszył. Potem utwór się schowa.');
    }, 80);
  }, () => { if (moj === krok) gra.dogr ? ekranOdpowiedz() : ekranGotowi('Nie mogę połączyć się z YouTube. Sprawdź internet i spróbuj ponownie.'); });
  return true;
};

// ---------- wczytywanie w tle ----------
// Pierwszy utwór wczytuje się od startu gry, a następne już przy odpowiedzi, więc reklama leci, gdy i tak wszyscy rozmawiają.
// „Posłuchaj od początku” przerywa to wczytywanie, bo odtwarzacz jest jeden.
const podepnijSluchajZwykle = podepnijSluchaj, ekranGotowiZwykly = ekranGotowi;
podepnijSluchaj = () => { podepnijSluchajZwykle(); if (gra.nr < gra.rundy) wczytajWTle(() => gra.kolejka[0]); };
ekranGotowi = (...a) => { ekranGotowiZwykly(...a); wczytajWTle(() => gra.u); };
function pokazReklame() {
  const b = [...document.querySelectorAll('#m .glowny')].at(-1); if (!b || $('#nastepny')) return;
  document.querySelector('dialog')?.close(); $('#m').classList.add('zreklama'); document.querySelectorAll('.zeton').forEach(z => z.remove());
  b.insertAdjacentHTML('afterend', '<section id="nastepny"><p class="cichy">Reklama. Gdy się da, dotknij „Pomiń”.</p><div id="ekran"></div></section>');
  ulozPudlo(); bezDotyku(); $('#nastepny').scrollIntoView({block:'end'});
}
function schowajReklame() { $('#m').classList.remove('zreklama'); if ($('#nastepny')) { $('#nastepny').remove(); ulozPudlo(); bezDotyku(); } }
async function wczytajWTle(ktory, proba = 1) {
  const ta = gra;
  try { await ladujYT(); } catch { return; }   // bez internetu odezwie się dopiero zwykłe wczytywanie w rundzie
  const u = gra === ta && ta && ktory();
  if (!u || odtw || wczytany === u.id || wstepne?.id === u.id) return;
  const uchwyt = zrobOdtw(u.id, u === gra.u ? gra.start : 20, e => {
    if (wstepne?.o !== o) return;
    przerwijWstepne(); uchwyt.destroy();
    if (gra !== ta || ![100, 101, 150].includes(e.data)) return;   // przy innym błędzie spróbuje zwykłe wczytywanie w rundzie
    pamiec.set('zepsute', [...pamiec.get('zepsute', []), u.id]);
    if (gra.u === u) { if (!gra.kolejka.length) return; zastap(); zapisz(); }
    else if (gra.kolejka[0] === u) {
      gra.kolejka.shift();
      const i = gra.kolejka.findIndex((x, k) => k >= gra.rundy - gra.nr - 1 && !x.pl === !u.pl);   // zapasowy z tej samej puli
      gra.kolejka.unshift(...gra.kolejka.splice(Math.max(i, 0), 1));
    } else return;
    if (proba < 5) wczytajWTle(ktory, proba + 1);
  }), o = biezacy;
  wstepne = {id:u.id, o, uchwyt, zegar:setInterval(() => {
    if (gra !== ta) { przerwijWstepne(); return uchwyt.destroy(); }
    if (staly?.getPlayerState?.() === 1 && o.swiezy) schowajReklame();   // rusza utwór: chowamy go, zanim widać tytuł
    if (uchwyt.getPlayerState() === 1) { przerwijWstepne(); uchwyt.destroy(); wczytany = u.id; }
    else if (uchwyt.reklama()) pokazReklame();
  }, 80)};
}
const poprawWynikZwykle = poprawWynik;
poprawWynik = () => { if (!$('#nastepny')) poprawWynikZwykle(); };   // okno nie może zasłonić odtwarzacza

// ---------- pomoc ----------
ekranPomoc = (powrot = ekranStart) => {
  pokaz(`<div class="pasek"><b>Jak grać wspólnie?</b><button id="zpomocy">Wróć</button></div>
    <p>Ten telefon prowadzi grę i puszcza muzykę. Pozostali słuchają i zgłaszają się na głos.</p>
    <section class="pomoc"><h2>1. Przygotujcie grę</h2><p>Wybierz muzykę i wpisz graczy, a potem dotknij <b>„Zaczynamy”</b>. ${IPHONE ? 'Za pierwszym razem iPhone poprosi o zgodę na czujnik i o dotknięcie odtwarzacza.' : ''}</p></section>
    <section class="pomoc"><h2>2. Gracie</h2><p>Najpierw może polecieć reklama YouTube: pomiń ją, gdy się da. Potem połóż telefon ekranem do dołu, a muzyka ruszy sama. Dwa szybkie sygnały oznaczają koniec fragmentu.</p><p>Przy zasadach „Kto pierwszy” podniesienie telefonu w trakcie muzyki to <b>„WIEM!”</b> osoby, która go obsługuje. Gdy zawołał ktoś inny, dotknij „To nie ja” i wybierz jego imię.</p><p>Gdy muzyka się skończy i nikt się nie zgłosi, <b>każdy odpowiada sam</b>. Podawajcie sobie telefon: każdy ma swoje 30 sekund i wpisuje nazwę za 2 punkty albo wybiera <b>1 z 4 wykonawców</b> za 1 punkt. Każdy ma <b>2 takie podpowiedzi na całą grę</b>.</p><p>Przy zasadach „Kto pierwszy” każdy ma jedną próbę i <b>30 sekund</b> na odpowiedź. Po złej odpowiedzi jest jedna <b>dogrywka</b>: 5 sekund muzyki dla pozostałych. Gdy nikt się nie zgłosi, runda się kończy.</p><p>W „Zasadach” ustawisz, <b>po ilu sekundach</b> można się zgłosić i <b>od którego pudła</b> odejmować punkty.</p></section>
    <section class="pomoc"><h2>3. Dodaj ikonę</h2><p>${IPHONE ? 'W Safari dotknij <b>„Udostępnij”</b>, a potem <b>„Do ekranu początkowego”</b>.' : 'W menu przeglądarki wybierz dodanie do ekranu głównego.'} Gra będzie się otwierać jak aplikacja.</p></section>
    <section class="pomoc"><h2>Nie słychać muzyki?</h2><ul><li>Pogłośnij telefon i wyłącz tryb cichy.</li><li>Dotknij odtwarzacza na ekranie.</li><li>Sprawdź internet.</li></ul></section>
    <section class="pomoc"><h2>Przyciski „WIEM!” w telefonach</h2><p>Działają, gdy grę prowadzi aplikacja na telefonie z Androidem. iPhone dołącza wtedy, skanując aparatem jej kod QR.</p></section>
    <button class="glowny" id="rozumiem">Rozumiem</button>`);
  klik('#zpomocy, #rozumiem', () => powrot());
};
