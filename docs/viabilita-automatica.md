# Controllo viabilità automatico a inizio turno

Richiesta di Salvatore (22 dicembre 2026): a inizio turno (08:00, 14:00,
20:00) controllo viabilità vicino alla sede (A10 Arenzano–allacciamento
A26, Arenzano–Varazze; Aurelia SS1 zona Arenzano/Varazze/Cogoleto), solo
se nel turno ci sono almeno 2 persone segnate (altrimenti la squadra non
esce); se ci sono problemi (chiusure, code, incidenti), avviso in Bacheca
con qualcosa che richiami l'attenzione.

## Cosa funziona già (dal 22 dicembre 2026, senza segreti)

- Route server `GET /api/viabilita` (Vercel, nessuna chiave): legge le
  fonti pubbliche gratuite e restituisce solo i problemi rilevanti.
  - Canale Telegram pubblico "Autostrade per l'Italia - Liguria"
    (anteprima web `t.me/s/aspiMyWayLiguria`): ultimo bollettino orario
    INFOVIABILITÀ, sezione A10, righe che nominano Arenzano con
    chiusura/coda/incidente. Bollettini più vecchi di 100 minuti non
    generano avvisi.
  - ANAS VAI JSON (`stradeanas.it/anas_vai/getevents?single_data=EVENTI_ALL`):
    eventi SS1/Aurelia ad Arenzano/Varazze/Cogoleto con parole gravi.
    Nota: dal 22 dicembre 2026 questa fonte non risponde da alcuni IP
    (connessione chiusa/timeout); la route la segnala come
    "non raggiungibile" e non inventa nulla. Da ricontrollare dal vivo.
- Controllo automatico lato app: quando un volontario apre l'app da
  30 minuti prima a 60 minuti dopo l'inizio del turno di oggi, con
  squadra di almeno 2 persone, l'app chiama la route e, se ci sono
  problemi, pubblica in Bacheca un messaggio `⚠️ VIABILITÀ ...`
  (deduplicato per turno + problema tramite marcatore
  `[viabilita:<shift_id>:<id>]` nel messaggio) e mostra un banner rosso
  lampeggiante in alto per 3 ore. Se il volontario ha attivato le
  notifiche del browser (pulsante nella scheda Viabilità), parte anche
  una notifica del telefono.
- Scheda Viabilità: spiegazione, pulsante "Controlla ora" (prova manuale:
  mostra l'esito sempre; pubblica solo dentro la finestra di inizio
  turno e con almeno 2 persone), esito dell'ultimo controllo con ora,
  turno, numero squadra e stato delle fonti.

### Limite attuale

Il controllo parte solo se almeno un volontario apre l'app nella
finestra di inizio turno. Ad app chiusa per tutti, nessun controllo e
nessun avviso. Le notifiche sono quelle del browser del singolo
telefono (Notification API), non push vere ad app chiusa.

## Da configurare insieme a Salvatore (mercoledì 23 dicembre 2026, ore 11:00)

Per il controllo puntuale alle 08:00/14:00/20:00 anche ad app chiusa:

1. **Chiave service-role Supabase** (Dashboard Supabase → Settings → API):
   da inserire SOLO come variabile d'ambiente su Vercel
   (`SUPABASE_SERVICE_ROLE_KEY`), mai nel codice né in chat. Serve perché
   la policy RLS di `activity` consente insert solo con
   `actor_id = auth.uid()`; il controllo server-side deve poter leggere
   turni/iscrizioni e pubblicare in Bacheca senza un utente loggato.
   In alternativa valutare una policy dedicata per un utente "sistema".
2. **Vercel Cron**: `vercel.json` con tre cron (orari UTC da convertire:
   08:00/14:00/20:00 Europe/Rome = 07:00/13:00/19:00 UTC in inverno,
   06:00/12:00/18:00 UTC in estate; valutare un cron ogni 30 minuti con
   controllo dell'ora locale nella route per gestire l'ora legale).
   Route protetta da `CRON_SECRET` (env Vercel) che: trova il turno in
   finestra, conta gli iscritti (≥ 2), chiama la stessa logica di
   `/api/viabilita`, pubblica in Bacheca con la stessa deduplica.
   Nota piano gratuito Vercel: i cron Hobby hanno limiti di frequenza
   (verificare al momento della configurazione).
3. **Email di gruppo ai volontari (Resend)**: account Resend gratuito +
   dominio verificato (o mittente di prova per iniziare) e chiave
   `RESEND_API_KEY` in env Vercel. Serve sia per gli avvisi viabilità
   via email sia per annunciare gli aggiornamenti dell'app agli iscritti
   (richiesta di Salvatore del 22 dicembre 2026). Le email degli iscritti
   stanno in Supabase Auth: lato server si leggono con la service-role.
4. **Push vere (opzionale, dopo)**: Web Push con chiavi VAPID e tabella
   `push_subscriptions`; ogni volontario deve attivare le notifiche una
   volta dal proprio telefono (su iPhone serve l'app aggiunta alla
   schermata Home).

Nessun segreto va committato nel repo: solo variabili d'ambiente Vercel.
