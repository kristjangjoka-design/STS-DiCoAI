import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from 'firebase/auth';
import { getFirestore, collection, addDoc, query, onSnapshot, deleteDoc, doc, setDoc, getDoc } from 'firebase/firestore';
import {
  FileCheck2, Mic, Square, Send, LogOut, Trash2, FileDown,
  Building2, Sparkles, Plus, ShieldCheck, BookOpen, Paperclip, FileText, Image as ImageIcon, Save
} from 'lucide-react';

const firebaseConfig = {
  apiKey: "AIzaSyDivfOf1c_wG0MNxVxY0TzwtcLCZUQJBsg",
  authDomain: "aicantierists.firebaseapp.com",
  projectId: "aicantierists",
  storageBucket: "aicantierists.firebasestorage.app",
  messagingSenderId: "15280650841",
  appId: "1:15280650841:web:bdb97127629173d5b98f48"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const MAX_FILE_BYTES = 6 * 1024 * 1024;
const TIPI_CONSENTITI = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

const DEFAULT_IMPRESA = {
  ragioneSociale: 'STS IMPIANTI DI GJOKA KRISTJAN',
  pIva: '03776760120',
  codiceFiscale: 'GJKKST90C23Z100Y',
  sedeLegale: 'Via Giuseppe Mazzini n. 42, 21057 Olgiate Olona (VA)',
  telefonoEmail: 'Tel/Cell: +39 3342842573 | Email: Info.stsimpianti@gmail.com | PEC: gjokakristjan@pec.it',
  cciaaRea: 'REA VA-378205 - Camera di Commercio di VARESE (Impresa Artigiana iscr. 25/06/2020)',
  lettereAbilitate: 'A, B, C, D, E, G',
  responsabileTecnico: 'GJOKA KRISTJAN (nato a Shkoder, Albania, il 23/03/1990 - Accertamento CCIAA VA 18/06/2020)',
  certificazioniQualifiche: 'Albo Gestori Ambientali MI/078034 | Patentino F-Gas ajaeu/fgas/22/1293 | Attestato FER 01/03/2024 - 28/02/2027',
  riferimentoVisura: 'Visura Ordinaria CCIAA Varese doc. n. L ZGORNNXD5DBL99LYXF del 15/06/2026',
  qualificaDichiarante: "Titolare e Responsabile Tecnico abilitato ai sensi del D.M. 37/08 (Lettere A, B, C, D, E, G) con esperienza idonea anche per il rilascio di Di.Ri. ai sensi dell'art. 7 comma 6"
};

const TIPI_DOC = [
  { id: 'DICO', label: 'Di.Co. (DM 37/08)', desc: 'Nuovo impianto, trasformazione, ampliamento o manutenzione straordinaria', icon: FileCheck2 },
  { id: 'DIRI', label: 'Di.Ri. (Art. 7 c. 6)', desc: 'Impianto esistente ante 27/03/2008 privo di Di.Co. reperibile', icon: ShieldCheck },
  { id: 'LIBRETTO', label: 'Libretto / Collaudo', desc: 'Avviamento, consegna impianto o rapporto manutenzione periodica', icon: BookOpen }
];

const AMBITI = [
  'Elettrico (Lett. A)',
  'Elettronico / Antenne / Automazioni (Lett. B)',
  'Termico / Climatizzazione (Lett. C)',
  'Idrosanitario (Lett. D)',
  'Gas (Lett. E)',
  'Antincendio (Lett. G)'
];

function getOggiIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formattaDataIt(iso) {
  if (!iso || typeof iso !== 'string') return '';
  const p = iso.split('-');
  return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
}

function formattaDimensione(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || '').split(',')[1] || '');
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function sanitizePdf(str) {
  const map = {
    'à': '\xE0', 'á': '\xE1', 'â': '\xE2', 'ä': '\xE4',
    'è': '\xE8', 'é': '\xE9', 'ê': '\xEA', 'ë': '\xEB',
    'ì': '\xEC', 'í': '\xED', 'î': '\xEE', 'ï': '\xEF',
    'ò': '\xF2', 'ó': '\xF3', 'ô': '\xF4', 'ö': '\xF6',
    'ù': '\xF9', 'ú': '\xFA', 'û': '\xFB', 'ü': '\xFC',
    'À': '\xC0', 'Á': '\xC1', 'Â': '\xC2', 'Ä': '\xC4',
    'È': '\xC8', 'É': '\xC9', 'Ê': '\xCA', 'Ë': '\xCB',
    'Ì': '\xCC', 'Í': '\xCD', 'Î': '\xCE', 'Ï': '\xCF',
    'Ò': '\xD2', 'Ó': '\xD3', 'Ô': '\xD4', 'Ö': '\xD6',
    'Ù': '\xD9', 'Ú': '\xDA', 'Û': '\xDB', 'Ü': '\xDC',
    '°': '\xB0', '§': '\xA7', '€': '\x80', '£': '\xA3',
    '±': '\xB1', '×': '\xD7', '÷': '\xF7'
  };

  return String(str || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\[DA VERIFICARE[^\]]*\]/gi, 'Da indicare')
    .replace(/[^\x20-\x7E]/g, (ch) => {
      if (map[ch]) return map[ch];
      const code = ch.charCodeAt(0);
      if (code >= 160 && code <= 255) return String.fromCharCode(code);
      return ' ';
    })
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapLines(text, maxChars) {
  const paragraphs = String(text || '-').split('\n');
  const out = [];
  for (const par of paragraphs) {
    const words = par.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      out.push('');
      continue;
    }
    let line = '';
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (next.length <= maxChars) {
        line = next;
      } else {
        if (line) out.push(line);
        if (w.length > maxChars) {
          for (let i = 0; i < w.length; i += maxChars) {
            out.push(w.slice(i, i + maxChars));
          }
          line = '';
        } else {
          line = w;
        }
      }
    }
    if (line) out.push(line);
  }
  return out.length ? out : ['-'];
}

