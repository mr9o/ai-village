// AI Village — Central Agenda & Orchestrator per TheGreatClock (Chief of Staff)
const fs = require('fs');
const path = require('path');
const google = require('../google');

// Senza Google configurato la scrittura è simulata in questo file (eventi + chiavi già scritte);
// "durate" tiene le durate date dall'utente per gli elementi che ne erano privi
const FILE_CALENDARIO = path.join(__dirname, '..', '..', 'data', 'calendario-villaggio.json');
const ORA_INIZIO = 9, ORA_FINE = 19, GIORNI = 7, PASSO = 15 * 60000;

function leggiCalendario() {
  try { return JSON.parse(fs.readFileSync(FILE_CALENDARIO, 'utf8')); } catch { return { chiavi: [], eventi: [], durate: {} }; }
}

// Primo intervallo libero di durataMin tra le 9 e le 19, da "ora" ai prossimi GIORNI giorni
function primoBuco(occupato, durataMin, ora) {
  const dur = durataMin * 60000;
  const limite = +ora + GIORNI * 86400000;
  let t = Math.ceil(+ora / PASSO) * PASSO;
  while (t < limite) {
    const apre = new Date(t).setHours(ORA_INIZIO, 0, 0, 0);
    const chiude = new Date(t).setHours(ORA_FINE, 0, 0, 0);
    if (t < apre) { t = apre; continue; }
    if (t + dur > chiude) { const d = new Date(apre); d.setDate(d.getDate() + 1); t = +d; continue; }
    const conflitto = occupato.find(o => t < o.fine && t + dur > o.inizio);
    if (!conflitto) return t;
    t = Math.ceil(conflitto.fine / PASSO) * PASSO;
  }
  return null;
}

// Appuntamenti all'ora fissata; risposte e compiti nei buchi liberi, per scadenza.
// Gli elementi senza durata restano da chiedere all'utente.
function pianifica({ appuntamenti = [], risposte = [], compiti = [], eventi = [], durate = {} }, giaScritti = new Set(), ora = new Date()) {
  const occupato = eventi.filter(e => !e.tuttoIlGiorno).map(e => ({ inizio: Date.parse(e.inizio), fine: Date.parse(e.fine) }));
  const nuovi = [], senzaDurata = [], nonCollocati = [];
  const aggiungi = (chiave, titolo, inizio, durataMin) => {
    const fine = inizio + durataMin * 60000;
    occupato.push({ inizio, fine });
    nuovi.push({ chiave, titolo, inizio: new Date(inizio).toISOString(), fine: new Date(fine).toISOString() });
  };
  const elementi = [
    ...appuntamenti.map(a => ({ ...a, chiave: `appuntamento:${a.id}` })),
    ...[...risposte.map(r => ({ ...r, chiave: `risposta:${r.id}` })), ...compiti.map(c => ({ ...c, chiave: `compito:${c.titolo}` }))]
      .sort((x, y) => (x.scadenza || '9999').localeCompare(y.scadenza || '9999'))
  ].filter(x => !giaScritti.has(x.chiave));
  for (const x of elementi) {
    const durataMin = x.durataMin || durate[x.chiave];
    if (!durataMin) { senzaDurata.push({ chiave: x.chiave, titolo: x.titolo }); continue; }
    if (x.inizio) { aggiungi(x.chiave, x.titolo, Date.parse(x.inizio), durataMin); continue; }
    const inizio = primoBuco(occupato, durataMin, ora);
    if (inizio === null) nonCollocati.push({ chiave: x.chiave, titolo: x.titolo });
    else aggiungi(x.chiave, x.titolo, inizio, durataMin);
  }
  return { nuovi, senzaDurata, nonCollocati };
}


class AgendaOrchestrator {
  // deleghe: funzione che restituisce le deleghe di Barnaby per TheGreatClock
  constructor(deleghe = () => []) {
    this.deleghe = deleghe;
    this.delegheFatte = new Set(); // in memoria, come lo stato degli altri obiettivi
    this.dailyGoals = [
      { id: 'goal_01', text: 'Confermare e preparare la call di allineamento contratto per giovedì ore 15:00', from: 'Barnaby il Postino (Email)', priority: 'ALTA', done: false },
      { id: 'goal_02', text: 'Verificare report spese mensili e approvare il bilancio di Silas Sterling', from: 'Silas Sterling (Finanze)', priority: 'MEDIA', done: false },
      { id: 'goal_03', text: 'Sessione di Deep Work pomeridiana: studio architetture multi-agente', from: 'Eleanor Vance (Ricerca)', priority: 'ALTA', done: false },
      { id: 'goal_04', text: 'Passeggiata di 30 min in finestra meteo favorevole (ore 13:00 - 14:00)', from: 'Caelum Breeze (Meteo)', priority: 'MEDIA', done: true },
      { id: 'goal_05', text: 'Revisione alert trading e posizioni protette', from: 'Cassian Vance (Trading)', priority: 'MEDIA', done: true },
      { id: 'goal_06', text: 'Briefing sulle novità AI settimanali di Nova Turing', from: 'Nova Turing (AI News)', priority: 'BASSA', done: false }
    ];
    this.senzaDurata = []; // elementi da pianificare di cui TheGreatClock chiede la durata
  }

