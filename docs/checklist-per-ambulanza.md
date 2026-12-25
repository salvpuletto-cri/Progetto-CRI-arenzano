# Checklist per ambulanza (3091 / 3092 / 6096)

Indicazione di Salvatore (25 dicembre 2026): le checklist sono
leggermente diverse in base all'ambulanza. La lista verificata in
ambulanza il 21 dicembre 2026 è quella della **3091**. La prima volta
che Salvatore è in Croce Rossa verifichiamo le altre (3092 e 6096) e
predisponiamo la checklist personalizzata per ciascun mezzo.

## Stato attuale

- **3091**: checklist verificata (`CHECKLIST_3091` in `app/page.tsx`).
- **3092 e 6096**: provvisoriamente la stessa lista della 3091, con
  dicitura visibile in app durante la compilazione:
  «Checklist provvisoria uguale alla 3091: da verificare su questo mezzo».
  La struttura è già separata per mezzo, ma **nessuna differenza è stata
  inventata**: gli override sono vuoti finché Salvatore non verifica i
  mezzi in sede.
- La checklist mostrata segue l'ambulanza scelta dall'equipaggio
  (anche il secondo equipaggio con mezzo diverso). Se il mezzo cambia
  dopo aver iniziato: le voci comuni mantengono lo stato segnato, le
  voci non presenti sul nuovo mezzo non vengono chiuse e non
  ricompaiono in Archivio/PDF (filtro per mezzo della chiusura).
- Rimossi i vecchi `notOn` 94/99 del foglio cartaceo: non
  corrispondevano ai mezzi attuali e non vanno ricreate corrispondenze
  inventate.

## Come personalizzare un mezzo (quando Salvatore detta le differenze)

In `app/page.tsx`, oggetto `VEHICLE_CHECKLIST_OVERRIDES`: per ciascun
mezzo si possono indicare, per sezione (categoria):

- `remove`: voci della 3091 da togliere su quel mezzo;
- `add`: voci da aggiungere in fondo alla sezione;
- `rename`: rinominazioni voce vecchia → voce nuova (attenzione: la
  chiave salvata cambia, quindi una rinomina equivale a una voce nuova
  per le compilazioni già iniziate).

Esempio:

```ts
"3092": {
  remove: { "Panca": ["Telo portaferiti"] },
  add: { "Cabina guida": ["..."] },
  rename: { "DAE": { "N° 1 AMBU": "N° 2 AMBU" } },
},
```

Quando un mezzo è stato verificato in sede e personalizzato, toglierlo
da `PROVISIONAL_VEHICLES` così sparisce la dicitura «provvisoria».
Se invece le differenze sono tante da rendere scomodi gli override, si
può definire una lista completa separata per quel mezzo al posto degli
override, mantenendo `checklistForVehicle()` come unico punto di
accesso.

Dopo la modifica: `npm run typecheck`, `npm run build`, push su GitHub
e verifica online sul bundle pubblicato prima di dire che è attivo.