function generaPdfCertificato(cert, impresa) {
  const W = 595;
  const H = 842;
  const M = 42;
  const CONTENT_W = W - M * 2;
  const TOP_Y = H - 42;
  const BOTTOM_LIMIT = 68;

  let y = TOP_Y;
  const pages = [];
  let ops = [];

  const imp = { ...DEFAULT_IMPRESA, ...(impresa || {}) };

  const titoloDoc =
    cert.titoloDocumento ||
    (cert.tipoDocumento === 'DIRI'
      ? "DICHIARAZIONE DI RISPONDENZA DELL'IMPIANTO (Art. 7, comma 6, D.M. 37/2008)"
      : cert.tipoDocumento === 'LIBRETTO'
      ? "LIBRETTO DI IMPIANTO / RAPPORTO TECNICO DI CONTROLLO E COLLAUDO"
      : "DICHIARAZIONE DI CONFORMITA' DELL'IMPIANTO ALLA REGOLA DELL'ARTE (D.M. 37/2008)");

  const addPage = () => {
    if (ops.length > 0) pages.push(ops.join('\n'));
    ops = [];
    y = TOP_Y;
  };

  const ensureSpace = (needed) => {
    if (y - needed < BOTTOM_LIMIT) addPage();
  };

  const drawText = (txt, size = 9.2, bold = false, indent = 0, lineGap = 5) => {
    const usableW = CONTENT_W - indent;
    const approxCharW = bold ? size * 0.49 : size * 0.46;
    const maxChars = Math.max(24, Math.floor(usableW / approxCharW));
    const lines = wrapLines(txt, maxChars);

    for (const line of lines) {
      ensureSpace(size + lineGap + 2);
      ops.push(`BT ${bold ? '/F2' : '/F1'} ${size} Tf ${M + indent} ${y.toFixed(1)} Td (${sanitizePdf(line)}) Tj ET`);
      y -= size + lineGap;
    }
  };

  const drawSection = (title) => {
    ensureSpace(36);
    y -= 12;
    ops.push(`0.06 0.09 0.16 rg ${M} ${(y - 15).toFixed(1)} ${CONTENT_W} 21 re f`);
    ops.push(`0.06 0.72 0.50 rg ${M} ${(y - 15).toFixed(1)} 4 21 re f`);
    ops.push(`1 1 1 rg BT /F2 9.5 Tf ${M + 11} ${(y - 9).toFixed(1)} Td (${sanitizePdf(title)}) Tj ET 0 0 0 rg`);
    y -= 28;
  };

  const drawMaterialTable = (mats) => {
    if (!Array.isArray(mats) || mats.length === 0) {
      drawText('Nessun materiale o componente specifico elencato.', 9.2, false, 0, 5);
      y -= 4;
      return;
    }

    const col1W = Math.floor(CONTENT_W * 0.25);
    const col2W = Math.floor(CONTENT_W * 0.46);
    const col3W = CONTENT_W - col1W - col2W;
    const rowPad = 7;
    const fontSize = 8.5;
    const lineH = 12.5;

    const drawTableHeader = () => {
      ensureSpace(28);
      ops.push(`0.94 0.96 0.95 rg ${M} ${(y - 17).toFixed(1)} ${CONTENT_W} 21 re f`);
      ops.push(`0.72 0.77 0.82 RG 0.6 w ${M} ${(y - 17).toFixed(1)} ${CONTENT_W} 21 re S 0 0 0 rg`);
      ops.push(`BT /F2 8.6 Tf ${M + 6} ${(y - 11).toFixed(1)} Td (Componente / Materiale) Tj ET`);
      ops.push(`BT /F2 8.6 Tf ${M + col1W + 6} ${(y - 11).toFixed(1)} Td (Caratteristiche / Dimensionamento) Tj ET`);
      ops.push(`BT /F2 8.6 Tf ${M + col1W + col2W + 6} ${(y - 11).toFixed(1)} Td (Conformita / Norme) Tj ET`);
      y -= 21;
    };

    drawTableHeader();

    for (const m of mats) {
      const c1 = m.componente || m.descrizione || '-';
      const c2Parts = [
        m.caratteristicheDimensionamento || '',
        m.marcaModello && m.marcaModello !== 'N.D.' ? `Marca/Mod.: ${m.marcaModello}` : '',
        m.quantita ? `Q.ta: ${m.quantita}` : ''
      ].filter(Boolean);
      const c2 = c2Parts.length ? c2Parts.join(' | ') : '-';
      const c3 = m.conformitaNorme || m.conformita || 'CE';

      const l1 = wrapLines(c1, Math.max(12, Math.floor((col1W - 12) / (fontSize * 0.48))));
      const l2 = wrapLines(c2, Math.max(18, Math.floor((col2W - 12) / (fontSize * 0.48))));
      const l3 = wrapLines(c3, Math.max(12, Math.floor((col3W - 12) / (fontSize * 0.48))));

      const maxRows = Math.max(l1.length, l2.length, l3.length);
      const rowH = maxRows * lineH + rowPad * 2;

      if (y - rowH < BOTTOM_LIMIT) {
        addPage();
        drawTableHeader();
      }

      const topRowY = y;
      const botRowY = y - rowH;

      ops.push(`0.80 0.84 0.88 RG 0.5 w`);
      ops.push(`${M} ${botRowY.toFixed(1)} m ${M + CONTENT_W} ${botRowY.toFixed(1)} l S`);
      ops.push(`${M} ${botRowY.toFixed(1)} m ${M} ${topRowY.toFixed(1)} l S`);
      ops.push(`${M + col1W} ${botRowY.toFixed(1)} m ${M + col1W} ${topRowY.toFixed(1)} l S`);
      ops.push(`${M + col1W + col2W} ${botRowY.toFixed(1)} m ${M + col1W + col2W} ${topRowY.toFixed(1)} l S`);
      ops.push(`${M + CONTENT_W} ${botRowY.toFixed(1)} m ${M + CONTENT_W} ${topRowY.toFixed(1)} l S`);
      ops.push('0 0 0 rg');

      l1.forEach((line, idx) => {
        const ly = topRowY - rowPad - 9 - idx * lineH;
        ops.push(`BT /F2 ${fontSize} Tf ${M + 6} ${ly.toFixed(1)} Td (${sanitizePdf(line)}) Tj ET`);
      });
      l2.forEach((line, idx) => {
        const ly = topRowY - rowPad - 9 - idx * lineH;
        ops.push(`BT /F1 ${fontSize} Tf ${M + col1W + 6} ${ly.toFixed(1)} Td (${sanitizePdf(line)}) Tj ET`);
      });
      l3.forEach((line, idx) => {
        const ly = topRowY - rowPad - 9 - idx * lineH;
        ops.push(`BT /F1 ${fontSize} Tf ${M + col1W + col2W + 6} ${ly.toFixed(1)} Td (${sanitizePdf(line)}) Tj ET`);
      });

      y = botRowY;
    }
    y -= 10;
  };

  ops.push(`0.06 0.09 0.16 rg ${M} ${(y - 54).toFixed(1)} ${CONTENT_W} 54 re f`);
  ops.push(`0.06 0.72 0.50 rg ${M} ${(y - 54).toFixed(1)} ${CONTENT_W} 3 re f`);
  ops.push(`1 1 1 rg BT /F2 12.5 Tf ${M + 12} ${(y - 16).toFixed(1)} Td (${sanitizePdf(imp.ragioneSociale)}) Tj ET`);
  ops.push(`0.85 0.90 0.95 rg BT /F1 8.6 Tf ${M + 12} ${(y - 30).toFixed(1)} Td (${sanitizePdf(`${imp.sedeLegale}  |  P.IVA ${imp.pIva}  |  ${imp.cciaaRea}`)}) Tj ET`);
  ops.push(`0.52 0.94 0.78 rg BT /F1 8.2 Tf ${M + 12} ${(y - 43).toFixed(1)} Td (${sanitizePdf(`${imp.telefonoEmail}  |  Prot.: ${cert.protocollo || '-'}  |  Data: ${formattaDataIt(cert.dataDocumento)}`)}) Tj ET`);
  ops.push('0 0 0 rg');
  y -= 68;

  ops.push(`0.97 0.98 0.99 rg ${M} ${(y - 34).toFixed(1)} ${CONTENT_W} 38 re f`);
  ops.push(`0.82 0.86 0.90 RG 0.6 w ${M} ${(y - 34).toFixed(1)} ${CONTENT_W} 38 re S 0 0 0 rg`);
  const savedY = y;
  y -= 13;
  drawText(titoloDoc, 10.5, true, 10, 3);
  drawText(`Ambito impiantistico: ${cert.ambito || '-'}   •   Lettere D.M. 37/08: ${cert.lettereDM37 || imp.lettereAbilitate || '-'}`, 8.5, false, 10, 2);
  y = Math.min(y, savedY - 44);

  drawSection("1. DATI DELL'IMPRESA INSTALLATRICE E DEL DICHIARANTE");
  const impRef = cert.datiImpresaDichiarante || {};
  drawText(`Denominazione: ${impRef.denominazione || imp.ragioneSociale}`, 9.2, true, 2, 5);
  drawText(`Titolare / Responsabile Tecnico: ${impRef.dichiaranteResponsabileTecnico || imp.responsabileTecnico}`, 9.2, true, 2, 5);
  drawText(`Sede Legale: ${impRef.sedeLegale || imp.sedeLegale}`, 9, false, 2, 5);
  drawText(`P.IVA / C.F.: ${impRef.partitaIvaCf || `P.IVA ${imp.pIva} - C.F. ${imp.codiceFiscale || '-'}`}`, 9, false, 2, 5);
  drawText(`Registro Imprese / REA: ${impRef.reaRegistroImprese || imp.cciaaRea}`, 9, false, 2, 5);
  drawText(`Recapiti e PEC: ${impRef.pecContatti || imp.telefonoEmail}`, 9, false, 2, 5);
  drawText(`Albo Artigiani / Requisiti: ${impRef.iscrizioneArtigiana || imp.cciaaRea}`, 9, false, 2, 5);
  drawText(`Abilitazioni D.M. 37/08: ${impRef.abilitazioniDM37 || `Lettere ${cert.lettereDM37 || imp.lettereAbilitate}`}`, 9, false, 2, 5);
  drawText(`Altre qualifiche / certificazioni: ${impRef.certificazioniQualifiche || imp.certificazioniQualifiche}`, 8.8, false, 2, 6);
  if (cert.tipoDocumento === 'DIRI') {
    drawText(`Requisiti art. 7 c. 6 D.M. 37/08: ${imp.qualificaDichiarante}`, 8.8, false, 2, 6);
  }

  drawSection("2. COMMITTENTE, PROPRIETARIO, UBICAZIONE E TIPOLOGIA INTERVENTO");
  drawText(
    `Committente: ${cert.committente || 'Da indicare'}${cert.cfPivaCommittente ? `  (C.F./P.IVA: ${cert.cfPivaCommittente})` : ''}`,
    9.2,
    true,
    2,
    5
  );
  if (cert.indirizzoCommittente) {
    drawText(`Indirizzo Committente: ${cert.indirizzoCommittente}`, 9, false, 2, 5);
  }
  if (cert.proprietarioImmobile) {
    drawText(`Proprietario dell'immobile: ${cert.proprietarioImmobile}`, 9, false, 2, 5);
  }
  drawText(`Ubicazione impianto: ${cert.indirizzoImpianto || 'Da indicare'}`, 9.2, true, 2, 5);
  drawText(`Destinazione d'uso: ${cert.destinazioneUso || '-'}   •   Tipologia intervento: ${cert.tipoIntervento || '-'}`, 9, false, 2, 5);
  if (cert.tipoGas && cert.tipoGas !== 'Non applicabile') {
    drawText(`Tipo di gas distribuito: ${cert.tipoGas}`, 9, true, 2, 5);
  }
  if (cert.tipoDocumento === 'DIRI' && cert.annoRealizzazionePresunto) {
    drawText(`Anno presunto di realizzazione: ${cert.annoRealizzazionePresunto} (antecedente al 27/03/2008)`, 9, true, 2, 5);
  }
  if (cert.tipoDocumento === 'LIBRETTO' && cert.prossimaManutenzione) {
    drawText(`Prossima manutenzione / verifica programmata: ${formattaDataIt(cert.prossimaManutenzione)}`, 9, true, 2, 5);
  }

  drawSection("3. CONFORMITA' ALLA REGOLA DELL'ARTE, PROGETTO E NORME TECNICHE");
  if (cert.riferimentoProgettoSchema) {
    drawText(`Progetto / Schema d'impianto (artt. 5 e 7 D.M. 37/08): ${cert.riferimentoProgettoSchema}`, 9, false, 2, 5);
  }
  drawText(`Norme tecniche applicate: ${cert.normeApplicate || '-'}`, 9, true, 2, 6);
  drawText(
    cert.dichiarazioneResponsabilita ||
      "L'impianto e' stato realizzato e verificato a regola d'arte nel rispetto del D.M. 22 gennaio 2008 n. 37 e delle norme tecniche applicabili, utilizzando componenti conformi alle normative vigenti.",
    9,
    false,
    2,
    6
  );

  drawSection("4. DESCRIZIONE TECNICA DELL'IMPIANTO E DELL'INTERVENTO");
  drawText(cert.descrizioneTecnica || '-', 9.2, false, 2, 5);

  const sottosezioni = Array.isArray(cert.sezioniTecnicheDettagliate) ? cert.sezioniTecnicheDettagliate : [];
  if (sottosezioni.length > 0) {
    y -= 6;
    for (const sez of sottosezioni) {
      if (sez?.titolo) drawText(sez.titolo, 9.2, true, 6, 4);
      if (sez?.contenuto) drawText(sez.contenuto, 9, false, 10, 5);
      y -= 4;
    }
  }

  drawSection("5. RELAZIONE TIPOLOGICA DEI MATERIALI E COMPONENTI");
  drawMaterialTable(cert.materiali);

  if (cert.schemaAllegatoA) {
    drawSection("6. SCHEMA DI IMPIANTO REALIZZATO / ALLEGATO TECNICO");
    drawText(cert.schemaAllegatoA, 9, false, 2, 5);
  }

  drawSection("7. VERIFICHE, PROVE STRUMENTALI ED ESITO");
  drawText(cert.proveVerifiche || '-', 9, false, 2, 5);
  y -= 4;
  drawText(`ESITO FINALE: ${cert.esito || 'Conforme'}`, 9.8, true, 2, 6);

  drawSection("8. ALLEGATI OBBLIGATORI E DOCUMENTAZIONE A CORREDO");
  const allegati = Array.isArray(cert.allegatiObbligatori) ? cert.allegatiObbligatori : [];
  if (allegati.length === 0) {
    drawText(`[X] ${imp.riferimentoVisura || 'Certificato / Visura requisiti tecnico-professionali'}`, 9, false, 2, 5);
    drawText("[X] Schema di impianto realizzato / Relazione tipologica dei materiali impiegati", 9, false, 2, 5);
  } else {
    allegati.forEach((al) => drawText(`[X] ${al}`, 9, false, 2, 5));
  }

  const fileFascicolo = (Array.isArray(cert.fileCaricati) ? cert.fileCaricati : []).filter((f) => f.daAllegare !== false);
  if (fileFascicolo.length > 0) {
    y -= 4;
    drawText('File caricati da unire al fascicolo:', 9, true, 2, 4);
    fileFascicolo.forEach((f) => {
      drawText(`- ${f.nome} (${formattaDimensione(f.size)})`, 8.8, false, 10, 4);
    });
  }

  drawSection("9. AVVERTENZE (ART. 8 D.M. 37/08) E SOTTOSCRIZIONE");
  drawText(
    "Ai sensi dell'art. 8 del D.M. 37/08, il committente e' tenuto ad affidare i lavori di installazione, trasformazione, ampliamento e manutenzione straordinaria ad imprese abilitate e a conservare la documentazione adottando le misure necessarie a mantenere le condizioni di sicurezza dell'impianto.",
    8.6,
    false,
    2,
    5
  );

  ensureSpace(98);
  y -= 14;
  drawText(`Luogo e data: Olgiate Olona (VA), ${formattaDataIt(cert.dataDocumento)}`, 9.2, true, 2, 8);
  y -= 18;

  ops.push(`BT /F2 9 Tf ${M + 2} ${y.toFixed(1)} Td (Il Committente per ricevuta) Tj ET`);
  ops.push(`BT /F2 9 Tf ${(M + CONTENT_W * 0.52).toFixed(1)} ${y.toFixed(1)} Td (Timbro e Firma Il Dichiarante / Resp. Tecnico) Tj ET`);
  y -= 36;
  ops.push(`0.6 w ${M + 2} ${y.toFixed(1)} m ${(M + CONTENT_W * 0.44).toFixed(1)} ${y.toFixed(1)} l S`);
  ops.push(`${(M + CONTENT_W * 0.52).toFixed(1)} ${y.toFixed(1)} m ${(M + CONTENT_W).toFixed(1)} ${y.toFixed(1)} l S`);

  pages.push(ops.join('\n'));

  const totalPages = pages.length;
  const numberedPages = pages.map((stream, idx) => {
    const footer = [
      `0.75 0.79 0.84 RG 0.5 w ${M} 42 m ${M + CONTENT_W} 42 l S`,
      `0.42 0.46 0.52 rg`,
      `BT /F1 8 Tf ${M} 27 Td (${sanitizePdf(`${imp.ragioneSociale}  •  ${cert.protocollo || cert.tipoDocumento || 'DOC. TECNICO'}`)}) Tj ET`,
      `BT /F1 8 Tf ${(M + CONTENT_W - 78).toFixed(1)} 27 Td (${sanitizePdf(`Pagina ${idx + 1} di ${totalPages}`)}) Tj ET`,
      `0 0 0 rg`
    ].join('\n');
    return `${stream}\n${footer}`;
  });

  const objects = [];
  const addObj = (c) => {
    objects.push(c);
    return objects.length;
  };
  const catId = addObj('');
  const pagesId = addObj('');
  const f1 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  const pIds = numberedPages.map((stream) => {
    const cId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    return addObj(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${cId} 0 R >>`);
  });

  objects[catId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pIds.map((i) => `${i} 0 R`).join(' ')}] /Count ${pIds.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catId} 0 R >>\nstartxref\n${xref}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [tab, setTab] = useState('nuovo');
  const [tipoDocumento, setTipoDocumento] = useState('DICO');
  const [ambito, setAmbito] = useState(AMBITI[0]);
  const [inputMsg, setInputMsg] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState(null);
  const [fileAllegati, setFileAllegati] = useState([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState(null);

  const [certificati, setCertificati] = useState([]);
  const [filtroTipo, setFiltroTipo] = useState('TUTTI');
  const [impresa, setImpresa] = useState(DEFAULT_IMPRESA);
  const [savingImpresa, setSavingImpresa] = useState(false);
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoadingAuth(false);
    });
  }, []);

  useEffect(() => {
    if (!user) return;
    getDoc(doc(db, 'impostazioni', 'impresa')).then((snap) => {
      if (snap.exists()) {
        setImpresa({ ...DEFAULT_IMPRESA, ...snap.data() });
      }
    }).catch(() => {});

    const q = query(collection(db, 'certificati'));
    return onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => (b.dataCreazione || '').localeCompare(a.dataCreazione || ''));
      setCertificati(list);
    });
  }, [user]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch {
      setLoginError('Credenziali non valide.');
    }
  };

  const handleFileSelect = async (e) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = '';
    if (selected.length === 0) return;

    setErrMsg('');
    const nuovi = [];

    for (const f of selected) {
      if (!TIPI_CONSENTITI.includes(f.type)) {
        setErrMsg(`Formato non supportato per "${f.name}". Usa PDF, JPG, PNG o WebP.`);
        continue;
      }
      if (f.size > MAX_FILE_BYTES) {
        setErrMsg(`Il file "${f.name}" supera i 6 MB: riducilo o comprimilo prima di caricarlo.`);
        continue;
      }
      const base64 = await blobToBase64(f);
      nuovi.push({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        nome: f.name,
        mimeType: f.type,
        size: f.size,
        base64,
        usaPerAI: true,
        daAllegare: true
      });
    }

    if (nuovi.length > 0) {
      setFileAllegati((prev) => [...prev, ...nuovi]);
    }
  };

  const toggleFileFlag = (id, field) => {
    setFileAllegati((prev) =>
      prev.map((f) => (f.id === id ? { ...f, [field]: !f[field] } : f))
    );
  };

  const rimuoviFile = (id) => {
    setFileAllegati((prev) => prev.filter((f) => f.id !== id));
  };

  const toggleVoice = async () => {
    setErrMsg('');
    if (isRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setIsRecording(false);
      return;
    }

    try {
      setAudioBlob(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 0) setAudioBlob(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setErrMsg('Microfono non disponibile o permesso negato.');
    }
  };

  const generaBozza = async () => {
    setErrMsg('');
    setMsg('');
    const filePerAI = fileAllegati.filter((f) => f.usaPerAI);

    if (!audioBlob && !inputMsg.trim() && filePerAI.length === 0) {
      setErrMsg('Descrivi l’impianto a voce o per iscritto, oppure carica un PDF/immagine prima di generare la bozza.');
      return;
    }

    setAnalyzing(true);
    try {
      const payload = {
        tipoDocumento,
        ambito,
        testo: inputMsg.trim(),
        dataOggi: getOggiIso(),
        impresa,
        allegati: filePerAI.map((f) => ({
          nome: f.nome,
          mimeType: f.mimeType,
          base64: f.base64
        }))
      };
      if (audioBlob) {
        payload.audioBase64 = await blobToBase64(audioBlob);
        payload.mimeType = audioBlob.type || 'audio/webm';
      }

      const res = await fetch('/api/genera-certificato', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        setErrMsg(data.error || 'Errore nella generazione AI.');
        return;
      }

      const anno = new Date().getFullYear();
      const stessiAnno = certificati.filter(
        (c) => c.tipoDocumento === tipoDocumento && (c.protocollo || '').includes(`-${anno}-`)
      );
      const prog = String(stessiAnno.length + 1).padStart(3, '0');

      const metadatiFile = fileAllegati.map(({ nome, mimeType: mType, size, usaPerAI, daAllegare }) => ({
        nome,
        mimeType: mType,
        size,
        usaPerAI,
        daAllegare
      }));

      const materialiNormalizzati = Array.isArray(data.materiali)
        ? data.materiali.map((m) => ({
            componente: m.componente || m.descrizione || '',
            caratteristicheDimensionamento:
              m.caratteristicheDimensionamento ||
              [m.marcaModello, m.quantita].filter(Boolean).join(' - ') ||
              '',
            conformitaNorme: m.conformitaNorme || m.conformita || 'CE'
          }))
        : [];

      setDraft({
        protocollo: data.numeroDocumento && data.numeroDocumento !== 'DA ASSEGNARE'
          ? data.numeroDocumento
          : `${tipoDocumento}-${anno}-${prog}`,
        titoloDocumento: data.titoloDocumento || '',
        tipoDocumento,
        ambito,
        datiImpresaDichiarante: data.datiImpresaDichiarante || null,
        committente: data.committente || '',
        cfPivaCommittente: data.cfPivaCommittente || '',
        indirizzoCommittente: data.indirizzoCommittente || '',
        proprietarioImmobile: data.proprietarioImmobile || '',
        indirizzoImpianto: data.indirizzoImpianto || '',
        destinazioneUso: data.destinazioneUso || 'Civile abitazione',
        tipoIntervento: data.tipoIntervento || '',
        tipoGas: data.tipoGas || 'Non applicabile',
        annoRealizzazionePresunto: data.annoRealizzazionePresunto || '',
        lettereDM37: data.lettereDM37 || impresa.lettereAbilitate,
        riferimentoProgettoSchema: data.riferimentoProgettoSchema || '',
        normeApplicate: data.normeApplicate || '',
        descrizioneTecnica: data.descrizioneTecnica || '',
        sezioniTecnicheDettagliate: Array.isArray(data.sezioniTecnicheDettagliate)
          ? data.sezioniTecnicheDettagliate
          : [],
        materiali: materialiNormalizzati,
        schemaAllegatoA: data.schemaAllegatoA || '',
        proveVerifiche: data.proveVerifiche || '',
        allegatiObbligatori: Array.isArray(data.allegatiObbligatori) ? data.allegatiObbligatori : [],
        dichiarazioneResponsabilita: data.dichiarazioneResponsabilita || '',
        fileCaricati: metadatiFile,
        esito: data.esito || 'Conforme',
        dataDocumento: data.dataDocumento || getOggiIso(),
        prossimaManutenzione: data.prossimaManutenzione || '',
        notaTecnicaAI: data.notaTecnicaAI || ''
      });

      setInputMsg('');
      setAudioBlob(null);
      setFileAllegati([]);
    } catch {
      setErrMsg('Errore di rete durante la chiamata AI.');
    } finally {
      setAnalyzing(false);
    }
  };

  const aggiornaMateriale = (idx, field, value) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextMats = [...(prev.materiali || [])];
      nextMats[idx] = { ...nextMats[idx], [field]: value };
      return { ...prev, materiali: nextMats };
    });
  };

  const aggiungiMateriale = () => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        materiali: [
          ...(prev.materiali || []),
          { componente: '', caratteristicheDimensionamento: '', conformitaNorme: 'CE / IMQ' }
        ]
      };
    });
  };

  const rimuoviMateriale = (idx) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        materiali: (prev.materiali || []).filter((_, i) => i !== idx)
      };
    });
  };

  const salvaCertificato = async () => {
    if (!draft || saving) return;
    setSaving(true);
    setErrMsg('');
    try {
      await addDoc(collection(db, 'certificati'), {
        ...draft,
        autoreEmail: user.email,
        dataCreazione: new Date().toISOString()
      });
      setDraft(null);
      setTab('archivio');
      setMsg('Documento tecnico salvato in archivio.');
    } catch (e) {
      setErrMsg(`Errore salvataggio: ${e.message}`);
    } finally {
      setSaving(false);
    }
  };

  const eliminaCertificato = async (id) => {
    setErrMsg('');
    try {
      await deleteDoc(doc(db, 'certificati', id));
      setMsg("Documento eliminato dall'archivio.");
    } catch (e) {
      setErrMsg(`Errore eliminazione: ${e.message}`);
    }
  };

  const salvaImpresa = async (e) => {
    e.preventDefault();
    setSavingImpresa(true);
    setErrMsg('');
    setMsg('');
    try {
      await setDoc(doc(db, 'impostazioni', 'impresa'), impresa);
      setMsg('Dati impresa STS salvati: verranno usati su tutte le prossime Di.Co., Di.Ri. e Libretti.');
    } catch (e) {
      setErrMsg(`Errore salvataggio profilo impresa: ${e.message}`);
    } finally {
      setSavingImpresa(false);
    }
  };

  const scaricaPdf = (cert) => {
    const blob = generaPdfCertificato(cert, impresa);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(cert.protocollo || cert.tipoDocumento || 'documento').replace(/[^\w.-]+/g, '_')}-${(cert.committente || 'impianto').replace(/[^\w.-]+/g, '_')}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (loadingAuth) return <div className="min-h-screen flex items-center justify-center">Caricamento...</div>;

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <form onSubmit={handleLogin} className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full space-y-5">
          <div className="flex items-center gap-3">
            <img src="/logo.svg" alt="STS" className="w-11 h-11 rounded-xl border border-emerald-500/30" />
            <div>
              <h1 className="text-xl font-bold text-slate-900">STS CertificaAI</h1>
              <p className="text-xs text-slate-500">Di.Co. • Di.Ri. • Libretti Impianto</p>
            </div>
          </div>
          {loginError && <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg">{loginError}</div>}
          <input type="email" required placeholder="Email aziendale" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full p-3 border rounded-xl" />
          <input type="password" required placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full p-3 border rounded-xl" />
          <button type="submit" className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl">
            Accedi
          </button>
        </form>
      </div>
    );
  }

  const filtrati = filtroTipo === 'TUTTI' ? certificati : certificati.filter((c) => c.tipoDocumento === filtroTipo);

  return (
    <div className="min-h-screen flex flex-col max-w-5xl mx-auto bg-white shadow-sm">
      <header className="bg-slate-900 text-white p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img src="/logo.svg" alt="STS" className="w-10 h-10 rounded-lg border border-emerald-500/30" />
          <div>
            <h1 className="font-bold text-lg leading-tight">STS CertificaAI</h1>
            <p className="text-xs text-emerald-400">Di.Co. DM 37/08 • Di.Ri. Art. 7 c. 6 • Libretti Impianto</p>
          </div>
        </div>
        <button onClick={() => signOut(auth)} className="p-2 bg-slate-800 rounded-lg hover:bg-slate-700 text-sm flex items-center gap-1">
          <LogOut className="w-4 h-4" /> Esci
        </button>
      </header>

      <nav className="flex border-b bg-slate-100 text-sm font-medium">
        <button onClick={() => setTab('nuovo')} className={`flex-1 py-3 ${tab === 'nuovo' ? 'bg-white border-b-2 border-emerald-600 text-emerald-700' : 'text-slate-600'}`}>
          + Nuova Di.Co. / Di.Ri. / Libretto
        </button>
        <button onClick={() => setTab('archivio')} className={`flex-1 py-3 ${tab === 'archivio' ? 'bg-white border-b-2 border-emerald-600 text-emerald-700' : 'text-slate-600'}`}>
          Archivio ({certificati.length})
        </button>
        <button onClick={() => setTab('impresa')} className={`flex-1 py-3 flex items-center justify-center gap-1.5 ${tab === 'impresa' ? 'bg-white border-b-2 border-emerald-600 text-emerald-700' : 'text-slate-600'}`}>
          <Building2 className="w-4 h-4" /> Dati Impresa STS
        </button>
      </nav>

      <main className="flex-1 p-4 sm:p-6 space-y-5">
        {errMsg && <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-sm rounded-xl">{errMsg}</div>}
        {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm rounded-xl">{msg}</div>}

        {tab === 'nuovo' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {TIPI_DOC.map((t) => {
                const Icon = t.icon;
                const active = tipoDocumento === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTipoDocumento(t.id)}
                    className={`p-3.5 rounded-xl border-2 text-left transition ${
                      active ? 'border-emerald-600 bg-emerald-50/70' : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                      <Icon className={`w-4 h-4 ${active ? 'text-emerald-600' : 'text-slate-500'}`} />
                      {t.label}
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{t.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-2">
              {AMBITI.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setAmbito(a)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                    ambito === a ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>

            <div className="bg-slate-50 border rounded-2xl p-4 space-y-3">
              <p className="text-xs text-slate-600">
                Detta a voce o scrivi i dettagli, e carica eventuali <strong>PDF o foto</strong> (targhette, quadri, schemi, libretti, visure o prove) utili sia per la compilazione AI che da allegare al fascicolo.
              </p>

              <textarea
                rows={3}
                value={inputMsg}
                onChange={(e) => setInputMsg(e.target.value)}
                placeholder="Es. Di.Co. impianto elettrico appartamento Sig. Rossi in Via Mazzini 42 Olgiate Olona: montante FS17 2x6 mmq, quadro con MT 32A e MTD 30mA tipo A, linee luce 1,5 mmq, prese 2,5 mmq e pompa di calore 4 mmq, verifiche strumentali con esito positivo..."
                className="w-full p-3 border rounded-xl bg-white text-sm"
              />

              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*"
                onChange={handleFileSelect}
                className="hidden"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={toggleVoice}
                  className={`px-4 py-2.5 rounded-xl border text-sm font-medium flex items-center gap-2 ${
                    isRecording ? 'bg-red-600 text-white border-red-600 animate-pulse' : 'bg-white text-slate-700'
                  }`}
                >
                  {isRecording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  {isRecording ? 'Ferma registrazione' : 'Detta a voce'}
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-xl border bg-white hover:bg-slate-100 text-slate-700 text-sm font-medium flex items-center gap-2"
                >
                  <Paperclip className="w-4 h-4 text-emerald-700" />
                  Aggiungi PDF o Immagine
                </button>

                <button
                  type="button"
                  onClick={generaBozza}
                  disabled={analyzing || isRecording}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white text-sm font-semibold rounded-xl flex items-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  {analyzing ? 'Analisi voce e file...' : 'Genera Bozza Documento'}
                </button>

                {audioBlob && !isRecording && (
                  <span className="text-xs text-emerald-700 font-medium">Audio pronto per l'invio</span>
                )}
              </div>

              {fileAllegati.length > 0 && (
                <div className="pt-2 space-y-2">
                  <div className="text-xs font-semibold text-slate-700">
                    File selezionati ({fileAllegati.length}) — scegli se farli leggere all'AI e/o segnarli come file da allegare:
                  </div>
                  <div className="space-y-2">
                    {fileAllegati.map((f) => {
                      const isPdf = f.mimeType === 'application/pdf';
                      return (
                        <div key={f.id} className="bg-white border rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            {isPdf ? (
                              <FileText className="w-4 h-4 text-red-600 shrink-0" />
                            ) : (
                              <ImageIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                            )}
                            <span className="font-medium text-slate-800 truncate">{f.nome}</span>
                            <span className="text-slate-400 shrink-0">({formattaDimensione(f.size)})</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <label className="flex items-center gap-1 cursor-pointer text-slate-700">
                              <input
                                type="checkbox"
                                checked={f.usaPerAI}
                                onChange={() => toggleFileFlag(f.id, 'usaPerAI')}
                              />
                              <span>Leggi con AI</span>
                            </label>
                            <label className="flex items-center gap-1 cursor-pointer text-slate-700">
                              <input
                                type="checkbox"
                                checked={f.daAllegare}
                                onChange={() => toggleFileFlag(f.id, 'daAllegare')}
                              />
                              <span>Da allegare</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => rimuoviFile(f.id)}
                              className="text-red-500 hover:text-red-700 p-1"
                              title="Rimuovi file"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {draft && (
              <div className="border-2 border-emerald-600 rounded-2xl p-5 bg-white space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                  <div>
                    <span className="px-2.5 py-1 rounded bg-slate-900 text-white text-xs font-bold">{draft.tipoDocumento}</span>
                    <span className="ml-2 font-bold text-slate-900">{draft.protocollo}</span>
                    <span className="ml-2 text-xs text-slate-500">({draft.ambito})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => scaricaPdf(draft)}
                      className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                    >
                      <FileDown className="w-4 h-4 text-emerald-700" /> Scarica PDF Multipagina
                    </button>
                    <button
                      type="button"
                      onClick={salvaCertificato}
                      disabled={saving}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Save className="w-4 h-4" /> {saving ? 'Salvataggio...' : 'Salva in Archivio'}
                    </button>
                  </div>
                </div>

                {draft.notaTecnicaAI && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2">
                    <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>{draft.notaTecnicaAI}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-xs text-slate-600">Protocollo / Numero</span>
                    <input value={draft.protocollo} onChange={(e) => setDraft({ ...draft, protocollo: e.target.value })} className="p-2 border rounded-lg" />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-xs text-slate-600">Data Documento</span>
                    <input type="date" value={draft.dataDocumento} onChange={(e) => setDraft({ ...draft, dataDocumento: e.target.value })} className="p-2 border rounded-lg" />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-xs text-slate-600">Lettere D.M. 37/08</span>
                    <input value={draft.lettereDM37} onChange={(e) => setDraft({ ...draft, lettereDM37: e.target.value })} className="p-2 border rounded-lg" />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-xs text-slate-600">Committente</span>
                    <input value={draft.committente} onChange={(e) => setDraft({ ...draft, committente: e.target.value })} className="p-2 border rounded-lg" />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-xs text-slate-600">C.F. / P.IVA Committente</span>
                    <input value={draft.cfPivaCommittente} onChange={(e) => setDraft({ ...draft, cfPivaCommittente: e.target.value })} className="p-2 border rounded-lg" />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-xs text-slate-600">Indirizzo Committente</span>
                    <input value={draft.indirizzoCommittente} onChange={(e) => setDraft({ ...draft, indirizzoCommittente: e.target.value })} className="p-2 border rounded-lg" />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-xs text-slate-600">Proprietario Immobile</span>
                    <input value={draft.proprietarioImmobile} onChange={(e) => setDraft({ ...draft, proprietarioImmobile: e.target.value })} className="p-2 border rounded-lg" />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="font-semibold text-xs text-slate-600">Ubicazione Impianto</span>
                    <input value={draft.indirizzoImpianto} onChange={(e) => setDraft({ ...draft, indirizzoImpianto: e.target.value })} className="p-2 border rounded-lg" />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-xs text-slate-600">Destinazione d'Uso</span>
                    <input value={draft.destinazioneUso} onChange={(e) => setDraft({ ...draft, destinazioneUso: e.target.value })} className="p-2 border rounded-lg" />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-xs text-slate-600">Tipologia Intervento</span>
                    <input value={draft.tipoIntervento} onChange={(e) => setDraft({ ...draft, tipoIntervento: e.target.value })} className="p-2 border rounded-lg" />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-xs text-slate-600">Tipo Gas (se applicabile)</span>
                    <input value={draft.tipoGas} onChange={(e) => setDraft({ ...draft, tipoGas: e.target.value })} className="p-2 border rounded-lg" />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-xs text-slate-600">Esito</span>
                    <input value={draft.esito} onChange={(e) => setDraft({ ...draft, esito: e.target.value })} className="p-2 border rounded-lg" />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-xs text-slate-600">Progetto / Schema (artt. 5 e 7)</span>
                    <input value={draft.riferimentoProgettoSchema} onChange={(e) => setDraft({ ...draft, riferimentoProgettoSchema: e.target.value })} className="p-2 border rounded-lg" />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-xs text-slate-600">Norme Tecniche Applicate</span>
                    <input value={draft.normeApplicate} onChange={(e) => setDraft({ ...draft, normeApplicate: e.target.value })} className="p-2 border rounded-lg" />
                  </label>
                </div>

                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-semibold text-xs text-slate-600">Descrizione Tecnica Dettagliata</span>
                  <textarea rows={4} value={draft.descrizioneTecnica} onChange={(e) => setDraft({ ...draft, descrizioneTecnica: e.target.value })} className="p-2.5 border rounded-lg" />
                </label>

                {Array.isArray(draft.sezioniTecnicheDettagliate) && draft.sezioniTecnicheDettagliate.length > 0 && (
                  <div className="bg-slate-50 border rounded-xl p-3 space-y-2">
                    <div className="text-xs font-bold text-slate-700">Sottosezioni Tecniche Estratte dall'AI</div>
                    {draft.sezioniTecnicheDettagliate.map((sez, i) => (
                      <div key={i} className="text-xs bg-white border rounded-lg p-2.5 space-y-1">
                        <div className="font-semibold text-slate-900">{sez.titolo}</div>
                        <div className="text-slate-700 whitespace-pre-line">{sez.contenuto}</div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-xs text-slate-700">Tabella Materiali / Componenti</span>
                    <button type="button" onClick={aggiungiMateriale} className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1">
                      <Plus className="w-3.5 h-3.5" /> Aggiungi riga
                    </button>
                  </div>
                  <div className="space-y-2">
                    {(draft.materiali || []).map((m, idx) => (
                      <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-slate-50 p-2 rounded-xl border text-xs">
                        <input
                          placeholder="Componente / Materiale"
                          value={m.componente || ''}
                          onChange={(e) => aggiornaMateriale(idx, 'componente', e.target.value)}
                          className="sm:col-span-3 p-2 bg-white border rounded-lg"
                        />
                        <input
                          placeholder="Caratteristiche / Sezioni / Marca / Q.ta"
                          value={m.caratteristicheDimensionamento || ''}
                          onChange={(e) => aggiornaMateriale(idx, 'caratteristicheDimensionamento', e.target.value)}
                          className="sm:col-span-6 p-2 bg-white border rounded-lg"
                        />
                        <input
                          placeholder="Conformità / Norme"
                          value={m.conformitaNorme || ''}
                          onChange={(e) => aggiornaMateriale(idx, 'conformitaNorme', e.target.value)}
                          className="sm:col-span-2 p-2 bg-white border rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => rimuoviMateriale(idx)}
                          className="sm:col-span-1 text-red-600 hover:text-red-800 p-1.5 flex justify-center"
                          title="Elimina riga"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-semibold text-xs text-slate-600">Schema di Impianto Realizzato / Allegato Tecnico</span>
                  <textarea rows={3} value={draft.schemaAllegatoA} onChange={(e) => setDraft({ ...draft, schemaAllegatoA: e.target.value })} className="p-2.5 border rounded-lg" />
                </label>

                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-semibold text-xs text-slate-600">Prove Strumentali e Verifiche</span>
                  <textarea rows={3} value={draft.proveVerifiche} onChange={(e) => setDraft({ ...draft, proveVerifiche: e.target.value })} className="p-2.5 border rounded-lg" />
                </label>

                <div className="flex flex-wrap justify-end gap-2 pt-2 border-t">
                  <button
                    type="button"
                    onClick={() => scaricaPdf(draft)}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5"
                  >
                    <FileDown className="w-4 h-4 text-emerald-700" /> Scarica PDF Multipagina
                  </button>
                  <button
                    type="button"
                    onClick={salvaCertificato}
                    disabled={saving}
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Save className="w-4 h-4" /> {saving ? 'Salvataggio...' : 'Salva Documento in Archivio'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'archivio' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {['TUTTI', 'DICO', 'DIRI', 'LIBRETTO'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFiltroTipo(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    filtroTipo === t ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {filtrati.length === 0 ? (
              <div className="text-center py-10 text-slate-500 text-sm border rounded-2xl">
                Nessun documento salvato in archivio.
              </div>
            ) : (
              <div className="space-y-3">
                {filtrati.map((c) => (
                  <div key={c.id} className="border rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-xs font-bold">{c.tipoDocumento}</span>
                        <span className="font-bold text-slate-900 text-sm">{c.protocollo}</span>
                        <span className="text-xs text-slate-500">{formattaDataIt(c.dataDocumento)}</span>
                      </div>
                      <div className="text-sm font-medium text-slate-800 mt-1">
                        {c.committente || 'Committente N.D.'} — {c.indirizzoImpianto || 'Ubicazione N.D.'}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {c.ambito} • {c.tipoIntervento || 'Intervento'} • Esito: {c.esito || 'Conforme'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => scaricaPdf(c)}
                        className="px-3 py-2 bg-white border hover:bg-slate-100 rounded-xl text-xs font-semibold flex items-center gap-1.5"
                      >
                        <FileDown className="w-4 h-4 text-emerald-700" /> PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => eliminaCertificato(c.id)}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-xl"
                        title="Elimina documento"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'impresa' && (
          <form onSubmit={salvaImpresa} className="space-y-4 bg-slate-50 border rounded-2xl p-5">
            <h2 className="font-bold text-slate-900 text-base">Profilo e Abilitazioni Impresa STS</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-slate-600">Ragione Sociale</span>
                <input value={impresa.ragioneSociale} onChange={(e) => setImpresa({ ...impresa, ragioneSociale: e.target.value })} className="p-2.5 bg-white border rounded-xl" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-slate-600">Partita IVA</span>
                <input value={impresa.pIva} onChange={(e) => setImpresa({ ...impresa, pIva: e.target.value })} className="p-2.5 bg-white border rounded-xl" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-slate-600">Codice Fiscale</span>
                <input value={impresa.codiceFiscale} onChange={(e) => setImpresa({ ...impresa, codiceFiscale: e.target.value })} className="p-2.5 bg-white border rounded-xl" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-slate-600">CCIAA / REA / Artigianato</span>
                <input value={impresa.cciaaRea} onChange={(e) => setImpresa({ ...impresa, cciaaRea: e.target.value })} className="p-2.5 bg-white border rounded-xl" />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-600">Sede Legale</span>
                <input value={impresa.sedeLegale} onChange={(e) => setImpresa({ ...impresa, sedeLegale: e.target.value })} className="p-2.5 bg-white border rounded-xl" />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-600">Telefono, Email e PEC</span>
                <input value={impresa.telefonoEmail} onChange={(e) => setImpresa({ ...impresa, telefonoEmail: e.target.value })} className="p-2.5 bg-white border rounded-xl" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-slate-600">Lettere D.M. 37/08 Abilitate</span>
                <input value={impresa.lettereAbilitate} onChange={(e) => setImpresa({ ...impresa, lettereAbilitate: e.target.value })} className="p-2.5 bg-white border rounded-xl" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-slate-600">Titolare / Responsabile Tecnico</span>
                <input value={impresa.responsabileTecnico} onChange={(e) => setImpresa({ ...impresa, responsabileTecnico: e.target.value })} className="p-2.5 bg-white border rounded-xl" />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-600">Albo Gestori Ambientali / F-Gas / FER</span>
                <input value={impresa.certificazioniQualifiche} onChange={(e) => setImpresa({ ...impresa, certificazioniQualifiche: e.target.value })} className="p-2.5 bg-white border rounded-xl" />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="text-xs font-semibold text-slate-600">Riferimento Visura Camerale / Requisiti</span>
                <input value={impresa.riferimentoVisura} onChange={(e) => setImpresa({ ...impresa, riferimentoVisura: e.target.value })} className="p-2.5 bg-white border rounded-xl" />
              </label>
            </div>
            <button
              type="submit"
              disabled={savingImpresa}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white text-sm font-semibold rounded-xl"
            >
              {savingImpresa ? 'Salvataggio...' : 'Salva Dati Impresa'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
