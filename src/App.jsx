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

  // Intestazione aziendale curata a tre righe con fascia inferiore di dettaglio
  ops.push(`0.06 0.09 0.16 rg ${M} ${(y - 54).toFixed(1)} ${CONTENT_W} 54 re f`);
  ops.push(`0.06 0.72 0.50 rg ${M} ${(y - 54).toFixed(1)} ${CONTENT_W} 3 re f`);
  ops.push(`1 1 1 rg BT /F2 12.5 Tf ${M + 12} ${(y - 16).toFixed(1)} Td (${sanitizePdf(imp.ragioneSociale)}) Tj ET`);
  ops.push(`0.85 0.90 0.95 rg BT /F1 8.6 Tf ${M + 12} ${(y - 30).toFixed(1)} Td (${sanitizePdf(`${imp.sedeLegale}  |  P.IVA ${imp.pIva}  |  ${imp.cciaaRea}`)}) Tj ET`);
  ops.push(`0.52 0.94 0.78 rg BT /F1 8.2 Tf ${M + 12} ${(y - 43).toFixed(1)} Td (${sanitizePdf(`${imp.telefonoEmail}  |  Prot.: ${cert.protocollo || '-'}  |  Data: ${formattaDataIt(cert.dataDocumento)}`)}) Tj ET`);
  ops.push('0 0 0 rg');
  y -= 68;

  // Titolo documento e metadati principali
  ops.push(`0.97 0.98 0.99 rg ${M} ${(y - 34).toFixed(1)} ${CONTENT_W} 38 re f`);
  ops.push(`0.82 0.86 0.90 RG 0.6 w ${M} ${(y - 34).toFixed(1)} ${CONTENT_W} 38 re S 0 0 0 rg`);
  const savedY = y;
  y -= 13;
  drawText(titoloDoc, 10.5, true, 10, 3);
  drawText(`Ambito impiantistico: ${cert.ambito || '-'}   •   Lettere D.M. 37/08: ${cert.lettereDM37 || imp.lettereAbilitate || '-'}`, 8.5, false, 10, 2);
  y = Math.min(y, savedY - 44);

  // Sezione 1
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

  // Sezione 2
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

  // Sezione 3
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

  // Sezione 4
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

  // Sezione 5
  drawSection("5. RELAZIONE TIPOLOGICA DEI MATERIALI E COMPONENTI");
  drawMaterialTable(cert.materiali);

  // Sezione 6
  if (cert.schemaAllegatoA) {
    drawSection("6. SCHEMA DI IMPIANTO REALIZZATO / ALLEGATO TECNICO");
    drawText(cert.schemaAllegatoA, 9, false, 2, 5);
  }

  // Sezione 7
  drawSection("7. VERIFICHE, PROVE STRUMENTALI ED ESITO");
  drawText(cert.proveVerifiche || '-', 9, false, 2, 5);
  y -= 4;
  drawText(`ESITO FINALE: ${cert.esito || 'Conforme'}`, 9.8, true, 2, 6);

  // Sezione 8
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

  // Sezione 9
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
