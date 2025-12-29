/* --------- KONSTANTY --------- */
// Počet políček na herní desce (0..29 = 30 polí)
const POCET_POLI = 30;

// Index cílového políčka (poslední políčko na desce)
const CILOVE_POLICKO = POCET_POLI - 1;

// Základ bodů za obtížnost (výpočet: BODY_ZA_OBTIZNOST * difficulty)
const BODY_ZA_OBTIZNOST = 10;

// Bonus za to, že někdo dojde jako první do cíle
const BONUS_ZA_CIL = 50;

/* --------- STAV HRY --------- */
// Pole hráčů (2 hráči). Každý hráč má jméno, pozici, body, CSS třídu a info o bonusu.
const HRACI = [
  { jmeno: "Hráč 1", pozice: 0, body: 0, css: "p1", bylPrvniVCili: false }, // hráč 1
  { jmeno: "Hráč 2", pozice: 0, body: 0, css: "p2", bylPrvniVCili: false }  // hráč 2
];

// Kdo je na tahu: 0 = Hráč 1, 1 = Hráč 2
let NA_TAHU = 0;

// Sem se uloží seznam všech otázek načtených z questions.json
let OTAZKY = [];

// Množina ID otázek, které už padly, aby se neopakovaly
let POUZITA_ID = new Set();

/* --------- DOM PRVKY --------- */
// Pomocná funkce pro rychlý výběr prvku z DOMu (jako zkratka pro querySelector)
function $(sel){ return document.querySelector(sel); }

// Odkaz na HTML element s hrací deskou
const deskaEl = $("#board");

// Odkaz na element, kde se zobrazuje hod kostkou
const kostkaEl = $("#dice");

// Tlačítko pro hod kostkou (spustí tah)
const tlacitkoHod = $("#rollBtn");

// Tlačítko restartu hry
const tlacitkoRestart = $("#restartBtn");

// Text „Na tahu: …“
const infoTahuEl = $("#turnInfo");

// Elementy pro skóre hráčů
const skore1El = $("#score1");
const skore2El = $("#score2");

// Modál s otázkou (dialog)
const modalOtazka = $("#questionModal");

// Formulář uvnitř modálu s otázkou
const formularOtazka = $("#questionForm");

// Elementy modálu s otázkou, které JS doplňuje
const titulekOtazkyEl = $("#qTitle");
const metaKategorieEl = $("#qCategory");
const metaObtiznostEl = $("#qDifficulty");
const metaTypEl = $("#qType");
const textOtazkyEl = $("#qText");

// Sem se dynamicky vkládá odpověď (radio / input)
const oblastOdpovediEl = $("#qAnswerArea");

// Element pro zpětnou vazbu „Správně / Špatně“
const zpetnaVazbaEl = $("#feedback");

// Modál konce hry (dialog)
const modalKonec = $("#endModal");

// Text v modálu konce hry (kdo vyhrál / došly otázky)
const zpravaKonecEl = $("#endMessage");

// Tlačítko „Hrát znovu“ v koncovém modálu
const tlacitkoKonecRestart = $("#endRestartBtn");


// POMOCNÉ FUNKCE

/* Normalizace textu: malá písmena, bez diakritiky, bez mezer kolem */
function normalizuj(text){
  return String(text)                       // převede cokoliv na string
    .toLowerCase()                          // vše na malá písmena
    .normalize("NFD")                       // rozloží znaky (např. ě = e + diakritika)
    .replace(/\p{Diacritic}/gu, "")         // odstraní diakritiku
    .trim();                                // odstraní mezery na začátku a konci
}

/* Vykreslí skóre obou hráčů */
function vykresliSkore(){
  skore1El.textContent = HRACI[0].body;     // nastaví text skóre hráče 1
  skore2El.textContent = HRACI[1].body;     // nastaví text skóre hráče 2
}

/* Zapíše, kdo je na tahu */
function ukazKdoJeNaTahu(){
  infoTahuEl.textContent = "Na tahu: " + HRACI[NA_TAHU].jmeno; // text „Na tahu: Hráč X“
}

