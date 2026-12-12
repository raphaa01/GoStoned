import { getAccountDeletionCopy } from "../accountDeletion";
import { getCommunityCopy } from "../community";
import type { PrivacyCopy } from "../privacy";

const deletion = getAccountDeletionCopy("it");
const recovery = "Il recupero della password tramite Resend comporta il trattamento dell’indirizzo del destinatario e dell’email con il codice (articolo 6(1)(b) GDPR). I codici scadono dopo 10 minuti; GoStone conserva solo hash con salt, eliminati dopo l’uso o durante la successiva pulizia dei codici scaduti. Resend conserva contenuti delle email e registri di consegna per 30 giorni e può trattare dati negli Stati Uniti. Il tracciamento di aperture e clic è disabilitato.";

export const itPrivacy: PrivacyCopy = {
  kicker: "Informazioni legali",
  title: "Informativa sulla privacy",
  subtitle: "Come GoStone tratta i dati personali sul sito, nell’applicazione web, nelle API e nelle applicazioni GoStone collegate.",
  navLabel: "Privacy",
  metadataDescription: "Informazioni sul trattamento dei dati personali, cookie, fornitori, conservazione e diritti sulla privacy in GoStone.",
  updatedLabel: "Ultimo aggiornamento",
  updated: "11 ottobre 2026",
  controller: {
    title: "Titolare del trattamento",
    intro: "Il titolare del trattamento ai sensi del regolamento generale sulla protezione dei dati (GDPR) è:",
    representedBy: "Rappresentato da",
    address: "Indirizzo",
    contact: "Contatto per la privacy"
  },
  sections: [
    {
      title: "Ambito di applicazione e fonti dei dati",
      paragraphs: ["Questa informativa si applica al sito GoStone, all’applicazione web, alle API e a ogni applicazione GoStone che vi rimanda. Riceviamo dati direttamente da te, automaticamente dal dispositivo e dall’uso del servizio e, nelle partite, nei blocchi o nelle segnalazioni, dall’altro giocatore partecipante. Non acquistiamo dati personali da intermediari di dati."],
      items: [],
    },
    {
      title: "Trattamento durante l’accesso al servizio",
      paragraphs: ["Quando accedi a GoStone, l’infrastruttura di hosting tratta i dati tecnici delle richieste necessari per fornire e proteggere il servizio. Possono includere indirizzo IP, data e ora, indirizzo richiesto e parametri di ricerca, metodo della richiesta, stato della risposta, referrer, user agent, intestazione della lingua, identificativo della richiesta e regione di elaborazione. Le finalità sono erogazione affidabile, risoluzione dei problemi e protezione da attacchi e abusi. La base giuridica è l’articolo 6(1)(f) GDPR; i nostri legittimi interessi sono il funzionamento sicuro e affidabile di GoStone. I log di esecuzione Vercel sono conservati secondo il piano sottoscritto per non più di 30 giorni."],
      items: [],
    },
    {
      title: "Misurazione del pubblico rispettosa della privacy",
      paragraphs: [
        "Usiamo Vercel Web Analytics per comprendere la frequenza delle visite alle pagine e i paesi di provenienza del traffico. Tratta la pagina visitata dopo la rimozione dei parametri di ricerca e degli identificativi di partite o analisi, referrer, data e ora, paese, regione e città derivati dalla richiesta, browser, sistema operativo e tipo di dispositivo. Il servizio non usa cookie analitici o localStorage, non associa le statistiche a un account GoStone e non conserva l’indirizzo IP originale come dato analitico. Il riconoscimento dei visitatori usa un hash azzerato ogni giorno. La base giuridica è l’articolo 6(1)(f) GDPR; i nostri legittimi interessi sono misurare il pubblico e migliorare contenuti e affidabilità. Le statistiche aggregate sono conservate secondo il piano Vercel sottoscritto.",
        "Misuriamo anche il tempo durante il quale una pagina è visibile. Ogni 30 secondi e alla navigazione o all’occultamento della pagina, GoStone riceve il percorso della pagina depurato, i millisecondi di visibilità e un contatore di inizio visualizzazione. Nel database sono salvati solo totali orari per pagina; questi contatori non contengono identificativi di account, visitatori, sessioni o IP. Non vengono usati cookie o memoria del browser. Le schede nascoste sono escluse e Do Not Track disabilita questa misurazione aggiuntiva. La finalità è migliorare contenuti e usabilità, in base all’articolo 6(1)(f) GDPR. Questi totali anonimi sono conservati per analizzare le tendenze.",
      ],
      items: [],
    },
    {
      title: "Account e autenticazione",
      paragraphs: [
        "Sul sito e nelle app aggiornate gli account con password richiedono email, nome utente e password. Gli account esistenti senza email possono aggiungerla dopo l’accesso, uscire o eliminare direttamente l’account. Le app già pubblicate restano utilizzabili senza questa nuova schermata fino all’aggiornamento. L’accesso accetta email o nome utente. Conserviamo identificativo dell’account, email, nomi, hash della password, date e orari e token di sessione sotto forma di hash per autenticazione, recupero password, profili, valutazioni e cronologia delle partite. Le password non vengono mai salvate in chiaro. La base giuridica è l’articolo 6(1)(b) GDPR. È sempre possibile giocare come ospite.",
        "In alternativa puoi scegliere l’accesso con Google o Apple. Vieni reindirizzato al fornitore, che tratta la richiesta di autenticazione secondo la propria informativa. GoStone riceve l’identificativo dell’account presso il fornitore, l’email verificata e, quando fornito, il nome. Conserviamo l’associazione degli identificativi, l’email e lo stato di verifica per riconoscere l’account; i token di aggiornamento Apple sono conservati cifrati esclusivamente per revocare l’autorizzazione Apple quando elimini l’account; i token di accesso e aggiornamento Google non sono conservati. La base giuridica è l’articolo 6(1)(b) GDPR, perché il trattamento attua il metodo di accesso richiesto.", recovery,
      ],
      items: [],
    },
    {
      title: "Gioco e funzioni della piattaforma",
      paragraphs: [],
      items: [
        "Gioco ospite e ricerca avversari: un identificativo ospite casuale, token di sessione sotto forma di hash, dimensione del tavoliere, tempo di gioco, stato della coda, date e orari e assegnazione della partita sono trattati per fornire l’abbinamento richiesto. Base giuridica: articolo 6(1)(b) GDPR.",
        "Partite: identificativi dei partecipanti, mosse, posizioni e hash del tavoliere, orologi, decisioni di conteggio, risultato, date e orari e regole sono conservati per eseguire, riprendere, verificare, conteggiare e rivedere le partite. Le partite degli account aggiornano anche valutazioni e relativa cronologia. Base giuridica: articolo 6(1)(b) GDPR.",
        "Chat: identificativo del partecipante, nome visualizzato, messaggio fino a 500 caratteri, partita e data e ora sono trattati per fornire la chat. I messaggi sono visibili solo ai due partecipanti mentre la chat è disponibile. Un filtro locale basato su regole controlla i messaggi prima del salvataggio; i messaggi rifiutati non sono conservati. Base giuridica: articolo 6(1)(b) GDPR.",
        "Problemi, bot e analisi: vengono salvati selezioni dei problemi, tentativi, progressi, stato della soluzione e date e orari. Le mosse dei bot e le proposte di punteggio finale sono calcolate localmente sul tuo dispositivo; solo l’azione proposta viene inviata a GoStone per la verifica delle regole e il salvataggio. Se richiedi un’analisi KataGo, identificativo della partita, regole, mosse e analisi generata sono trattati dal nostro processo KataGo separato. Base giuridica: articolo 6(1)(b) GDPR.",
        "Sondaggio facoltativo sul prezzo: se scegli un prezzo mensile per un possibile piano di analisi illimitate, conserviamo l’importo con il tuo account e date e orari per valutare la domanda e pianificare l’offerta. La risposta resta finché non la sostituisci o elimini l’account. La partecipazione è volontaria. Base giuridica: articolo 6(1)(f) GDPR; il nostro legittimo interesse è la pianificazione del prodotto e delle risorse.",
      ],
    },
    {
      title: "Informazioni pubbliche e altri giocatori",
      paragraphs: [],
      items: [
        "Il tuo nome utente o nome visualizzato è mostrato agli avversari. Le classifiche pubbliche mostrano nomi degli account, posizione, valutazione, numero di partite e vittorie. Non scegliere un nome che riveli informazioni che non desideri rendere pubbliche.",
        "Stato della partita e chat sono accessibili solo ai giocatori partecipanti tramite percorsi protetti. I conteggi aggregati dell’attività sono pubblici e non identificano i singoli giocatori.",
        "Non vendiamo dati personali e non li comunichiamo per pubblicità. Ulteriori comunicazioni avvengono solo ai responsabili indicati sotto, quando richiesto dalla legge o quando necessario per accertare, esercitare o difendere diritti in sede giudiziaria.",
      ],
    },
    {
      title: "Sicurezza, limiti di frequenza, blocchi e segnalazioni",
      paragraphs: ["Per prevenire attacchi automatizzati, compromissioni degli account, spam e abusi, GoStone crea chiavi unidirezionali SHA-256 per i limiti di frequenza a partire dall’IP e, secondo l’azione, da un nome utente o identificativo giocatore verificato. L’IP originale, il cookie e l’identificativo giocatore non sono conservati nella tabella dei limiti. Un blocco conserva i due identificativi e impedisce abbinamenti e chat futuri. Se la funzione di segnalazione è abilitata e invii una segnalazione, vengono conservati partita, segnalante, giocatore segnalato, categoria prestabilita e momento della segnalazione; non vengono raccolti testo libero o copie della chat. Questi trattamenti si basano sull’articolo 6(1)(f) GDPR. I nostri legittimi interessi sono sicurezza del servizio, correttezza del gioco, protezione degli utenti e applicazione delle regole."],
      items: [],
    },
    {
      title: "Richieste di contatto",
      paragraphs: ["Se ci contatti, trattiamo recapiti, messaggio e relativi metadati di comunicazione per rispondere e gestire la richiesta. La base giuridica è l’articolo 6(1)(b) GDPR per richieste sul servizio o sul contratto, l’articolo 6(1)(c) GDPR quando si applica un obbligo legale e altrimenti l’articolo 6(1)(f) GDPR in base al nostro legittimo interesse a rispondere alle domande e documentare le comunicazioni rilevanti."],
      items: [],
    },
    {
      title: "Conservazione ed eliminazione",
      paragraphs: [
        "Conserviamo i dati personali solo per il tempo necessario alla finalità indicata o per obblighi legali o esigenze di tutela giudiziaria. Si applicano i seguenti criteri:", deletion.inAppIntro, deletion.data,
        "Per 30 giorni, una ricevuta di eliminazione conserva solo un riferimento casuale e date, senza dati dell’account o recapiti. Un cookie HttpOnly necessario (gostone_deletion_receipt) permette di verificare il completamento dopo l’uscita. I nuovi token di revoca Apple restano cifrati fino all’eliminazione dell’account; i token di accessi abbandonati senza account diventano eliminabili dopo un giorno durante successivi accessi Apple. Basi giuridiche: articolo 6(1)(b) e (c) GDPR.", getCommunityCopy("it").retention,
      ],
      items: [
        "Le sessioni degli account e degli ospiti scadono dopo 30 giorni. Le voci scadute del database sono rimosse periodicamente; l’uscita elimina la sessione attuale dell’account.",
        "Le voci in attesa nella ricerca avversari sono eliminate dopo l’annullamento o quando obsolete; un abbinamento riuscito entra nella registrazione della partita.",
        "Le chiavi persistenti dei limiti di frequenza diventano eliminabili periodicamente 48 ore dopo l’ultimo aggiornamento. I limiti in memoria sono rimossi automaticamente e scompaiono alla chiusura dell’istanza del server.",
        "Dati dell’account, partite, mosse, valutazioni, chat, progressi dei problemi e analisi sono conservati finché necessari per profili, cronologie, integrità delle valutazioni, analisi e registrazioni condivise con gli avversari. Dopo una richiesta giustificata di eliminazione, i dati sono eliminati o separati dall’account ove possibile; possono restare quando necessario per diritti degli avversari, integrità della piattaforma, obblighi legali o tutela giudiziaria.",
        "I blocchi dei giocatori con account restano finché non li rimuovi. Quelli che coinvolgono un ospite diventano eliminabili periodicamente dopo 30 giorni.",
        "Le segnalazioni, se abilitate, sono conservate solo per il tempo necessario a revisione, sicurezza degli utenti, applicazione delle regole o tutela giudiziaria. Le comunicazioni di contatto sono eliminate una volta risolte, salvo obblighi di conservazione o esigenze probatorie.",
        "I dati eliminati possono restare temporaneamente nei backup periodici dei fornitori finché il ciclo configurato non li sovrascrive; non vengono ripristinati per il normale funzionamento.",
      ],
    },
    {
      title: "Sicurezza",
      paragraphs: ["GoStone usa misure adeguate al rischio, tra cui trasporto cifrato, cookie HttpOnly e sicuri in produzione, hash delle password, hash dei token di sessione, autorizzazione sul server, limiti di input, controlli di accesso al database, sicurezza a livello di riga e accesso limitato ai processi di elaborazione. Nessun servizio internet può garantire sicurezza assoluta."],
      items: [],
    },
    {
      title: "Trattamento automatizzato e dati necessari",
      paragraphs: [
        "GoStone esegue automaticamente ricerca avversari, verifica delle regole, conteggio, aggiornamenti delle valutazioni, filtri della chat, limiti di frequenza e analisi KataGo o mosse dei bot. Queste funzioni non producono decisioni con effetti giuridici o analogamente significativi ai sensi dell’articolo 22 GDPR. Non creiamo profili pubblicitari.",
        "I dati tecnici delle richieste sono necessari per fornire e proteggere il servizio. I dati specifici di una funzione sono necessari solo se la usi. Senza di essi non è possibile fornire la relativa richiesta, account, partita, chat, problema o analisi. Non esiste un obbligo legale di fornire dati.",
      ],
      items: [],
    },
    {
      title: "Modifiche a questa informativa",
      paragraphs: ["Aggiorniamo questa informativa quando cambiano attività di trattamento, fornitori o requisiti legali. La versione attuale e la sua data sono sempre disponibili su questa pagina. Le modifiche sostanziali vengono comunicate adeguatamente prima della loro entrata in vigore, quando richiesto."],
      items: [],
    },
  ],
  cookies: {
    title: "Cookie e memoria del dispositivo",
    intro: "GoStone usa attualmente solo cookie propri necessari per autenticazione, gioco ospite e lingua scelta dall’utente. Si basano sull’articolo 25(2)(2) della legge tedesca sulla protezione dei dati nei servizi digitali di telecomunicazione (TDDDG); il successivo trattamento dei dati personali si basa sull’articolo 6(1)(b) GDPR o, per la sicurezza, sull’articolo 6(1)(f) GDPR.",
    name: "Nome",
    purpose: "Finalità",
    duration: "Durata",
    rows: [
      {
        name: "gostoned_session",
        purpose: "Autentica una sessione dell’account; il server conserva solo un hash del token.",
        duration: "30 giorni; eliminato prima in caso di uscita"
      },
      {
        name: "gostone_guest_session",
        purpose: "Autentica un’identità ospite generata casualmente per gioco e problemi.",
        duration: "30 giorni"
      },
      {
        name: "gostone_oauth_google / gostone_oauth_apple",
        purpose: "Collega temporaneamente una risposta di accesso Google o Apple al browser che l’ha avviata e impedisce la falsificazione delle richieste di accesso.",
        duration: "10 minuti; eliminato dopo il callback"
      },
      {
        name: "gostone_locale",
        purpose: "Ricorda la lingua scelta esplicitamente dall’utente.",
        duration: "1 anno"
      },
      {
        name: "gostone_deletion_receipt",
        purpose: "Mostra il completamento dell’eliminazione dopo l’uscita; contiene solo un token casuale della ricevuta.",
        duration: "30 giorni"
      },
    ],
    closing: "Non vengono usati cookie analitici, pubblicitari, di tracciamento tra siti o di social media. La misurazione del pubblico senza cookie descritta sopra non usa localStorage. Se in futuro vengono aggiunte tecnologie facoltative, questa informativa e gli eventuali meccanismi di consenso richiesti saranno aggiornati prima dell’attivazione.",
  },
  processors: {
    title: "Responsabili del trattamento e trasferimenti internazionali",
    intro: "Usiamo i seguenti fornitori con accordi sul trattamento dei dati. Possono usare i subresponsabili documentati solo per fornire i propri servizi:",
    entries: [
      {
        name: "Vercel Inc.",
        purpose: "Hosting del sito, distribuzione dei contenuti, funzioni server, instradamento delle richieste, sicurezza, log di esecuzione e misurazione aggregata del pubblico senza cookie.",
        privacyUrl: "https://vercel.com/legal/privacy-policy"
      },
      {
        name: "Supabase",
        purpose: "Database PostgreSQL gestito, pool di connessioni, log operativi del database e backup periodici nella regione del progetto scelta dall’operatore.",
        privacyUrl: "https://supabase.com/privacy"
      },
      {
        name: "Modal Labs, Inc.",
        purpose: "Esecuzione cloud isolata del processo KataGo per analisi delle partite e generazione dei problemi richieste. Le normali mosse dei bot sono calcolate localmente nel browser e non inviate a Modal. Le posizioni e le mosse dell’analisi sono trattate nella memoria del processo; i log sono conservati secondo il piano Modal.",
        privacyUrl: "https://modal.com/legal/privacy-policy"
      },
      {
        name: "Resend",
        purpose: recovery,
        privacyUrl: "https://resend.com/legal/privacy-policy"
      },
    ],
    privacyLabel: "Informativa del fornitore",
    transfer: "Vercel, Supabase, Modal o i loro subresponsabili possono trattare dati fuori dallo Spazio economico europeo, anche negli Stati Uniti o a Singapore. In assenza di una decisione di adeguatezza, i trasferimenti sono protetti dalle clausole contrattuali standard della Commissione europea ai sensi dell’articolo 46 GDPR e, ove necessario, da garanzie supplementari. Puoi chiedere al titolare informazioni sulle garanzie applicabili.",
  },
  rights: {
    title: "I tuoi diritti",
    intro: "Alle condizioni previste dalla legge, hai i seguenti diritti sui tuoi dati personali:",
    items: [
      "accesso e copia dei tuoi dati (articolo 15 GDPR);", "rettifica dei dati inesatti (articolo 16 GDPR);", "cancellazione quando ricorrono le condizioni legali (articolo 17 GDPR);", "limitazione del trattamento (articolo 18 GDPR);", "portabilità dei dati trattati con mezzi automatizzati in base a un contratto o al consenso (articolo 20 GDPR);", "opposizione in qualsiasi momento, per motivi legati alla tua situazione, al trattamento basato sull’articolo 6(1)(f) GDPR (articolo 21 GDPR);", "revoca del consenso in qualsiasi momento per i trattamenti futuri, se il trattamento si basa sul consenso; GoStone attualmente non usa tracciamento facoltativo basato sul consenso;", "reclamo a un’autorità di controllo competente per la protezione dei dati, in particolare nel paese della tua residenza abituale, del lavoro o della presunta violazione (articolo 77 GDPR).",
    ],
    contact: "Invia le richieste al contatto per la privacy indicato sopra. Potremmo chiedere informazioni necessarie per verificare la tua identità. L’esercizio dei diritti è generalmente gratuito; restano salve le eccezioni di legge.",
  },
};