  getAgenda() {
    const daBarnaby = this.deleghe().map(d => ({
      id: `delega_${d.id}`, text: d.compito || d.oggetto, from: 'Barnaby il Postino (Email)',
      priority: d.urgente ? 'ALTA' : 'MEDIA', done: this.delegheFatte.has(`delega_${d.id}`)
    }));
    const goals = [...this.dailyGoals, ...daBarnaby];
    const total = goals.length;
    const completed = goals.filter(g => g.done).length;
    const progress = Math.round((completed / total) * 100);

    return {
      totalGoals: total,
      completedGoals: completed,
      progressPercent: progress,
      goals,
      senzaDurata: this.senzaDurata,
      chiefMessage: `Agenda giornaliera al ${progress}% di completamento. I 6 Direttori stanno presidiando le rispettive aree operative.`
        + (this.senzaDurata.length ? ` Mi serve la durata di ${this.senzaDurata.length} attività per metterle in calendario.` : '')
    };
  }

  toggleGoal(goalId) {
    if (goalId.startsWith('delega_')) {
      if (!this.deleghe().some(d => `delega_${d.id}` === goalId)) return null;
      if (!this.delegheFatte.delete(goalId)) this.delegheFatte.add(goalId);
      return { id: goalId, done: this.delegheFatte.has(goalId) };
    }
    const g = this.dailyGoals.find(item => item.id === goalId);
    if (g) {
      g.done = !g.done;
      return g;
    }
    return null;
  }

  // Scrive la giornata nel calendario "Villaggio" (senza conferma); simulato se Google non è configurato
  async pianificaCalendario({ appuntamenti, risposte, compiti }) {
    const stato = leggiCalendario();
    stato.durate ||= {};
    const simulato = !google.configurato();
    const ora = new Date();
    const fino = new Date(+ora + GIORNI * 86400000).toISOString();
    let eventi = stato.eventi;
    if (!simulato) eventi = await google.listEvents(ora.toISOString(), fino);
    const esito = pianifica({ appuntamenti, risposte, compiti, eventi, durate: stato.durate }, new Set(stato.chiavi), ora);
    if (simulato) stato.eventi.push(...esito.nuovi);
    else await google.creaEventi(esito.nuovi);
    stato.chiavi.push(...esito.nuovi.map(e => e.chiave));
    fs.mkdirSync(path.dirname(FILE_CALENDARIO), { recursive: true });
    fs.writeFileSync(FILE_CALENDARIO, JSON.stringify(stato, null, 2));
    this.senzaDurata = esito.senzaDurata;
    return { simulato, ...esito };
  }

  // Durata (minuti) data dall'utente per un elemento rimasto senza; false se la chiave non è in attesa
  impostaDurata(chiave, durataMin) {
    if (!this.senzaDurata.some(x => x.chiave === chiave)) return false;
    const stato = leggiCalendario();
    stato.durate = { ...stato.durate, [chiave]: durataMin };
    fs.mkdirSync(path.dirname(FILE_CALENDARIO), { recursive: true });
    fs.writeFileSync(FILE_CALENDARIO, JSON.stringify(stato, null, 2));
    this.senzaDurata = this.senzaDurata.filter(x => x.chiave !== chiave);
    return true;
  }

  // Risposta in chat alla domanda sulle durate: tanti numeri (minuti, 5-480) quante le attività in attesa,
  // nello stesso ordine dell'elenco. Restituisce le attività impostate, o null se la risposta non torna.
  durateDaTesto(testo) {
    const numeri = (String(testo).match(/\d+/g) || []).map(Number);
    const attesa = [...this.senzaDurata];
    if (!attesa.length || numeri.length !== attesa.length || numeri.some(n => n < 5 || n > 480)) return null;
    attesa.forEach((x, i) => this.impostaDurata(x.chiave, numeri[i]));
    return attesa.map((x, i) => ({ titolo: x.titolo, durataMin: numeri[i] }));
  }

  addGoal(text, from = 'Diretto dall\'Utente', priority = 'ALTA') {
    const newGoal = {
      id: `goal_${Date.now()}`,
      text,
      from,
      priority,
      done: false
    };
    this.dailyGoals.push(newGoal);
    return newGoal;
  }
}

module.exports = { AgendaOrchestrator, pianifica };
