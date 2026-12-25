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

## Aggiornamento 25 dicembre 2026: codice server-side pubblicato

Pubblicato il codice completo, senza segreti. Finché Salvatore non
inserisce le chiavi su Vercel, le nuove funzioni restano spente con
messaggio chiaro e l'app continua a funzionare come prima.

### Cosa è online

- `GET /api/cron/viabilita`: controllo server-side a inizio turno anche
  ad app chiusa. Protetto da `CRON_SECRET` (header
  `Authorization: Bearer ...` o `x-cron-secret`); senza segreto
  configurato o con segreto sbagliato rifiuta. Fuori finestra
  (-30/+60 minuti dall'inizio turno 08:00/14:00/20:00 Europe/Rome) o
  con squadra sotto le 2 persone: nessun avviso, risposta JSON chiara.
  In finestra riusa la stessa logica di `/api/viabilita` e pubblica in
  Bacheca con la stessa deduplica `[viabilita:<shift_id>:<id>]`,
  `actor_id` nullo (serve la service-role).
- `vercel.json` con 6 cron giornalieri (06, 07, 12, 13, 18, 19 UTC).
  Limite Hobby verificato il 25/12/2026 sulla documentazione Vercel:
  ogni cron gira al massimo una volta al giorno e può partire in
  qualsiasi momento entro l'ora programmata (orari sempre UTC, fino a
  100 cron per progetto). Con la doppia ora UTC per ciascun turno
  (ora legale/solare), almeno un richiamo cade sempre nella finestra
  -30/+60 minuti Europe/Rome, tutto l'anno, senza pagare. I richiami
  fuori finestra non fanno nulla. Alternativa futura: scheduler
  esterno gratuito che chiama la stessa route con lo stesso segreto.
- Email di gruppo ai volontari: pannello "Email ai volontari
  (amministratore)" nella scheda Account, visibile solo a chi è in
  `ADMIN_EMAILS`. Oggetto/testo predefiniti = prima mail (secondo
  equipaggio, Archivio PDF/firma, Viabilità). Pulsante "Anteprima
  destinatari" (conteggio iscritti con email confermata, nessun
  invio), "Vedi iscritti" (elenco solo admin), "Invia prova solo a me"
  (oggetto con prefisso [PROVA], destinatario = solo email admin della
  sessione verificata, conferma prima) e invio al gruppo solo dopo
  conferma esplicita. Una email per
  destinatario via API transazionale Brevo; blocco oltre 250 iscritti
  (limite Brevo gratuito 300/giorno).
- Link viabilità diretti (richiesta Salvatore 25/12/2026): "Autostrade:
  chiusure previste" (/it/previsioni), "Autostrade: traffico in tempo
  reale" (/it/infoviabilita/traffico-in-real-time), "Tempi di
  percorrenza Liguria"
  (/it/autostrade-per-genova/traffico-fasce-orarie-cantieri-liguria),
  "ANAS VAI: mappa traffico (cerca Aurelia/Arenzano)" (nessun
  deep-link per località trovato: mappa generica, etichetta onesta),
  "Waze: mappa e percorso per Arenzano" (waze.com/ul con coordinate,
  senza avvio navigazione). Telegram e 803.111 invariati.

### Passi guidati per Salvatore (uno alla volta, chiavi solo su Vercel)

1. **Service-role Supabase**: supabase.com → progetto turni-118 →
   Settings → API → copia la chiave `service_role`. Su vercel.com →
   progetto progetto-cri-arenzano → Settings → Environment Variables →
   aggiungi `SUPABASE_SERVICE_ROLE_KEY` con quel valore (Production).
   Mai in chat, mai nel codice.
2. **CRON_SECRET**: inventa/genera una stringa casuale lunga (almeno
   32 caratteri) e aggiungila su Vercel come `CRON_SECRET`. Vercel la
   manda da solo ai cron come `Authorization: Bearer ...`.
3. **Redeploy**: dopo aver aggiunto le variabili, su Vercel fai
   Redeploy dell'ultimo deployment (o aspetta il prossimo push), così
   le nuove env diventano attive. Da quel momento il controllo
   viabilità ad app chiusa è attivo.
4. **Brevo gratuito** (niente dominio, niente carta): brevo.com →
   registrati con la tua email; se chiede telefono e indirizzo
   dell'organizzazione, inseriscili (account da approvare, può
   richiedere qualche ora). Brevo assegna un mittente
   `@brevosend.com`: le email partono da lì, con footer "Sent with
   Brevo". Limite gratuito 300 email/giorno, ampiamente sopra i
   circa 40 volontari.
5. **Chiave Brevo**: in Brevo → Settings → SMTP & API → API Keys →
   crea una chiave e incollala SOLO su Vercel come `BREVO_API_KEY`.
   Aggiungi anche `EMAIL_FROM` = mittente brevosend assegnato,
   `EMAIL_FROM_NAME` = `Turni 118 Croce Rossa Arenzano`,
   `ADMIN_EMAILS` = la tua email di accesso all'app. Redeploy.
6. **Prova**: apri l'app → Account → pannello email → "Invia prova
   solo a me" e conferma: parte una sola email, con oggetto [PROVA],
   all'indirizzo admin loggato. Controlla posta in arrivo e spam,
   mittente e footer Brevo. Poi "Anteprima destinatari" per il
   conteggio e invio al gruppo con conferma.

Fallback se Brevo in registrazione imponesse un dominio: invio dalla
Gmail di Salvatore in copia nascosta (Ccn) a tutti gli iscritti, con
la lista estratta dal pannello amministratore; da valutare insieme,
non automatico.

Nessun segreto nel repo: solo variabili d'ambiente Vercel.
