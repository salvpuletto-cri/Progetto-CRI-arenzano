# Turni 118 Croce Rossa — versione online

Web app mobile per i volontari: turni di copertura sede / servizio 118,
iscrizione e cancellazione dai posti equipaggio, bacheca dei cambiamenti e
checklist ambulanza per ogni turno.

**Stack (tutto nei piani gratuiti):**
- **Vercel** — hosting dell'app (Next.js)
- **Supabase** — database Postgres + autenticazione utenti
- **Resend** — opzionale, solo per inviare le email di conferma/reset con un
  tuo dominio invece del mittente standard di Supabase

## Scelta sull'accesso (importante)

La richiesta iniziale era «cellulare + password». Supabase Auth con login
telefonico vero richiede un provider SMS a pagamento (Twilio & co.), quindi
per restare **gratis** l'app usa **email + password** per l'accesso, e il
**numero di cellulare sta nel profilo** (visibile agli altri volontari in
turno, utile per chiamarsi). Vantaggi: conferma registrazione e recupero
password via email, gratis e già pronti. Ogni volontario si registra da
solo con nome, cellulare, email, password e ruolo abituale.

## Guida passo passo

### 1. Crea il progetto Supabase (gratis)
1. Vai su https://supabase.com → **Start your project** → accedi (anche con Google).
2. **New project**: nome `turni-118`, scegli una password database (salvala),
   regione **West EU (Ireland)** o **Central EU (Frankfurt)**.
3. Aspetta che il progetto sia pronto (1–2 minuti).

### 2. Crea le tabelle
1. Nel progetto: **SQL Editor** → **New query**.
2. Apri il file `supabase/schema.sql` di questo progetto, copia **tutto** e incollalo.
3. Premi **Run**. Deve comparire "Success".
   Lo script crea tabelle, indici e regole di sicurezza (RLS): chi è
   autenticato legge turni/bacheca, ognuno iscrive/cancella solo se stesso,
   la checklist la compila chi è presente in sede.

### 3. Configura l'autenticazione
1. **Authentication → Sign In / Providers → Email**: lascia attivo.
2. **Confirm email**: consigliato **ON** (il volontario conferma dall'email
   prima di entrare). Se vuoi partire subito senza conferma, mettilo OFF:
   l'accesso sarà immediato, ma chiunque conosca il link può registrarsi.
3. **Authentication → URL Configuration**:
   - **Site URL**: l'indirizzo Vercel dell'app (lo avrai al punto 5,
     es. `https://turni-118.vercel.app`). Puoi metterlo anche dopo.
   - **Redirect URLs**: aggiungi `https://turni-118.vercel.app/**`
     (e `http://localhost:3000/**` se provi in locale).

### 4. (Opzionale) Resend per le email
Senza Resend le email partono dal mittente standard di Supabase: funziona,
ma il piano gratuito ha limiti bassi (pochi invii/ora) e a volte finiscono
in spam. Con Resend (gratis fino a 3.000 email/mese) è più affidabile.
Serve un **dominio tuo** da verificare; senza dominio, salta questo passo.
1. Account su https://resend.com → **API Keys** → crea una chiave.
2. **Domains** → aggiungi il dominio e copia i record DNS che ti mostra
   nel pannello del tuo registrar; aspetta la verifica.
3. In Supabase: **Authentication → Emails → SMTP Settings** → attiva
   **Custom SMTP** e inserisci:
   - Host: `smtp.resend.com` · Porta: `465` · Username: `resend`
   - Password: la API key di Resend
   - Sender email: `noreply@tuodominio.it` · Sender name: `Turni 118`

### 5. GitHub: repository e collaboratore
Il codice sta su GitHub, così Vercel si collega a Git e fa il **deploy
automatico a ogni push**.
1. Account su https://github.com → **New repository**: nome `turni-118`,
   visibilità **Private** consigliata. Non aggiungere README/licenza
   (il progetto li ha già).
2. Dalla cartella del progetto (repo locale già inizializzato con il primo
   commit) collega e pubblica:
   ```bash
   git remote add origin https://github.com/TUO-UTENTE/turni-118.git
   git branch -M main
   git push -u origin main
   ```
3. Invita il collaboratore: nel repository → **Settings → Collaborators →
   Add people** → cerca **`Lexy0825`** → **Add**. Gli arriverà un invito
   da accettare; da lì potrà fare commit e push sul progetto.

### 6. Pubblica su Vercel (gratis)
1. Account su https://vercel.com (accedi **con GitHub**, così il collegamento è immediato).
2. Vercel → **Add New → Project** → importa il repository `turni-118`.
   Framework rilevato automaticamente: **Next.js**. Non cambiare altro.
   Da ora ogni `git push` su `main` pubblica automaticamente la nuova versione.
3. Prima del deploy, in **Environment Variables** aggiungi:
   - `NEXT_PUBLIC_SUPABASE_URL` → Supabase **Project Settings → API → Project URL**
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` → stessa pagina, chiave **anon public**
     (è pubblica per design: la sicurezza è nelle regole RLS, non nella chiave)
4. **Deploy**. A fine pubblicazione Vercel ti dà il link
   (es. `https://turni-118.vercel.app`): è quello da mandare ai volontari.
5. Torna in Supabase (punto 3.3) e metti quel link come **Site URL** e
   nelle **Redirect URLs**, altrimenti conferma email e reset password
   rimandano all'indirizzo sbagliato.

### 7. Primo avvio
1. Apri il link, **Registrati** con i tuoi dati e conferma l'email.
2. Nella scheda **Turni**, premi **Genera 2 settimane** (o 4): crea i turni
   feriali serali 20:00–23:00 e festivi 08:00–14:00 / 14:00–20:00 /
   20:00–23:00. Rigenerare non crea doppioni.
3. Manda il link ai volontari: ognuno si registra da solo, si segna ai
   turni e compila la checklist. Iscrizioni, cancellazioni e mancanze
   compaiono in **Bacheca**.

## Sviluppo locale
```bash
cp .env.example .env.local   # poi inserisci URL e anon key veri
npm install
npm run dev                  # http://localhost:3000
npm run build                # verifica di produzione
```

## Limiti dei piani gratuiti da conoscere
- **Supabase free**: il progetto viene **messo in pausa dopo circa 1
  settimana senza attività** (si riattiva con un clic dalla dashboard, i
  dati restano). Con l'uso settimanale dei turni non dovrebbe succedere.
  Database 500 MB e 50.000 utenti attivi/mese: per ~40 volontari è più che
  sufficiente.
- **Email Supabase senza Resend**: limiti di invio bassi e mittente
  generico; per la registrazione di 40 persone in pochi giorni conviene
  Resend (o disattivare la conferma email all'inizio).
- **Vercel Hobby (free)**: pensato per uso personale/non commerciale;
  banda e build ampiamente sufficienti per questa app. Il link
  `*.vercel.app` è gratuito; un dominio personalizzato è opzionale.
- **Resend free**: 3.000 email/mese, 100/giorno, 1 dominio.

## Note
- Le notifiche sono **in-app** (Bacheca), non push sul telefono.
- Le voci della checklist sono in `app/page.tsx` (costante `CHECKLIST`):
  si adeguano facilmente quando arriva il vademecum ufficiale.
- Nessun segreto nel codice: non committare mai `.env.local` né la
  service-role key di Supabase (qui non serve).
