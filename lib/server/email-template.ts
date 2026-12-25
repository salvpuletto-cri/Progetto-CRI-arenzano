// Impaginazione HTML delle email ai volontari (Brevo htmlContent).
// Il testo modificabile nel pannello amministratore resta la sorgente:
// qui viene convertito in modo sicuro (escape HTML, paragrafi, elenchi
// con righe «- Titolo: testo», link cliccabili) dentro un template
// email-safe (tabelle + CSS inline, leggibile su telefono).
// Il textContent inviato a Brevo resta identico al testo del pannello.

const APP_URL = "https://progetto-cri-arenzano.vercel.app";
const RED = "#d52b1e";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Link cliccabili su testo già escapato (gli URL non contengono caratteri
// escapati oltre a &amp; nelle query, che in href è corretto).
function linkify(escaped: string): string {
  return escaped.replace(
    /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]])/g,
    `<a href="$1" style="color:${RED};text-decoration:underline;">$1</a>`
  );
}

function inline(s: string): string {
  return linkify(escapeHtml(s));
}

// Voce elenco: «Titolo: resto» con titolo breve diventa grassetto.
function listItemHtml(content: string): string {
  const m = content.match(/^([^:]{2,60}):\s+(.+)$/s);
  const inner = m
    ? `<strong style="color:#1a1a1a;">${inline(m[1])}:</strong> ${inline(m[2])}`
    : inline(content);
  return `<li style="margin:0 0 12px 0;padding:0;line-height:1.55;">${inner}</li>`;
}

const buttonHtml = `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px auto 24px auto;">
  <tr>
    <td align="center" bgcolor="${RED}" style="border-radius:8px;">
      <a href="${APP_URL}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:8px;">Apri l'app Turni 118</a>
    </td>
  </tr>
</table>`;

function bodyHtml(text: string): string {
  const blocks = text.replace(/\r\n/g, "\n").split(/\n{2,}/);
  const out: string[] = [];
  let buttonInserted = false;

  for (const rawBlock of blocks) {
    const block = rawBlock.trim();
    if (!block) continue;
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);

    // Riga con il link dell'app: diventa il pulsante, senza duplicare l'URL.
    if (lines.length === 1 && lines[0].includes(APP_URL) && lines[0].replace(APP_URL, "").replace(/[:\s]/g, "").length <= 4) {
      out.push(buttonHtml);
      buttonInserted = true;
      continue;
    }

    if (lines.every((l) => l.startsWith("- "))) {
      out.push(
        `<ul style="margin:0 0 20px 0;padding:0 0 0 20px;font-family:Arial,Helvetica,sans-serif;font-size:16px;color:#333333;">${lines
          .map((l) => listItemHtml(l.slice(2).trim()))
          .join("")}</ul>`
      );
      continue;
    }

    // Paragrafo: righe singole (es. «Grazie,» / «Salvatore») con <br>.
    out.push(
      `<p style="margin:0 0 16px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:#333333;">${lines
        .map(inline)
        .join("<br>")}</p>`
    );
  }

  if (!buttonInserted) out.push(buttonHtml);
  return out.join("\n");
}

export function renderVolunteerEmailHtml(subject: string, text: string): string {
  const title = escapeHtml(subject.replace(/^\[PROVA\]\s*/i, ""));
  return `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f4f5;">
  <tr>
    <td align="center" style="padding:24px 12px;">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border-radius:12px;overflow:hidden;">
        <tr>
          <td style="background-color:${RED};padding:22px 28px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px 0;">
              <tr>
                <td bgcolor="#ffffff" style="border-radius:999px;padding:6px 14px;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:bold;letter-spacing:1px;color:${RED};">&#128241;&nbsp; EMAIL DELL'APP TURNI 118</td>
              </tr>
            </table>
            <div style="font-family:Arial,Helvetica,sans-serif;font-size:22px;font-weight:bold;color:#ffffff;line-height:1.3;">&#10010;&nbsp; Turni 118 Croce Rossa Arenzano</div>
            <div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#ffe3e0;margin-top:4px;">Aggiornamento dall'applicazione Turni 118 &middot; Novità e aggiornamenti per i volontari</div>
          </td>
        </tr>
        <tr>
          <td style="padding:28px;">
${bodyHtml(text)}
          </td>
        </tr>
        <tr>
          <td style="padding:16px 28px;border-top:1px solid #eeeeee;">
            <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#888888;text-align:center;">
              App Turni 118 Croce Rossa Arenzano &middot; <a href="${APP_URL}" style="color:#888888;">progetto-cri-arenzano.vercel.app</a><br>
              Ricevi questa email perché sei iscritto all'app dei turni.
            </div>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}
