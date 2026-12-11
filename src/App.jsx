import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from 'firebase/auth';
import { getFirestore, collection, addDoc, query, onSnapshot, deleteDoc, doc, setDoc, getDoc } from 'firebase/firestore';
import {
  FileCheck2, Mic, Square, Send, LogOut, Trash2, CheckCircle2, FileDown,
  Building2, Sparkles, Plus, ClipboardCheck, ShieldCheck, BookOpen, Paperclip, FileText, Image as ImageIcon
} from 'lucide-react';

// INCOLLA QUI I TUOI 6 CODICI FIREBASE (gli stessi di STS CantiereAI)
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
  ragioneSociale: 'STS Impianti S.r.l.',
  pIva: '',
  sedeLegale: '',
  telefonoEmail: '',
  cciaaRea: '',
  lettereAbilitate: 'A, B, C, D, E, G',
  responsabileTecnico: '',
  qualificaDichiarante: 'Responsabile Tecnico abilitato ai sensi del DM 37/08 (con esperienza > 5 anni nel settore per rilascio Di.Ri. art. 7 c. 6)'
};

const TIPI_DOC = [
  { id: 'DICO', label: 'Di.Co. (DM 37/08)', desc: 'Nuovo impianto, trasformazione, ampliamento o manutenzione straordinaria', icon: FileCheck2 },
  { id: 'DIRI', label: 'Di.Ri. (Art. 7 c. 6)', desc: 'Impianto esistente ante 27/03/2008 privo di Di.Co. reperibile', icon: ShieldCheck },
  { id: 'LIBRETTO', label: 'Libretto / Collaudo', desc: 'Avviamento, consegna impianto o rapporto manutenzione periodica', icon: BookOpen }
];

const AMBITI = [
  'Elettrico (Lett. A/B)',
  'Idrosanitario (Lett. D)',
  'Termico / Climatizzazione (Lett. C)',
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
  return String(str || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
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
        line = w.length > maxChars ? w.slice(0, maxChars) : w;
      }
    }
    if (line) out.push(line);
  }
  return out.length ? out : ['-'];
}

