'use strict';
// Ocena odpowiedzi wpisanej z klawiatury: przepuszcza literówki, brak polskich znaków i niepełną nazwę, ale nie inny zespół z listy.
const POMIJANE = new Set(['the', 'zespol', 'grupa', 'band']);
const uprosc = s => String(s).toLowerCase().replace(/ł/g, 'l').replace(/ø/g, 'o').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/['’`´.!]/g, m => m === '!' ? 'i' : '').replace(/i+(?=\s|$)/g, m => m.length > 1 ? 'i' : m).replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const slowa = s => { const w = uprosc(s).replace(/^(t[eh]{1,2}.?|hte) (?=.{2})/, (m, x) => roznice(x, 'the') <= 1 ? '' : m).split(' ').filter(Boolean), b = w.filter(x => !POMIJANE.has(x)); return b.length ? b : w; };
/** Zapis „ze słuchu”: ramsztajn i Rammstein dają prawie to samo. */
const zeSluchu = s => s.replace(/dz/g, 'j').replace(/sch|sz|sh/g, 's').replace(/cz|ch|ck|q|c/g, 'k').replace(/rz/g, 'z').replace(/ph/g, 'f').replace(/w/g, 'v').replace(/x/g, 'ks').replace(/[jy]/g, 'i').replace(/ee|ea/g, 'i').replace(/oo/g, 'u').replace(/(.)\1+/g, '$1');
const sluchowe = new Map(), sluch = s => { if (!sluchowe.has(s)) sluchowe.set(s, zeSluchu(s)); return sluchowe.get(s); };
/** Liczba różnic między słowami; zamiana sąsiednich liter liczy się jako jedna. */
function roznice(a, b) {
  let p2 = [], p = Array.from({length:b.length + 1}, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const t = [i];
    for (let j = 1; j <= b.length; j++) {
      t[j] = Math.min(p[j] + 1, t[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) t[j] = Math.min(t[j], p2[j - 2] + 1);
    }
    p2 = p; p = t;
  }
  return p[b.length];
}
const wolno = n => n < 4 ? 0 : n < 6 ? 1 : n < 9 ? 2 : Math.min(4, Math.floor(n / 4) + 1);
/** Odległość dwóch zapisów albo Infinity, gdy różnią się za bardzo. */
function odleglosc(a, b) {
  if (a === b) return 0;
  const x = sluch(a), y = sluch(b), w1 = wolno(Math.min(a.length, b.length)), w2 = Math.max(0, wolno(Math.min(x.length, y.length)) - 1);
  const d = Math.abs(a.length - b.length) > w1 ? Infinity : roznice(a, b), s = Math.abs(x.length - y.length) > w2 ? Infinity : roznice(x, y);
  return Math.min(d <= w1 && (d < 2 || a[0] === b[0]) ? d : Infinity, s <= w2 ? s + .5 : Infinity);   // dwie literówki i inna pierwsza litera: „polska” to nie Bovska
}
const czlony = w => [w, ...w.split(/ (?:&|i|feat\.|ft\.|x|\+) |, /)].filter((x, i, t) => x && t.indexOf(x) === i);
/** Jak blisko całej nazwy jest wpis (0 = dokładnie). Kolejność słów i odstępy nie mają znaczenia. */
function calaNazwa(w, n) {
  const r = w.join(''); let d = odleglosc(r, n.join(''));
  if (/^the.{3}/.test(r)) d = Math.min(d, odleglosc(r.slice(3), n.join('')));
  if (w.length > 1 && w.length === n.length) d = Math.min(d, odleglosc([...w].sort().join(''), [...n].sort().join('')));
  return d;
}
/** Czy każde wpisane słowo jest którymś słowem nazwy. */
function czescNazwy(w, n, dokladnie = false) {
  const zostalo = [...n];
  return w.every(x => { const i = zostalo.findIndex(y => dokladnie ? x === y : odleglosc(x, y) <= (x.length < 6 ? 1 : 2)); if (i < 0) return false; zostalo.splice(i, 1); return true; });
}
// Skróty i potoczne nazwy, których nie da się wyprowadzić z pisowni.
const POTOCZNIE = {'Kabaret Starszych Panów':['Starsi Panowie', 'Przybora', 'Wasowski', 'Przybora i Wasowski', 'Wasowski i Przybora'], 'Creedence Clearwater Revival':['CCR'], 'Paktofonika':['PFK'], 'Red Hot Chili Peppers':['RHCP']};
let wykonawcyLista;
function dobraOdpowiedz(wpis, wykonawca) {
  const w = slowa(wpis); if (!w.length) return false;
  if (POTOCZNIE[wykonawca]?.some(x => uprosc(x) === uprosc(wpis))) return true;
  wykonawcyLista ??= [...new Set([...UTWORY.map(u => u.wykonawca), ...TE_SAME.flat()])].map(n => ({n, c:czlony(n).map(slowa), o:osoby(n)}));
  const cel = czlony(wykonawca).map(slowa), swoi = osoby(wykonawca);
  const inni = wykonawcyLista.filter(x => x.n !== wykonawca && ![...x.o].some(o => swoi.has(o)));
  const blisko = c => Math.min(...c.map(n => calaNazwa(w, n))), d = blisko(cel);
  const dokl = w.join('').length >= 3 && cel.some(n => n.length > w.length && czescNazwy(w, n, true));
  // Kawałek nazwy wpisany bez błędu („gaga”, „winehouse”) wygrywa z podobną cudzą nazwą („Gala”, „Lifehouse”), jeśli nikt inny
  // nie ma tego słowa (także w liczbie mnogiej/pojedynczej). Nazwisko może się powtarzać („mars” – 30 Seconds to Mars),
  // byle nie w nazwie bliskiej wpisowi („smith” – The Smiths, „jackson” – The Jackson 5, „williams” – will.i.am).
  const tenSam = (a, b) => a === b || a === b + 's' || b === a + 's';
  const nazwisko = w.length === 1 && cel.some(n => n.length > 1 && n.length <= 3 && n.at(-1) === w[0] && w[0].length > 3);
  if (dokl && !inni.some(x => x.c.some(n => w.every(a => n.some(b => tenSam(a, b))) && (!nazwisko || calaNazwa(w, n) < Infinity)))) return true;
  if (inni.some(x => { const i = blisko(x.c); return i < d; })) return false;   // to raczej nazwa kogoś innego
  if (d < Infinity) return true;
  if (w.join('').length < 3) return false;
  const pasuje = cel.filter(n => n.length > w.length && czescNazwy(w, n));
  if (!pasuje.length) return false;
  if (!dokl && inni.some(x => x.c.some(n => czescNazwy(w, n, true)))) return false;   // „black” to dokładnie Black Sabbath, nie Aloe Blacc
  // Samo nazwisko wystarczy. Inny kawałek nazwy tylko wtedy, gdy nie pasuje do nikogo innego z listy („Black” to za mało),
  // a krótki („rock” to nie Rick Astley) – tylko bez literówki.
  if (pasuje.some(n => n.length <= 3 && n.at(-1).length > 3 && w.some(x => odleglosc(x, n.at(-1)) <= 1))) return true;
  if (!dokl && w.some(x => x.length < 5)) return false;
  return !inni.some(x => x.c.some(n => czescNazwy(w, n, dokl)));
}