/* Postaví hrací desku (dlaždice) a figurky na start */
function postavDesku(){
  deskaEl.innerHTML = "";                   // vymaže obsah desky (pro restart/nové vykreslení)

  for(let i=0; i<POCET_POLI; i++){          // vytvoří POCET_POLI políček
    const d = document.createElement("div");// nové políčko
    d.className = "tile" + (i === CILOVE_POLICKO ? " goal" : ""); // poslední políčko dostane třídu goal
    d.dataset.index = i;                    // uloží index do data-index (pro snadný výběr)
    d.innerHTML = '<span class="spot">#' + (i+1) + '</span>'; // zobrazí číslo políčka (1..30)
    deskaEl.appendChild(d);                 // přidá políčko do desky
  }

  vykresliFigurky();                        // po vytvoření polí vykreslí figurky hráčů
}

/* Vrátí DOM prvku políčka */
function policko(index){
  // vyhledá div.tile s odpovídajícím data-index
  return deskaEl.querySelector('.tile[data-index="'+index+'"]');
}

/* Vykreslí figurky podle pozic hráčů */
function vykresliFigurky(){
  // nejdřív odstraní všechny existující figurky (aby se nevykreslovaly duplicitně)
  deskaEl.querySelectorAll(".piece").forEach(e => e.remove());

  // pro každého hráče přidá figurku na políčko odpovídající jeho pozici
  for(const hrac of HRACI){
    const host = policko(hrac.pozice);      // políčko, kde hráč stojí
    if(!host) continue;                     // bezpečnost: pokud neexistuje, přeskočí
    const f = document.createElement("div");// vytvoří figurku
    f.className = "piece " + hrac.css;      // CSS: piece + p1/p2 (barva hráče)
    host.appendChild(f);                    // vloží figurku do políčka
  }
}

  // PRÁCE S OTÁZKAMI

/* Načte otázky z questions.json */
async function nactiOtazky(){
  const odp = await fetch("questions.json"); // stáhne JSON se seznamem otázek
  OTAZKY = await odp.json();                 // převede JSON na JS pole objektů a uloží do OTAZKY
}

/* Vybere otázku: 1) správná obtížnost a ještě nepadla,
   jinak 2) libovolná, která ještě nepadla,
   jinak 3) null (došly otázky) */
function vyberOtazku(obtiznost){
  // filtruje otázky podle obtížnosti a toho, že ještě nebyly použité
  const vhodne = OTAZKY.filter(q => q.difficulty === obtiznost && !POUZITA_ID.has(q.id));

  if(vhodne.length > 0) {
    // náhodně vybere jednu z vhodných otázek
    return vhodne[Math.floor(Math.random()*vhodne.length)];
  }

  // pokud nejsou otázky přesné obtížnosti, vezme jakoukoliv nepoužitou
  const zbyvajici = OTAZKY.filter(q => !POUZITA_ID.has(q.id));

  if(zbyvajici.length > 0) {
    // náhodně vybere jednu ze zbylých
    return zbyvajici[Math.floor(Math.random()*zbyvajici.length)];
  }

  // pokud došly všechny otázky, vrátí null
  return null;
}

/* Sestaví vstup pro odpověď podle typu otázky */
function udelejVstup(ot){
  oblastOdpovediEl.innerHTML = "";          // smaže starý obsah odpovědí
  zpetnaVazbaEl.textContent = "";           // smaže starou zpětnou vazbu

  if(ot.type === "mcq"){
    // typ multiple choice: vytvoří seznam radio možností
    for(let i=0;i<ot.options.length;i++){
      const lbl = document.createElement("label"); // label pro hezčí kliknutí na celý řádek
      lbl.className = "option";                    // CSS styl možnosti
      lbl.innerHTML = '<input type="radio" name="mcq" value="'+i+'"> <span>'+ot.options[i]+'</span>';
      // input radio (name="mcq") + text možnosti
      oblastOdpovediEl.appendChild(lbl);           // přidá možnost do oblasti odpovědí
    }

  } else if(ot.type === "boolean"){
    // typ ANO/NE: vytvoří dvě radio možnosti (true/false)
    const ano = document.createElement("label");
    ano.className = "option";
    ano.innerHTML = '<input type="radio" name="bool" value="true"> <span>ANO</span>';

    const ne = document.createElement("label");
    ne.className = "option";
    ne.innerHTML = '<input type="radio" name="bool" value="false"> <span>NE</span>';

    oblastOdpovediEl.append(ano, ne);             // přidá obě možnosti do oblasti

  } else {
    // typ open: textová odpověď (input)
    const inp = document.createElement("input");
    inp.type = "text";                             // textové pole
    inp.name = "open";                             // jméno inputu (FormData ho pak přečte)
    inp.placeholder = "Napiš odpověď…";           // nápověda v poli
    oblastOdpovediEl.appendChild(inp);            // vloží input do modálu
  }
}