function generaPdfCertificato(cert, impresa) {
  const W = 595;
  const H = 842;
  const M = 40;
  let y = H - 48;
  const pages = [];
  let ops = [];

  const titoloDoc =
    cert.tipoDocumento === 'DIRI'
      ? 'DICHIARAZIONE DI RISPONDENZA DELL\'IMPIANTO (Art. 7, comma 6, D.M. 37/2008)'
      : cert.tipoDocumento === 'LIBRETTO'
      ? 'LIBRETTO DI IMPIANTO / RAPPORTO TECNICO DI CONTROLLO E COLLAUDO'
      : 'DICHIARAZIONE DI CONFORMITA\' DELL\'IMPIANTO ALLA REGOLA DELL\'ARTE (D.M. 37/2008)';

  const addPage = () => {
    if (ops.length > 0) pages.push(ops.join('\n'));
    ops = [];
    y = H - 48;
  };

  const ensureSpace = (needed) => {
    if (y - needed < 56) addPage();
  };

  const drawText = (txt, size = 9.5, bold = false, indent = 0) => {
    const lines = wrapLines(txt, Math.floor((W - M * 2 - indent) / (size * 0.52)));
    for (const line of lines) {
      ensureSpace(size + 5);
      ops.push(`BT ${bold ? '/F2' : '/F1'} ${size} Tf ${M + indent} ${y} Td (${sanitizePdf(line)}) Tj ET`);
      y -= size + 4;
    }
  };

  const drawSection = (title) => {
    ensureSpace(26);
    y -= 6;
    ops.push(`0.92 0.95 0.94 rg ${M} ${y - 4} ${W - M * 2} 18 re f 0 0 0 rg`);
    ops.push(`BT /F2 10 Tf ${M + 6} ${y} Td (${sanitizePdf(title)}) Tj ET`);
    y -= 20;
  };

  ops.push(`0.06 0.09 0.16 rg ${M} ${y - 26} ${W - M * 2} 38 re f 1 1 1 rg`);
  ops.push(`BT /F2 11 Tf ${M + 10} ${y - 4} Td (${sanitizePdf(impresa.ragioneSociale || 'STS IMPIANTI')}) Tj ET`);
  ops.push(`BT /F1 8.5 Tf ${M + 10} ${y - 18} Td (${sanitizePdf(`Prot. N. ${cert.protocollo || '-'} del ${formattaDataIt(cert.dataDocumento)}  |  Ambito: ${cert.ambito || '-'}`)}) Tj ET`);
  ops.push('0 0 0 rg');
  y -= 42;

  drawText(titoloDoc, 11, true);
  y -= 4;

  drawSection('1. DATI DELL\'IMPRESA INSTALLATRICE / TECNICO ABILITATO');
  drawText(`Impresa: ${impresa.ragioneSociale || '-'}  |  P.IVA / C.F.: ${impresa.pIva || '-'}`, 9.5, true);
  drawText(`Sede legale: ${impresa.sedeLegale || '-'}  |  Contatti: ${impresa.telefonoEmail || '-'}`, 9);
  drawText(`Iscrizione CCIAA / REA: ${impresa.cciaaRea || '-'}  |  Abilitazioni D.M. 37/08 Lettere: ${cert.lettereDM37 || impresa.lettereAbilitate || '-'}`, 9);
  drawText(`Responsabile Tecnico / Dichiarante: ${impresa.responsabileTecnico || '-'}`, 9.5, true);
  if (cert.tipoDocumento === 'DIRI') {
    drawText(`Requisiti art. 7 c. 6 D.M. 37/08: ${impresa.qualificaDichiarante || '-'}`, 8.5);
  }

  drawSection('2. COMMITTENTE E UBICAZIONE DELL\'IMPIANTO');
  drawText(`Committente: ${cert.committente || '-'}  ${cert.cfPivaCommittente ? `(C.F./P.IVA: ${cert.cfPivaCommittente})` : ''}`, 9.5, true);
  drawText(`Immobile sito in: ${cert.indirizzoImpianto || '-'}`, 9.5);
  drawText(`Destinazione d'uso: ${cert.destinazioneUso || '-'}  |  Tipologia intervento: ${cert.tipoIntervento || '-'}`, 9);
  if (cert.tipoDocumento === 'DIRI' && cert.annoRealizzazionePresunto) {
    drawText(`Anno presunto di realizzazione impianto: ${cert.annoRealizzazionePresunto} (antecedente al 27/03/2008)`, 9, true);
  }
  if (cert.tipoDocumento === 'LIBRETTO' && cert.prossimaManutenzione) {
    drawText(`Prossima verifica / manutenzione programmata: ${formattaDataIt(cert.prossimaManutenzione)}`, 9, true);
  }

  drawSection('3. DESCRIZIONE TECNICA E NORME APPLICATE');
  drawText(`Norme tecniche di riferimento: ${cert.normeApplicate || '-'}`, 9, true);
  y -= 2;
  drawText(cert.descrizioneTecnica || '-', 9.5);

  drawSection('4. MATERIALI / COMPONENTI IMPIEGATI O RILEVATI');
  const mats = Array.isArray(cert.materiali) ? cert.materiali : [];
  if (mats.length === 0) {
    drawText('Nessun materiale specifico elencato.', 9);
  } else {
    mats.forEach((m, idx) => {
      drawText(
        `${idx + 1}. ${m.descrizione || '-'} | Marca/Mod.: ${m.marcaModello || 'N.D.'} | Qta: ${m.quantita || '-'} | Conf.: ${m.conformita || 'CE'}`,
        9
      );
    });
  }

  drawSection('5. PROVE STRUMENTALI, VERIFICHE E ESITO');
  drawText(cert.proveVerifiche || '-', 9.5);
  y -= 3;
  drawText(`ESITO FINALE: ${cert.esito || 'Conforme'}`, 9.5, true);

  drawSection('6. ALLEGATI OBBLIGATORI E FILE ALLEGATI');
  const allegati = Array.isArray(cert.allegatiObbligatori) ? cert.allegatiObbligatori : [];
  if (allegati.length === 0) {
    drawText('- Schema di impianto / Relazione tipologica materiali', 9);
  } else {
    allegati.forEach((al) => drawText(`[X] ${al}`, 9));
  }

  const fileFascicolo = (Array.isArray(cert.fileCaricati) ? cert.fileCaricati : []).filter((f) => f.daAllegare !== false);
  if (fileFascicolo.length > 0) {
    y -= 4;
    drawText('File caricati da unire al fascicolo:', 9, true);
    fileFascicolo.forEach((f) => {
      drawText(`- ${f.nome} (${formattaDimensione(f.size)})`, 8.5, false, 8);
    });
  }

  ensureSpace(95);
  y -= 14;
  drawText(`Luogo e data: __________________________, ${formattaDataIt(cert.dataDocumento)}`, 9.5);
  y -= 14;
  ops.push(`BT /F2 9 Tf ${M} ${y} Td (Il Committente per ricevuta) Tj ET`);
  ops.push(`BT /F2 9 Tf ${W - M - 210} ${y} Td (Timbro e Firma Il Responsabile Tecnico / Dichiarante) Tj ET`);
  y -= 34;
  ops.push(`${M} ${y} m ${M + 190} ${y} l S`);
  ops.push(`${W - M - 210} ${y} m ${W - M} ${y} l S`);

  pages.push(ops.join('\n'));

  const objects = [];
  const addObj = (c) => {
    objects.push(c);
    return objects.length;
  };
  const catId = addObj('');
  const pagesId = addObj('');
  const f1 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  const pIds = pages.map((stream) => {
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

      setDraft({
        protocollo: `${tipoDocumento}-${anno}-${prog}`,
        tipoDocumento,
        ambito,
        committente: data.committente || '',
        cfPivaCommittente: data.cfPivaCommittente || '',
        indirizzoImpianto: data.indirizzoImpianto || '',
        destinazioneUso: data.destinazioneUso || 'Civile abitazione',
        tipoIntervento: data.tipoIntervento || '',
        annoRealizzazionePresunto: data.annoRealizzazionePresunto || '',
        lettereDM37: data.lettereDM37 || impresa.lettereAbilitate,
        normeApplicate: data.normeApplicate || '',
        descrizioneTecnica: data.descrizioneTecnica || '',
        materiali: Array.isArray(data.materiali) ? data.materiali : [],
        proveVerifiche: data.proveVerifiche || '',
        allegatiObbligatori: Array.isArray(data.allegatiObbligatori) ? data.allegatiObbligatori : [],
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
    a.download = `${cert.protocollo || cert.tipoDocumento}-${(cert.committente || 'impianto').replace(/\s+/g, '_')}.pdf`;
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
                Detta a voce o scrivi i dettagli, e carica eventuali <strong>PDF o foto</strong> (targhette, quadri, vecchi schemi, libretti o prove) utili sia per la compilazione AI che da allegare al fascicolo.
              </p>

              <textarea
                rows={3}
                value={inputMsg}
                onChange={(e) => setInputMsg(e.target.value)}
                placeholder="Es. Di.Co. impianto elettrico appartamento Sig. Bianchi in Via Roma 12 Olgiate Olona: rifacimento quadro 24 moduli BTicino, differenziale 30mA, linee prese e luci, prova continuità e terra 14 ohm..."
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
              <div className="border-2 border-emerald-600 rounded-2xl p-5 bg-white space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                  <div>
                    <span className="px-2.5 py-1 rounded bg-slate-900 text-white text-xs font-bold">{draft.tipoDocumento}</span>
                    <span className="ml-2 font-bold text-slate-900">{draft.protocollo}</span>
                  </div>
                  <button type="button" onClick={() => scaricaPdf(draft)} className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5">
                    <FileDown className="w-4 h-4 text-emerald-700" /> Anteprima PDF
                  </button>
                </div>

                {draft.notaTecnicaAI && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2">
                    <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>{draft.notaTecnicaAI}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-xs text-slate-600">Protocollo</span>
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
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="font-semibold text-xs text-slate-600">Ubicazione Impianto (Indirizzo completo)</span>
                    <input value={draft.indirizzoImpianto} onChange={(e) => setDraft({ ...draft, indirizzoImpianto: e.target.value })} className="p-2 border rounded-lg" />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-xs text-slate-600">Tipologia Intervento</span>
                    <input value={draft.tipoIntervento} onChange={(e) => setDraft({ ...draft, tipoIntervento: e.target.value })} className="p-2 border rounded-lg" />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold text-xs text-slate-600">Destinazione d'uso</span>
                    <input value={draft.destinazioneUso} onChange={(e) => setDraft({ ...draft, destinazioneUso: e.target.value })} className="p-2 border rounded-lg" />
                  </label>
                </div>

                {draft.tipoDocumento === 'DIRI' && (
                  <label className="flex flex-col gap-1 text-sm">
                    <span className="font-semibold text-xs text-amber-800">Anno presunto realizzazione impianto (ante 27/03/2008)</span>
                    <input value={draft.annoRealizzazionePresunto} onChange={(e) => setDraft({ ...draft, annoRealizzazionePresunto: e.target.value })} className="p-2 border border-amber-300 rounded-lg bg-amber-50/40" />
                  </label>
                )}

                {draft.tipoDocumento === 'LIBRETTO' && (
                  <label className="flex flex-col gap-1 text-sm">
                    <span className="font-semibold text-xs text-slate-600">Data prossima manutenzione programmata</span>
                    <input type="date" value={draft.prossimaManutenzione} onChange={(e) => setDraft({ ...draft, prossimaManutenzione: e.target.value })} className="p-2 border rounded-lg" />
                  </label>
                )}

                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-semibold text-xs text-slate-600">Norme tecniche applicate</span>
                  <input value={draft.normeApplicate} onChange={(e) => setDraft({ ...draft, normeApplicate: e.target.value })} className="p-2 border rounded-lg" />
                </label>

                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-semibold text-xs text-slate-600">Descrizione tecnica impianto / intervento</span>
                  <textarea rows={4} value={draft.descrizioneTecnica} onChange={(e) => setDraft({ ...draft, descrizioneTecnica: e.target.value })} className="p-2.5 border rounded-lg" />
                </label>

                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-xs text-slate-600">Elenco Materiali / Componenti</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          materiali: [...draft.materiali, { descrizione: '', marcaModello: '', quantita: '1 pz', conformita: 'CE' }]
                        })
                      }
                      className="text-xs text-emerald-700 font-semibold flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Aggiungi riga
                    </button>
                  </div>
                  {draft.materiali.map((m, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2">
                      <input
                        placeholder="Descrizione"
                        value={m.descrizione}
                        onChange={(e) => {
                          const copy = [...draft.materiali];
                          copy[idx] = { ...copy[idx], descrizione: e.target.value };
                          setDraft({ ...draft, materiali: copy });
                        }}
                        className="col-span-5 p-1.5 border rounded text-xs"
                      />
                      <input
                        placeholder="Marca/Mod."
                        value={m.marcaModello}
                        onChange={(e) => {
                          const copy = [...draft.materiali];
                          copy[idx] = { ...copy[idx], marcaModello: e.target.value };
                          setDraft({ ...draft, materiali: copy });
                        }}
                        className="col-span-3 p-1.5 border rounded text-xs"
                      />
                      <input
                        placeholder="Qtà"
                        value={m.quantita}
                        onChange={(e) => {
                          const copy = [...draft.materiali];
                          copy[idx] = { ...copy[idx], quantita: e.target.value };
                          setDraft({ ...draft, materiali: copy });
                        }}
                        className="col-span-2 p-1.5 border rounded text-xs"
                      />
                      <input
                        placeholder="Conf."
                        value={m.conformita}
                        onChange={(e) => {
                          const copy = [...draft.materiali];
                          copy[idx] = { ...copy[idx], conformita: e.target.value };
                          setDraft({ ...draft, materiali: copy });
                        }}
                        className="col-span-2 p-1.5 border rounded text-xs"
                      />
                    </div>
                  ))}
                </div>

                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-semibold text-xs text-slate-600">Prove strumentali, verifiche e collaudi eseguiti</span>
                  <textarea rows={3} value={draft.proveVerifiche} onChange={(e) => setDraft({ ...draft, proveVerifiche: e.target.value })} className="p-2.5 border rounded-lg" />
                </label>

                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-semibold text-xs text-slate-600">Allegati obbligatori (uno per riga)</span>
                  <textarea
                    rows={3}
                    value={(draft.allegatiObbligatori || []).join('\n')}
                    onChange={(e) => setDraft({ ...draft, allegatiObbligatori: e.target.value.split('\n').filter(Boolean) })}
                    className="p-2.5 border rounded-lg"
                  />
                </label>

                {(draft.fileCaricati || []).length > 0 && (
                  <div className="p-3 bg-slate-50 border rounded-xl text-xs space-y-1">
                    <div className="font-semibold text-slate-700">File caricati registrati sul documento:</div>
                    {draft.fileCaricati.map((f, i) => (
                      <div key={i} className="text-slate-600">
                        • {f.nome} ({formattaDimensione(f.size)}) — {f.daAllegare !== false ? 'Segnato come da allegare al fascicolo' : 'Solo lettura AI'}
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={salvaCertificato}
                  disabled={saving}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  {saving ? 'Salvataggio...' : 'Salva Documento in Archivio'}
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'archivio' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {['TUTTI', 'DICO', 'DIRI', 'LIBRETTO'].map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFiltroTipo(f)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    filtroTipo === f ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            {filtrati.length === 0 && (
              <p className="text-sm text-slate-500">Nessun documento presente in questa categoria.</p>
            )}

            <div className="space-y-3">
              {filtrati.map((c) => {
                const allegatiDaUnire = (c.fileCaricati || []).filter((f) => f.daAllegare !== false);
                return (
                  <div key={c.id} className="border rounded-xl p-4 bg-white shadow-sm flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 text-xs font-bold rounded bg-emerald-700 text-white">{c.tipoDocumento}</span>
                        <span className="font-bold text-slate-900">{c.protocollo}</span>
                        <span className="text-xs text-slate-500">• {formattaDataIt(c.dataDocumento)}</span>
                        <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">{c.ambito}</span>
                        {allegatiDaUnire.length > 0 && (
                          <span className="text-xs px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                            {allegatiDaUnire.length} file da allegare
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-slate-800">{c.committente} — {c.indirizzoImpianto}</p>
                      <p className="text-xs text-slate-600 line-clamp-2">{c.descrizioneTecnica}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => scaricaPdf(c)}
                        className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
                      >
                        <FileDown className="w-4 h-4 text-emerald-400" /> Scarica PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteDoc(doc(db, 'certificati', c.id))}
                        className="p-2 text-red-500 hover:text-red-700"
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

        {tab === 'impresa' && (
          <form onSubmit={salvaImpresa} className="space-y-4 max-w-2xl">
            <div className="p-3 bg-slate-50 border rounded-xl text-xs text-slate-600 flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Compila una sola volta i dati ufficiali di STS: verranno inseriti automaticamente in tutte le Di.Co., Di.Ri. e Libretti Impianto.</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-xs text-slate-600">Ragione Sociale</span>
                <input value={impresa.ragioneSociale} onChange={(e) => setImpresa({ ...impresa, ragioneSociale: e.target.value })} className="p-2.5 border rounded-xl" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-xs text-slate-600">Partita IVA / Codice Fiscale</span>
                <input value={impresa.pIva} onChange={(e) => setImpresa({ ...impresa, pIva: e.target.value })} className="p-2.5 border rounded-xl" />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="font-semibold text-xs text-slate-600">Sede Legale (Via, CAP, Comune, Provincia)</span>
                <input value={impresa.sedeLegale} onChange={(e) => setImpresa({ ...impresa, sedeLegale: e.target.value })} className="p-2.5 border rounded-xl" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-xs text-slate-600">Iscrizione CCIAA / N. REA</span>
                <input value={impresa.cciaaRea} onChange={(e) => setImpresa({ ...impresa, cciaaRea: e.target.value })} className="p-2.5 border rounded-xl" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-xs text-slate-600">Lettere Abilitate D.M. 37/08</span>
                <input value={impresa.lettereAbilitate} onChange={(e) => setImpresa({ ...impresa, lettereAbilitate: e.target.value })} className="p-2.5 border rounded-xl" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-xs text-slate-600">Responsabile Tecnico / Dichiarante</span>
                <input value={impresa.responsabileTecnico} onChange={(e) => setImpresa({ ...impresa, responsabileTecnico: e.target.value })} className="p-2.5 border rounded-xl" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-xs text-slate-600">Telefono / PEC / Email</span>
                <input value={impresa.telefonoEmail} onChange={(e) => setImpresa({ ...impresa, telefonoEmail: e.target.value })} className="p-2.5 border rounded-xl" />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="font-semibold text-xs text-slate-600">Dicitura requisiti abilitazione per Di.Ri. (Art. 7 c. 6 D.M. 37/08)</span>
                <textarea rows={2} value={impresa.qualificaDichiarante} onChange={(e) => setImpresa({ ...impresa, qualificaDichiarante: e.target.value })} className="p-2.5 border rounded-xl" />
              </label>
            </div>
            <button type="submit" disabled={savingImpresa} className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl">
              {savingImpresa ? 'Salvataggio...' : 'Salva Dati Impresa'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
