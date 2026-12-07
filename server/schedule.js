// AI Village — Orari fissi per le rassegne degli agenti (es. meteo alle 8, 14, 20).

// Millisecondi che mancano alla prossima delle ore indicate (ora locale)
function msToNext(hours) {
  const now = new Date();
  const next = new Date(now);
  const hour = hours.find(h => h > now.getHours()) ?? hours[0];
  if (hour <= now.getHours()) next.setDate(next.getDate() + 1);
  next.setHours(hour, 0, 0, 0);
  return next - now;
}

// Esegue fn a ciascuna delle ore indicate, ogni giorno
function everyDayAt(hours, fn) {
  setTimeout(() => { fn(); everyDayAt(hours, fn); }, msToNext(hours));
}

module.exports = { msToNext, everyDayAt };