/* Vrátí true/false podle správnosti odpovědi */
function jeSpravne(ot, data){
  if(ot.type === "mcq"){
    const vybr = data.get("mcq");                 // vezme vybraný index jako string
    return vybr !== null && Number(vybr) === ot.answerIndex; // porovná s answerIndex v otázce
  }

  if(ot.type === "boolean"){
    const vybr = data.get("bool");                // "true" / "false"
    const spr = ot.answer ? "true" : "false";     // převede správnou odpověď na string
    return vybr === spr;                          // porovnání
  }

  // otevřená otázka:
  const text = normalizuj(data.get("open") || ""); // normalizuje zadaný text
  const povolene = (ot.acceptedAnswers || []).map(a => normalizuj(a)); // normalizuje povolené odpovědi
  return povolene.includes(text);                 // je odpověď v seznamu povolených?
}

/* Zobrazí otázku v modálu a po odeslání vrátí výsledek přes callback */
function zobrazOtazku(ot, po){
  titulekOtazkyEl.textContent = "Otázka z angličtiny"; // název modálu
  metaKategorieEl.textContent = ot.category || ot.group || "—"; // kategorie (preferuje category, pak group)
  metaObtiznostEl.textContent = "Obtížnost: " + ot.difficulty;  // obtížnost
  metaTypEl.textContent =
    ot.type === "mcq" ? "Výběr" : (ot.type === "boolean" ? "ANO/NE" : "Otevřená"); // lidský popis typu

  textOtazkyEl.textContent = ot.question; // nastaví text otázky
  udelejVstup(ot);                       // vytvoří odpovědní pole podle typu
  modalOtazka.showModal();               // otevře modální okno

  // funkce, která se zavolá při odeslání formuláře
  function priOdeslani(e){
    e.preventDefault();                  // zabrání „defaultnímu“ odeslání / zavření bez kontroly
    const data = new FormData(formularOtazka); // načte hodnoty z formuláře
    const ok = jeSpravne(ot, data);      // vyhodnotí správnost
    POUZITA_ID.add(ot.id);               // označí otázku jako použitou

    if(ok){
      // správně → body podle obtížnosti
      const body = BODY_ZA_OBTIZNOST * ot.difficulty; // 10 × difficulty
      HRACI[NA_TAHU].body += body;                    // přičte body hráči na tahu
      zpetnaVazbaEl.innerHTML = '<span class="correct">Správně! +'+body+' b.</span>'; // zelená zpráva
    }else{
      // špatně → ukáže správnou odpověď + penalizace
      let vys = "";

      if(ot.type === "mcq") {
        vys = "Správně: " + ot.options[ot.answerIndex]; // vypíše správnou možnost
      } else if(ot.type === "boolean") {
        vys = "Správně: " + (ot.answer ? "ANO" : "NE");  // vypíše ANO/NE
      } else if(ot.acceptedAnswers && ot.acceptedAnswers.length) {
        vys = "Možné odpovědi: " + ot.acceptedAnswers.join(", "); // vypíše seznam přijatelných odpovědí
      }

      HRACI[NA_TAHU].body -= 10; // penalizace -10 bodů
      zpetnaVazbaEl.innerHTML = '<span class="wrong">Špatně.</span> ' + vys; // červená zpráva + správná odpověď
    }

    vykresliSkore(); // aktualizuje skóre v UI

    // Po krátké pauze zavře modál a pokračuje ve hře
    setTimeout(function(){
      modalOtazka.close();                                  // zavře modál
      formularOtazka.removeEventListener("submit", priOdeslani); // odpojí handler (jistota)
      po(ok);                                               // zavolá callback a předá, zda to bylo správně
    }, 700); // 0,7 s na přečtení zpětné vazby
  }

  // Připojení event listeneru na submit (once: true zajistí jednorázové spuštění)
  formularOtazka.addEventListener("submit", priOdeslani, { once: true });
}

  // HERNÍ TAH

