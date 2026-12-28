"use client";

import { useEffect } from "react";

// Schermata di recupero: un errore client (anche un vecchio bundle
// rimasto in cache nel browser in-app di WhatsApp dopo un aggiornamento)
// non deve lasciare il volontario davanti alla pagina bianca di Next.
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="wrap">
      <div className="card">
        <h2>Turni 118: qualcosa si è inceppato</h2>
        <p>
          Ricarica la pagina: se avevi appena toccato «Segnami» o
          «Cancellami», dopo la ricarica controlla il turno, perché
          l&apos;iscrizione o la cancellazione potrebbe essere già
          registrata.
        </p>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <button
            className="primary"
            style={{ width: "auto" }}
            onClick={() => window.location.reload()}
          >
            Ricarica la pagina
          </button>
          <button className="ghost" onClick={() => reset()}>
            Riprova senza ricaricare
          </button>
        </div>
      </div>
    </div>
  );
}
