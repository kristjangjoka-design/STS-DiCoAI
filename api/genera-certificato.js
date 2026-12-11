const DEFAULT_IMPRESA_STS = {
  denominazione: 'STS IMPIANTI DI GJOKA KRISTJAN',
  titolareResponsabileTecnico: 'GJOKA KRISTJAN',
  luogoDataNascita: 'nato a Shkoder (Albania) il 23/03/1990',
  codiceFiscale: 'GJKKST90C23Z100Y',
  partitaIva: '03776760120',
  rea: 'VA-378205',
  cciiaa: 'Camera di Commercio di VARESE',
  sedeLegale: 'Via Giuseppe Mazzini n. 42, 21057 Olgiate Olona (VA)',
  pec: 'gjokakristjan@pec.it',
  contatti: 'Tel/Cell: +39 3342842573 | Email: Info.stsimpianti@gmail.com',
  iscrizioneArtigiana: 'Iscritta all\'Albo Imprese Artigiane di VARESE (inizio attività/accertamento 18/06/2020; iscrizione 25/06/2020)',
  abilitazioniDM37: 'Lettere A, B, C, D, E, G (accertamento CCIAA Varese del 18/06/2020)',
  certificazioniExtra: 'Albo Gestori Ambientali MI/078034; Patentino F-Gas ajaeu/fgas/22/1293; Attestato FER 01/03/2024 - 28/02/2027',
  riferimentoVisura: 'Visura Ordinaria CCIAA Varese doc. n. L ZGORNNXD5DBL99LYXF del 15/06/2026'
};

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
      ambito = 'Elettrico (Lett. A)',
      numeroDocumento = '',
      testo = '',
      audioBase64 = '',
      mimeType = 'audio/webm',
      allegati = [],
      impresa = {},
      dataOggi = new Date().toISOString().slice(0, 10)
    } = req.body || {};

    const datiImpresa = { ...DEFAULT_IMPRESA_STS, ...(impresa || {}) };

    const prompt = `Sei un perito tecnico abilitato e progettista esperto in impiantistica italiana (D.M. 22 gennaio 2008 n. 37, norme CEI, UNI, CIG, DPR 74/2013).
Analizza il messaggio testuale, l'eventuale audio e tutti i file allegati (immagini o PDF come targhette, quadri elettrici, schemi, libretti, visure, rapporti di prova o documenti tecnici) forniti dal tecnico, poi compila una bozza COMPLETA, FORMALE e DETTAGLIATA (mai riassuntiva o telegrafica) per redigere un documento tecnico multipagina conforme allo standard professionale italiano.

Parametri richiesti:
- Tipo documento: ${tipoDocumento} ("DICO" = Dichiarazione di Conformità art. 7 D.M. 37/08; "DIRI" = Dichiarazione di Rispondenza art. 7 comma 6 D.M. 37/08 per impianti ante 27/03/2008; "LIBRETTO" = Libretto di Impianto / Rapporto di Controllo e Manutenzione)
- Numero documento (se indicato): "${numeroDocumento}"
- Ambito impiantistico: ${ambito}
- Data odierna: ${dataOggi}
- Note testuali del tecnico: "${testo}"
- Numero file allegati: ${Array.isArray(allegati) ? allegati.length : 0}

Dati impresa installatrice / dichiarante di riferimento (da valorizzare e richiamare coerentemente nelle sezioni del documento):
${JSON.stringify(datiImpresa, null, 2)}

Regole di compilazione:
1. Estrai ogni dato tecnico, normativo, dimensionale o anagrafico presente nei file allegati, nell'audio o nel testo (marche, modelli, matricole, potenze, sezioni cavi, protezioni, tubazioni, pressioni, portate, dati committente, indirizzi, valori misurati).
2. Non lasciare campi generici o scarni quando ci sono elementi tecnici ricavabili: redigi una descrizione tecnica approfondita articolata in più sottosezioni chiare, una tabella materiali completa con dimensionamento e norme di conformità, un elenco dettagliato delle verifiche/prove strumentali e gli allegati obbligatori/pertinenti (inclusi i riferimenti ai documenti/visura e all'Allegato A / schema tecnico quando applicabile).
3. Se mancano dati non deducibili dai file o dal testo, segnalali chiaramente in "notaTecnicaAI" e usa segnaposto espliciti come "[DA VERIFICARE / COMPILARE]" solo dove strettamente necessario.

Restituisci ESCLUSIVAMENTE un oggetto JSON valido (senza blocchi markdown \`\`\`json o testo extra) con questa esatta struttura:
{
  "titoloDocumento": "intestazione formale del documento (es. DICHIARAZIONE DI CONFORMITÀ DELL'IMPIANTO ALLA REGOLA DELL'ARTE - D.M. 37/08 ART. 7)",
  "numeroDocumento": "numero/anno documento (es. N. .../2026 o DA ASSEGNARE)",
  "dataDocumento": "${dataOggi}",
  "trascrizione": "trascrizione fedele dell'audio o sintesi completa di input e allegati analizzati",
  "datiImpresaDichiarante": {
    "denominazione": "${datiImpresa.denominazione}",
    "dichiaranteResponsabileTecnico": "${datiImpresa.titolareResponsabileTecnico} (${datiImpresa.luogoDataNascita}, C.F. ${datiImpresa.codiceFiscale})",
    "sedeLegale": "${datiImpresa.sedeLegale}",
    "partitaIvaCf": "P.IVA ${datiImpresa.partitaIva} - C.F. ${datiImpresa.codiceFiscale}",
    "reaRegistroImprese": "REA ${datiImpresa.rea} - ${datiImpresa.cciiaa}",
    "pecContatti": "PEC ${datiImpresa.pec} | ${datiImpresa.contatti}",
    "iscrizioneArtigiana": "${datiImpresa.iscrizioneArtigiana}",
    "abilitazioniDM37": "${datiImpresa.abilitazioniDM37}",
    "certificazioniQualifiche": "${datiImpresa.certificazioniExtra}"
  },
  "committente": "nome/cognome o ragione sociale del committente",
  "cfPivaCommittente": "CF o P.IVA se disponibile, altrimenti stringa vuota",
  "indirizzoCommittente": "indirizzo del committente se disponibile, altrimenti stringa vuota",
  "proprietarioImmobile": "nome/ragione sociale e indirizzo del proprietario dell'immobile",
  "indirizzoImpianto": "via, civico, scala, piano, interno, CAP, comune e provincia dell'impianto",
  "destinazioneUso": "es. Civile abitazione, Ufficio, Attività commerciale, Industriale",
  "tipoIntervento": "per DICO: Nuovo impianto | Trasformazione | Ampliamento | Manutenzione straordinaria; per DIRI: Verifica rispondenza impianto ante 27/03/2008; per LIBRETTO: Primo avviamento | Manutenzione periodica | Controllo efficienza",
  "tipoGas": "specificare tipo di gas se impianto gas, altrimenti 'Non applicabile'",
  "annoRealizzazionePresunto": "solo per DIRI (es. 2004), altrimenti stringa vuota",
  "lettereDM37": "lettere pertinenti D.M. 37/08 (es. A, B, C, D, E, G)",
  "riferimentoProgettoSchema": "indicazione su progetto art. 5 o schema di impianto realizzato art. 7 comma 2 e relative soglie/condizioni",
  "normeApplicate": "elenco completo delle norme tecniche e riferimenti normativi applicati",
  "descrizioneTecnica": "descrizione tecnica completa e articolata dell'impianto e dell'intervento (alimentazione, distribuzione, componenti, protezioni, sicurezza)",
  "sezioniTecnicheDettagliate": [
    {
      "titolo": "titolo sottosezione tecnica (es. 1. Alimentazione e Quadro Generale, 2. Distribuzione e Circuiti, 3. Messa a Terra e Sicurezza)",
      "contenuto": "descrizione tecnica dettagliata della sottosezione"
    }
  ],
  "materiali": [
    {
      "componente": "categoria o nome componente/materiale",
      "caratteristicheDimensionamento": "caratteristiche tecniche, sezioni/portate/potenze/marche/modelli",
      "conformitaNorme": "marcatura CE / IMQ / norme CEI o UNI applicabili"
    }
  ],
  "schemaAllegatoA": "descrizione strutturata dello schema di impianto realizzato / quadro / componenti principali per l'Allegato A o scheda tecnica",
  "proveVerifiche": "elenco dettagliato delle verifiche a vista, prove strumentali e controlli funzionali eseguiti con esiti e valori",
  "allegatiObbligatori": [
    "elenco dettagliato degli allegati obbligatori e pertinenti (inclusi visura/requisiti, schema impianto, relazione materiali, eventuali schede/rapporti)"
  ],
  "dichiarazioneResponsabilita": "formula completa di dichiarazione alla regola dell'arte / rispondenza e avvertenze ai sensi dell'art. 8 del D.M. 37/08",
  "esito": "Conforme / Rispondente alle norme vigenti all'epoca di realizzazione / Idoneo al funzionamento",
  "prossimaManutenzione": "data consigliata YYYY-MM-DD se pertinente per libretto/manutenzione, altrimenti stringa vuota",
  "notaTecnicaAI": "elenco puntuale di eventuali dati mancanti, incongruenze o verifiche da completare prima della firma"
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
            maxOutputTokens: 8192,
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