/* Provede jeden tah: hod → otázka → případný pohyb → střídání */
function udelejTah(){
  // Vygeneruje náhodné číslo 1–6
  const kroky = 1 + Math.floor(Math.random() * 6);
  // Zobrazí hod v UI
  kostkaEl.textContent = kroky;
  // Vybere otázku podle obtížnosti = kroky
  const ot = vyberOtazku(kroky);
  // Pokud došly otázky, ukončí hru a nabídne restart
  if(!ot){
    zpravaKonecEl.innerHTML = "Došly otázky. <br>Spusť hru znovu.";
    modalKonec.showModal();
    return;
  }

  // Zobrazí otázku; až hráč odpoví, callback dostane spravne=true/false
  zobrazOtazku(ot, function(spravne) {

    if (spravne) {
      // Pokud odpověď byla správně, hráč se posune
      const hrac = HRACI[NA_TAHU];

      // Posun o počet kroků, ale max do cíle (nepřeskočí konec)
      hrac.pozice = Math.min(CILOVE_POLICKO, hrac.pozice + kroky);

      // Aktualizace figurek na desce
      vykresliFigurky();

      // Kontrola, zda je hráč v cíli
      if (hrac.pozice >= CILOVE_POLICKO) {

        // Zjistí, jestli už někdo byl první v cíli
        const uzNekdoBylPrvni = HRACI.some(h => h.bylPrvniVCili);

        // Pokud ještě nikdo první nebyl, tento hráč dostane bonus
        if (!uzNekdoBylPrvni) {
          hrac.bylPrvniVCili = true;      // označí, že byl první v cíli
          hrac.body += BONUS_ZA_CIL;      // přičte bonus
          vykresliSkore();                // aktualizuje skóre
        }

        // Ukončí hru (vyhodnotí vítěze)
        ukonciHru();
        return; // konec tahu
      }
    }

    // Pokud odpověď nebyla správně, hráč se neposune → jen se střídá tah
    NA_TAHU = (NA_TAHU + 1) % HRACI.length; // přepne 0→1 nebo 1→0
    ukazKdoJeNaTahu();                       // aktualizuje text „Na tahu…“
  });
}

   //KONEC A RESTART

/* Zobrazí zprávu o vítězi/konec */
function ukonciHru(){
  const a = HRACI[0], b = HRACI[1]; // zkratky pro hráče

  let zprava = ""; // sem se složí výsledná zpráva

  // Porovnání bodů
  if (a.body > b.body) {
    zprava = `Vyhrává ${a.jmeno} (${a.body} : ${b.body}).`;
  } else if (b.body > a.body) {
    zprava = `Vyhrává ${b.jmeno} (${b.body} : ${a.body}).`;
  } else {
    // Pokud jsou body stejné, použije se rozstřel: kdo byl první v cíli
    if (a.bylPrvniVCili && !b.bylPrvniVCili)
      zprava = `Remíza na body, ale ${a.jmeno} byl první v cíli (+${BONUS_ZA_CIL}) – vyhrává.`;
    else if (b.bylPrvniVCili && !a.bylPrvniVCili)
      zprava = `Remíza na body, ale ${b.jmeno} byl první v cíli (+${BONUS_ZA_CIL}) – vyhrává.`;
    else
      zprava = "Remíza! 🎉"; // teoreticky, pokud nikdo nemá bylPrvniVCili (např. ukončeno jinak)
  }

  // Zapíše zprávu do koncového modálu
  zpravaKonecEl.textContent = zprava;

  // Otevře koncový modál
  modalKonec.showModal();
}

/* Nastaví hru do výchozího stavu */
function restartujHru(){
  // Reset stavu hráčů
  for(const h of HRACI){
    h.pozice = 0;           // zpět na start
    h.body = 0;             // nulové body
    h.bylPrvniVCili = false;// reset „první v cíli“
  }

  NA_TAHU = 0;              // začíná hráč 1
  POUZITA_ID.clear();       // vymaže seznam použitých otázek

  kostkaEl.textContent = "–"; // UI: kostka bez hodnoty

  vykresliSkore();          // UI: skóre na 0
  postavDesku();            // UI: vygeneruje desku + figurky na start
  ukazKdoJeNaTahu();        // UI: „Na tahu: Hráč 1“
}


// START APLIKACE

async function start(){
  await nactiOtazky();      // načte otázky z JSON
  restartujHru();           // připraví start hry

  // Klik na „Hodit kostkou“ spustí tah
  tlacitkoHod.addEventListener("click", udelejTah);

  // Klik na „Restart“ v horním panelu
  tlacitkoRestart.addEventListener("click", restartujHru);

  // Klik na „Hrát znovu“ v koncovém modálu: zavři modál + restart
  tlacitkoKonecRestart.addEventListener("click", function(){
    modalKonec.close();
    restartujHru();
  });
}

window.addEventListener("DOMContentLoaded", start);
