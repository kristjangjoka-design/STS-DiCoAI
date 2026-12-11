export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Metodo non consentito' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY non configurata su Vercel.' });
  }

  try {
    const {
      tipoDocumento = 'DICO',
      ambito = 'Elettrico (Lett. A/B)',
      testo = '',
      audioBase64 = '',
      mimeType = 'audio/webm',
      allegati = [],
      dataOggi = new Date().toISOString().slice(0, 10)
    } = req.body || {};

    const prompt = `Sei un perito tecnico abilitato esperto in impiantistica italiana (DM 37/08, norme CEI 64-8, UNI 7129, UNI 10435, DPR 74/2013).
Analizza il messaggio, l'eventuale audio e gli eventuali file allegati (immagini o PDF come targhette, quadri, schemi, libretti, visure o prove) forniti dal tecnico, poi compila una bozza strutturata per il seguente documento:
- Tipo documento richiesto: ${tipoDocumento} ("DICO" = Dichiarazione di Conformità DM 37/08, "DIRI" = Dichiarazione di Rispondenza art. 7 c. 6 DM 37/08 per impianti ante 27/03/2008, "LIBRETTO" = Libretto di Impianto / Rapporto di Controllo e Manutenzione)
- Ambito impiantistico: ${ambito}
- Data odierna: ${dataOggi}
- Note testuali del tecnico: "${testo}"
- Numero file allegati forniti: ${Array.isArray(allegati) ? allegati.length : 0}

Estrai tutti i dati utili trovati nei file (marche, modelli, potenze, matricole, indirizzi, dati committente, valori di misura, norme) e includi i riferimenti ai file rilevanti negli allegati obbligatori/consigliati se opportuno.

Restituisci ESCLUSIVAMENTE un oggetto JSON valido (senza markdown o testo aggiuntivo) con questa esatta struttura:
{
  "trascrizione": "trascrizione fedele di eventuale audio o sintesi dell'input e dei documenti letti",
  "committente": "nome/ragione sociale del committente",
  "cfPivaCommittente": "CF o P.IVA se menzionato, altrimenti stringa vuota",
  "indirizzoImpianto": "via, civico, CAP e comune dell'immobile dove si trova l'impianto",
  "destinazioneUso": "es. Civile abitazione, Ufficio, Attività commerciale, Industriale",
  "tipoIntervento": "per DICO: Nuovo impianto | Trasformazione | Ampliamento | Manutenzione straordinaria; per DIRI: Verifica rispondenza impianto ante 27/03/2008; per LIBRETTO: Primo avviamento | Manutenzione periodica | Controllo efficienza",
  "annoRealizzazionePresunto": "solo per DIRI (es. 2004), altrimenti stringa vuota",
  "lettereDM37": "es. A, B oppure C, D, E in base all'ambito",
  "normeApplicate": "norme tecniche pertinenti (es. CEI 64-8, UNI 7129, UNI EN 806, DPR 74/2013)",
  "descrizioneTecnica": "descrizione tecnica formale, chiara e professionale dell'impianto o dell'intervento eseguito",
  "materiali": [
    { "descrizione": "nome componente/materiale", "marcaModello": "marca/modello se citati o N.D.", "quantita": "es. 1 pz o 20 m", "conformita": "CE / IMQ / UNI" }
  ],
  "proveVerifiche": "elenco puntuale delle prove strumentali e verifiche eseguite con valori se citati (es. resistenza di terra, prova differenziali Idn 30mA, prova di tenuta impianto gas/idrico, analisi combustione)",
  "allegatiObbligatori": ["lista allegati pertinenti, es. Schema di impianto realizzato, Relazione tipologica materiali impiegati, Copia certificato riconoscimento requisiti tecnico-professionali, Rapporto prove strumentali"],
  "esito": "Conforme / Rispondente alle norme vigenti all'epoca di realizzazione / Idoneo al funzionamento",
  "dataDocumento": "${dataOggi}",
  "prossimaManutenzione": "data consigliata YYYY-MM-DD se pertinente per libretto, altrimenti stringa vuota",
  "notaTecnicaAI": "eventuale promemoria sintetico su dati mancanti o verifiche da fare prima della firma"
}`;

    const parts = [{ text: prompt }];

    if (audioBase64) {
      parts.push({
        inline_data: {
          mime_type: mimeType,
          data: audioBase64
        }
      });
    }

    if (Array.isArray(allegati)) {
      for (const file of allegati) {
        if (file?.base64 && file?.mimeType) {
          parts.push({
            inline_data: {
              mime_type: file.mimeType,
              data: file.base64
            }
          });
        }
      }
    }

   const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json'
          }
        })
      }
    );

    const geminiData = await geminiRes.json();
    if (!geminiRes.ok) {
      return res.status(500).json({ error: geminiData?.error?.message || 'Errore API Gemini' });
    }

    const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawText);
    return res.status(200).json(parsed);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Errore interno generazione certificato' });
  }
}
