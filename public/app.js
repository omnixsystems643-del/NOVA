(() => {
  'use strict';

  const { validateProfileSchema, renderSafeMarkdownToElement } = window.NovaSecurity;

  const STORAGE_KEY = 'nova_2_0_config_v1';
  const PROFILES_KEY = 'nova_2_0_profiles_v1';
  const PREFS_KEY = 'nova_2_0_prefs_v1';
  const MAX_CLIENT_FILE_BYTES = 10 * 1024 * 1024;
  const MAX_ATTACHMENTS = 5;
  const ALLOWED_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.pdf', '.txt', '.csv', '.json', '.docx']);

  const DEFAULT_CONFIG = {
    profileName: 'NOVA SPATIAL OBSIDIAN',
    orb: {
      style: 'neural-core',
      primaryColor: '#54DFFF',
      size: 80,
      appearanceMode: 'automatic',
      stateOverrides: {
        IDLE: '#54DFFF',
        LISTENING: '#54DFFF',
        THINKING: '#887BFF',
        ANALYZING: '#54DFFF',
        SPEAKING: '#54DFFF',
        EXECUTING: '#54DFFF',
        SUCCESS: '#34D399',
        ERROR: '#F59E0B'
      }
    },
    theme: { name: 'obsidian' },
    dashboard: { layout: 'spatial-command' }
  };

  const THEMES = {
    obsidian: {
      label: { en: 'Obsidian', ar: 'أوبسيديان' },
      bgPrimary: '#080B10', bgSecondary: '#101722', bgDeep: '#0B1422',
      textPrimary: '#EDF5FC', textSecondary: '#9BAFC2',
      accentPrimary: '#54DFFF', accentSecondary: '#887BFF',
      glassBg: 'rgba(16, 23, 34, 0.68)', glassBorder: 'rgba(145, 232, 255, 0.14)'
    },
    'midnight-violet': {
      label: { en: 'Midnight Violet', ar: 'بنفسجي منتصف الليل' },
      bgPrimary: '#090812', bgSecondary: '#141126', bgDeep: '#100C24',
      textPrimary: '#F2EEFF', textSecondary: '#A8A1C7',
      accentPrimary: '#887BFF', accentSecondary: '#54DFFF',
      glassBg: 'rgba(20, 17, 38, 0.70)', glassBorder: 'rgba(167, 155, 255, 0.18)'
    },
    'arctic-slate': {
      label: { en: 'Arctic Slate', ar: 'أردواز قطبي' },
      bgPrimary: '#0A1017', bgSecondary: '#141F2B', bgDeep: '#0E1824',
      textPrimary: '#F4F8FC', textSecondary: '#9EB3C8',
      accentPrimary: '#91E8FF', accentSecondary: '#38BDF8',
      glassBg: 'rgba(20, 31, 43, 0.68)', glassBorder: 'rgba(186, 230, 253, 0.16)'
    },
    'deep-abyss': {
      label: { en: 'Deep Abyss', ar: 'الهاوية العميقة' },
      bgPrimary: '#04070B', bgSecondary: '#0A1019', bgDeep: '#060B14',
      textPrimary: '#E8F1FA', textSecondary: '#889CB0',
      accentPrimary: '#38BDF8', accentSecondary: '#818CF8',
      glassBg: 'rgba(10, 16, 25, 0.74)', glassBorder: 'rgba(125, 211, 252, 0.12)'
    }
  };

  const ORB_STYLES = {
    'neural-core': { label: { en: 'Neural Core', ar: 'النواة العصبية' }, desc: { en: '3D spherical synaptic network', ar: 'شبكة عصبية ثلاثية الأبعاد' } },
    'quantum-rings': { label: { en: 'Quantum Rings', ar: 'حلقات كمومية' }, desc: { en: 'Holographic orbital gyroscopes', ar: 'حلقات مدارية ثلاثية الأبعاد' } },
    'plasma-sphere': { label: { en: 'Plasma Sphere', ar: 'كرة البلازما' }, desc: { en: 'Flowing volumetric streams', ar: 'تدفقات حجمية مضيئة' } },
    'minimal-pulse': { label: { en: 'Minimal Pulse', ar: 'نبض بسيط' }, desc: { en: 'Clean precision geometric core', ar: 'نواة هندسية دقيقة' } }
  };

  const LAYOUTS = {
    'spatial-command': { label: { en: 'Spatial Command', ar: 'القيادة المكانية' }, desc: { en: 'Balanced central core & floating dock', ar: 'نواة مركزية متوازنة وشريط سفلي' } },
    'focused-minimal': { label: { en: 'Focused Minimal', ar: 'تركيز بسيط' }, desc: { en: 'Distraction-free orb & command bar', ar: 'نواة صافية بدون تشتيت' } },
    'telemetry-dock': { label: { en: 'Telemetry Dock', ar: 'منصة القياسات' }, desc: { en: 'Side-by-side core & readout', ar: 'النواة والمعلومات جنباً إلى جنب' } }
  };

  // ---------- Bilingual Localization ----------
  const I18N = {
    en: {
      greetingMorning: 'Good morning.',
      greetingAfternoon: 'Good afternoon.',
      greetingEvening: 'Good evening.',
      placeholder: 'Ask NOVA or issue a command...',
      coreOnline: 'AI READY',
      coreMock: 'DEMO MODE • MOCK AI',
      coreOffline: 'BACKEND OFFLINE',
      coreMisconfigured: 'CONFIG REQUIRED',
      navStudio: 'Studio',
      navApps: 'Apps',
      navDevice: 'Device',
      navMemory: 'Memory',
      navTasks: 'Tasks',
      navActivity: 'Activity',
      navSettings: 'Settings',
      newConv: 'New',
      clearConv: 'Clear',
      confirmClearConv: 'Clear all messages in this conversation?',
      stopGen: 'Stop',
      stopAudio: 'Stop Audio',
      retry: 'Retry',
      copy: 'Copy',
      copied: 'Copied',
      speak: 'Speak',
      pause: 'Pause',
      resume: 'Resume',
      send: 'Send',
      cancel: 'Cancel',
      close: 'Close',
      save: 'Save',
      add: 'Add',
      load: 'Load',
      delete: 'Delete',
      unavailableInBrowser: 'NOT AVAILABLE IN WEB VERSION',
      androidOnly: 'Requires Android native bridge',
      demoBadge: 'Demo',
      clearDemo: 'Clear Demo Items',
      clearAllData: 'Clear All Local Data',
      confirmClearAll: 'Delete all persisted conversations, tasks, memories, and activity logs?',
      cameraTitle: 'Visual Capture & Analysis',
      cameraSwitch: 'Switch Camera',
      cameraCapture: 'Capture',
      cameraRetake: 'Retake',
      cameraAnalyze: 'Confirm & Analyze',
      cameraPromptDefault: 'Analyze this captured image in detail.',
      voiceListening: 'Listening... speak now',
      voiceProcessing: 'Transcribing audio...',
      voiceDenied: 'Microphone permission denied.',
      voiceUnavailable: 'No microphone found or browser unsupported.',
      states: {
        IDLE: { label: 'IDLE', sub: 'I am ready. What would you like me to do?' },
        LISTENING: { label: 'LISTENING', sub: 'Microphone active. Speak naturally...' },
        THINKING: { label: 'THINKING', sub: 'Processing your request with the AI model...' },
        ANALYZING: { label: 'ANALYZING', sub: 'Analyzing attached image or document...' },
        SPEAKING: { label: 'SPEAKING', sub: 'Playing synthesized voice response.' },
        EXECUTING: { label: 'EXECUTING', sub: 'Executing authorized operation...' },
        SUCCESS: { label: 'SUCCESS', sub: 'Operation completed.' },
        ERROR: { label: 'ERROR', sub: 'Operation failed. Check diagnostics or retry.' }
      },
      panels: {
        studio: 'Dashboard & Orb Studio',
        apps: 'Application Launcher',
        device: 'Device Capabilities & Controls',
        memory: 'NOVA Memory',
        tasks: 'Tasks & Reminders',
        activity: 'AI Activity Timeline',
        settings: 'Settings & AI Connection',
        camera: 'Camera Vision'
      },
      aiConn: {
        title: 'AI Connection Diagnostics',
        backendStatus: 'Backend Status',
        provider: 'Provider',
        model: 'Model',
        apiKey: 'API Key',
        lastSuccess: 'Last Success',
        lastError: 'Last Error',
        latency: 'Latency',
        testBtn: 'Test Connection',
        testing: 'Testing...',
        connected: 'Connected',
        disconnected: 'Disconnected',
        configured: 'Configured',
        missing: 'Missing'
      }
    },
    ar: {
      greetingMorning: 'صباح الخير.',
      greetingAfternoon: 'مساء النور.',
      greetingEvening: 'مساء الخير.',
      placeholder: 'اسأل نوفا أو اكتب أمراً...',
      coreOnline: 'الذكاء متصل',
      coreMock: 'وضع العرض • محاكاة',
      coreOffline: 'الخادم غير متصل',
      coreMisconfigured: 'يتطلب إعداداً',
      navStudio: 'الاستوديو',
      navApps: 'التطبيقات',
      navDevice: 'الجهاز',
      navMemory: 'الذاكرة',
      navTasks: 'المهام',
      navActivity: 'النشاط',
      navSettings: 'الإعدادات',
      newConv: 'محادثة جديدة',
      clearConv: 'مسح',
      confirmClearConv: 'هل تريد مسح جميع الرسائل في هذه المحادثة؟',
      stopGen: 'إيقاف',
      stopAudio: 'إيقاف الصوت',
      retry: 'إعادة المحاولة',
      copy: 'نسخ',
      copied: 'تم النسخ',
      speak: 'استماع',
      pause: 'إيقاف مؤقت',
      resume: 'متابعة',
      send: 'إرسال',
      cancel: 'إلغاء',
      close: 'إغلاق',
      save: 'حفظ',
      add: 'إضافة',
      load: 'تحميل',
      delete: 'حذف',
      unavailableInBrowser: 'غير متاح في نسخة الويب',
      androidOnly: 'يتطلب تطبيق أندرويد الأصلي',
      demoBadge: 'تجريبي',
      clearDemo: 'مسح العناصر التجريبية',
      clearAllData: 'مسح جميع البيانات المحلية',
      confirmClearAll: 'هل تريد حذف جميع المحادثات والمهام والذكريات وسجل النشاط؟',
      cameraTitle: 'الالتقاط والتحليل البصري',
      cameraSwitch: 'تبديل الكاميرا',
      cameraCapture: 'التقاط صورة',
      cameraRetake: 'إعادة الالتقاط',
      cameraAnalyze: 'تأكيد وتحليل',
      cameraPromptDefault: 'حلّل هذه الصورة الملتقطة بالتفصيل.',
      voiceListening: 'جارٍ الاستماع... تحدث الآن',
      voiceProcessing: 'جارٍ تحويل الصوت إلى نص...',
      voiceDenied: 'تم رفض إذن الميكروفون.',
      voiceUnavailable: 'لا يوجد ميكروفون أو المتصفح لا يدعم التسجيل.',
      states: {
        IDLE: { label: 'جاهز', sub: 'أنا جاهزة. بماذا تود أن أبدأ؟' },
        LISTENING: { label: 'استماع', sub: 'الميكروفون نشط. تحدث بشكل طبيعي...' },
        THINKING: { label: 'تفكير', sub: 'جارٍ معالجة طلبك عبر نموذج الذكاء الاصطناعي...' },
        ANALYZING: { label: 'تحليل', sub: 'جارٍ تحليل الصورة أو الملف المرفق...' },
        SPEAKING: { label: 'تحدث', sub: 'جارٍ تشغيل الرد الصوتي.' },
        EXECUTING: { label: 'تنفيذ', sub: 'جارٍ تنفيذ العملية المصرح بها...' },
        SUCCESS: { label: 'تم بنجاح', sub: 'اكتملت العملية بنجاح.' },
        ERROR: { label: 'خطأ', sub: 'تعذر إتمام العملية. تحقق من التشخيص أو أعد المحاولة.' }
      },
      panels: {
        studio: 'استوديو لوحة التحكم والنواة',
        apps: 'مشغّل التطبيقات',
        device: 'قدرات والتحكم بالجهاز',
        memory: 'ذاكرة نوفا',
        tasks: 'المهام والتذكيرات',
        activity: 'سجل نشاط الذكاء',
        settings: 'الإعدادات واتصال الذكاء',
        camera: 'رؤية الكاميرا'
      },
      aiConn: {
        title: 'تشخيص اتصال الذكاء الاصطناعي',
        backendStatus: 'حالة الخادم',
        provider: 'المزوّد',
        model: 'النموذج',
        apiKey: 'مفتاح API',
        lastSuccess: 'آخر نجاح',
        lastError: 'آخر خطأ',
        latency: 'زمن الاستجابة',
        testBtn: 'اختبار الاتصال',
        testing: 'جارٍ الاختبار...',
        connected: 'متصل',
        disconnected: 'غير متصل',
        configured: 'مُعد',
        missing: 'مفقود'
      }
    }
  };

  function deepClone(o) { return JSON.parse(JSON.stringify(o)); }

  function loadPersistedConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const check = validateProfileSchema(parsed, DEFAULT_CONFIG);
        if (check.valid) return check.config;
      }
    } catch (_) {}
    const init = deepClone(DEFAULT_CONFIG);
    savePersistedConfig(init);
    return init;
  }

  function savePersistedConfig(cfg) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
    } catch (err) {
      showTransientResponse('Storage warning: unable to persist configuration.');
    }
  }

  function loadPrefs() {
    try {
      const p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
      return {
        lang: p.lang === 'ar' ? 'ar' : 'en',
        particlesEnabled: p.particlesEnabled !== false,
        reduceMotion: Boolean(p.reduceMotion || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
        soundEnabled: p.soundEnabled !== false,
        ttsAutoPlay: Boolean(p.ttsAutoPlay),
        ttsRate: Number(p.ttsRate) || 1.0,
        ttsVolume: Number(p.ttsVolume) ?? 1.0,
        ttsVoiceURI: p.ttsVoiceURI || ''
      };
    } catch (_) {
      return { lang: 'en', particlesEnabled: true, reduceMotion: false, soundEnabled: true, ttsAutoPlay: false, ttsRate: 1.0, ttsVolume: 1.0, ttsVoiceURI: '' };
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({
        lang: appState.lang,
        particlesEnabled: appState.particlesEnabled,
        reduceMotion: appState.reduceMotion,
        soundEnabled: appState.soundEnabled,
        ttsAutoPlay: appState.ttsAutoPlay,
        ttsRate: appState.ttsRate,
        ttsVolume: appState.ttsVolume,
        ttsVoiceURI: appState.ttsVoiceURI
      }));
    } catch (_) {}
  }

  const userConfig = loadPersistedConfig();
  const prefs = loadPrefs();

  const appState = {
    ...prefs,
    aiState: 'IDLE',
    activePanel: null,
    studioTab: 'dashboard',
    frameMode: 'auto',
    conversations: [],
    activeConversationId: null,
    messages: [],
    pendingAttachments: [],
    isGenerating: false,
    activeRequestId: null,
    activeAbortController: null,
    lastFailedPayload: null,
    health: {
      backendConnected: false,
      configValid: false,
      provider: null,
      model: null,
      apiKeyConfigured: false,
      diagnostics: null,
      lastTestResult: null
    },
    memories: [],
    tasks: [],
    activities: []
  };

  // ---------- DOM Refs ----------
  const deviceShell = document.getElementById('deviceShell');
  const coreStage = document.getElementById('coreStage');
  const greetingText = document.getElementById('greetingText');
  const contextSubtext = document.getElementById('contextSubtext');
  const stateBadgeText = document.getElementById('stateBadgeText');
  const sysDot = document.getElementById('sysDot');
  const sysPillLabel = document.getElementById('sysPillLabel');
  const statusLine = document.getElementById('statusLine');
  const orbAmbientGlow = document.getElementById('orbAmbientGlow');
  const responsePill = document.getElementById('responsePill');
  const responseText = document.getElementById('responseText');
  const cmdInput = document.getElementById('cmdInput');
  const commandForm = document.getElementById('commandForm');
  const sendBtn = document.getElementById('sendBtn');
  const micBtn = document.getElementById('micBtn');
  const attachBtn = document.getElementById('attachBtn');
  const filePicker = document.getElementById('filePicker');
  const attachList = document.getElementById('attachList');
  const cameraBtn = document.getElementById('cameraBtn');
  const overlayBackdrop = document.getElementById('overlayBackdrop');
  const panelTitle = document.getElementById('panelTitle');
  const panelBody = document.getElementById('panelBody');

  const conversationPanel = document.getElementById('conversationPanel');
  const convSelect = document.getElementById('convSelect');
  const newConvBtn = document.getElementById('newConvBtn');
  const clearConvBtn = document.getElementById('clearConvBtn');
  const stopGenBtn = document.getElementById('stopGenBtn');
  const stopTtsBtn = document.getElementById('stopTtsBtn');
  const convMessagesEl = document.getElementById('convMessages');
  const convErrorBanner = document.getElementById('convErrorBanner');
  const convErrorText = document.getElementById('convErrorText');
  const retryMsgBtn = document.getElementById('retryMsgBtn');

  const voiceBar = document.getElementById('voiceBar');
  const voiceTranscriptInput = document.getElementById('voiceTranscriptInput');
  const voiceSendBtn = document.getElementById('voiceSendBtn');
  const voiceStopBtn = document.getElementById('voiceStopBtn');
  const voiceClearBtn = document.getElementById('voiceClearBtn');
  const voiceCancelBtn = document.getElementById('voiceCancelBtn');

  // ---------- Audio Micro-Feedback ----------
  let feedbackAudioCtx = null;
  function playTone(freq = 520, duration = 0.06, type = 'sine', gainVal = 0.025) {
    if (!appState.soundEnabled) return;
    try {
      if (!feedbackAudioCtx) feedbackAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (feedbackAudioCtx.state === 'suspended') feedbackAudioCtx.resume();
      const osc = feedbackAudioCtx.createOscillator();
      const gain = feedbackAudioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, feedbackAudioCtx.currentTime);
      gain.gain.setValueAtTime(gainVal, feedbackAudioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, feedbackAudioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(feedbackAudioCtx.destination);
      osc.start();
      osc.stop(feedbackAudioCtx.currentTime + duration);
    } catch (_) {}
  }

  // ---------- Helpers ----------
  function t(keyPath) {
    const parts = keyPath.split('.');
    let cur = I18N[appState.lang];
    for (const p of parts) cur = cur?.[p];
    return cur ?? keyPath;
  }

  function hexToRgb(hex) {
    const clean = (hex || '#54DFFF').replace('#', '');
    const n = parseInt(clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function getActiveStateHex(state) {
    const mode = userConfig.orb.appearanceMode || 'automatic';
    const base = userConfig.orb.primaryColor || '#54DFFF';
    if (mode === 'custom') {
      return (userConfig.orb.stateOverrides && userConfig.orb.stateOverrides[state]) || base;
    }
    if (state === 'SUCCESS') return '#34D399';
    if (state === 'ERROR') return '#F87171';
    if (state === 'THINKING' && (mode === 'automatic' || mode === 'hybrid')) return '#887BFF';
    return base;
  }

  let transientTimer = null;
  function showTransientResponse(msg) {
    responseText.textContent = msg;
    responsePill.classList.add('visible');
    clearTimeout(transientTimer);
    transientTimer = setTimeout(() => responsePill.classList.remove('visible'), 5200);
  }

  let stateRecoverTimer = null;
  function setAIState(nextState, autoRecoverToIdleMs = 0) {
    clearTimeout(stateRecoverTimer);
    appState.aiState = nextState;
    const dict = I18N[appState.lang];
    const info = dict.states[nextState] || dict.states.IDLE;
    const hex = getActiveStateHex(nextState);
    const [r, g, b] = hexToRgb(hex);

    stateBadgeText.textContent = info.label;
    statusLine.style.color = hex;
    orbAmbientGlow.style.background = `radial-gradient(circle, rgba(${r},${g},${b},0.18) 0%, rgba(136,123,255,0.05) 45%, transparent 72%)`;
    contextSubtext.textContent = info.sub;

    document.querySelectorAll('.state-chip').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.state === nextState);
    });
    micBtn.classList.toggle('active', nextState === 'LISTENING');

    if (autoRecoverToIdleMs > 0) {
      stateRecoverTimer = setTimeout(() => {
        if (appState.aiState === nextState && !appState.isGenerating && !micActive && !ttsSpeaking) {
          setAIState('IDLE');
        }
      }, autoRecoverToIdleMs);
    }
  }

  async function logActivity(state, text) {
    const now = new Date();
    const entry = {
      id: 'act_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      time: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
      createdAt: now.getTime(),
      state,
      text: String(text).slice(0, 200)
    };
    appState.activities.unshift(entry);
    if (appState.activities.length > 30) appState.activities.pop();
    try { await window.NovaDB.putItem('activities', entry); } catch (_) {}
  }

  function applyConfigToLiveUI() {
    const root = document.documentElement;
    const th = THEMES[userConfig.theme.name] || THEMES.obsidian;
    root.style.setProperty('--bg-primary', th.bgPrimary);
    root.style.setProperty('--bg-secondary', th.bgSecondary);
    root.style.setProperty('--bg-deep', th.bgDeep);
    root.style.setProperty('--text-primary', th.textPrimary);
    root.style.setProperty('--text-secondary', th.textSecondary);
    root.style.setProperty('--accent-primary', userConfig.orb.primaryColor || th.accentPrimary);
    root.style.setProperty('--accent-secondary', th.accentSecondary);
    root.style.setProperty('--glass-bg', th.glassBg);
    root.style.setProperty('--glass-border', th.glassBorder);
    root.style.setProperty('--orb-size-pct', String(userConfig.orb.size));

    deviceShell.classList.remove('layout-spatial-command', 'layout-focused-minimal', 'layout-telemetry-dock');
    deviceShell.classList.add(`layout-${userConfig.dashboard.layout}`);

    savePersistedConfig(userConfig);
    setAIState(appState.aiState);
  }

  // ---------- Honest Hardware Telemetry & Clock ----------
  function updateClock() {
    const now = new Date();
    const locale = appState.lang === 'ar' ? 'ar-AE' : 'en-US';
    document.getElementById('clockText').textContent = now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false });
    document.getElementById('dateText').textContent = now.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' });
    const h = now.getHours();
    const dict = I18N[appState.lang];
    greetingText.textContent = h < 12 ? dict.greetingMorning : h < 18 ? dict.greetingAfternoon : dict.greetingEvening;
  }

  function updateNetworkTelemetry() {
    const netText = document.getElementById('netText');
    if (!navigator.onLine) {
      netText.textContent = appState.lang === 'ar' ? 'غير متصل' : 'OFFLINE';
      return;
    }
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn && conn.effectiveType) {
      netText.textContent = String(conn.effectiveType).toUpperCase();
    } else {
      netText.textContent = appState.lang === 'ar' ? 'متصل' : 'ONLINE';
    }
  }

  function initTelemetry() {
    updateClock();
    setInterval(updateClock, 15000);
    updateNetworkTelemetry();
    window.addEventListener('online', updateNetworkTelemetry);
    window.addEventListener('offline', updateNetworkTelemetry);
    navigator.connection?.addEventListener?.('change', updateNetworkTelemetry);

    const batEl = document.getElementById('batteryText');
    if (window.NovaAndroidBridge?.getBatteryLevel) {
      try {
        const lvl = window.NovaAndroidBridge.getBatteryLevel();
        batEl.textContent = lvl >= 0 ? `${lvl}%` : 'N/A';
      } catch (_) { batEl.textContent = 'N/A'; }
    } else if (navigator.getBattery) {
      navigator.getBattery().then(b => {
        const setBat = () => { batEl.textContent = Math.round(b.level * 100) + '%'; };
        setBat();
        b.addEventListener('levelchange', setBat);
      }).catch(() => { batEl.textContent = 'N/A'; });
    } else {
      batEl.textContent = 'N/A';
    }
  }

  // ---------- Backend Health & Diagnostics ----------
  function updateSystemStatusPill() {
    const dict = I18N[appState.lang];
    if (!appState.health.backendConnected) {
      sysPillLabel.textContent = dict.coreOffline;
      sysDot.style.background = '#F87171';
      sysDot.style.boxShadow = '0 0 8px #F87171';
    } else if (!appState.health.configValid) {
      sysPillLabel.textContent = dict.coreMisconfigured;
      sysDot.style.background = '#F59E0B';
      sysDot.style.boxShadow = '0 0 8px #F59E0B';
    } else if (appState.health.mockMode) {
      sysPillLabel.textContent = dict.coreMock;
      sysDot.style.background = '#F59E0B';
      sysDot.style.boxShadow = '0 0 8px #F59E0B';
    } else {
      sysPillLabel.textContent = dict.coreOnline;
      sysDot.style.background = '#34D399';
      sysDot.style.boxShadow = '0 0 8px #34D399';
    }
  }

  async function refreshBackendHealth() {
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      const data = await res.json();
      appState.health = {
        ...appState.health,
        backendConnected: Boolean(res.ok && data.backendConnected),
        configValid: Boolean(data.configValid),
        mockMode: Boolean(data.mockMode),
        provider: data.provider || null,
        model: data.model || null,
        apiKeyConfigured: Boolean(data.apiKeyConfigured),
        diagnostics: data.diagnostics || null,
        configIssues: data.configIssues || []
      };
    } catch (_) {
      appState.health.backendConnected = false;
      appState.health.configValid = false;
    }
    updateSystemStatusPill();
    if (appState.activePanel === 'settings') renderPanel('settings');
  }

  // ---------- Persistence & Conversations ----------
  async function loadPersistedData() {
    try {
      const [convs, tasks, memories, activities] = await Promise.all([
        window.NovaDB.getAll('conversations'),
        window.NovaDB.getAll('tasks'),
        window.NovaDB.getAll('memories'),
        window.NovaDB.getAll('activities')
      ]);

      appState.conversations = convs.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      appState.tasks = tasks.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      appState.memories = memories.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      appState.activities = activities.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 30);

      // Seed clearly-marked Demo items ONLY if database is completely empty
      const seededFlag = localStorage.getItem('nova_2_0_demo_seeded');
      if (!seededFlag && appState.tasks.length === 0 && appState.memories.length === 0) {
        const now = Date.now();
        const demoMem = { id: 'demo_m1', title: 'Active Profile', detail: userConfig.profileName, tag: 'Demo', isDemo: true, createdAt: now };
        const demoTask = { id: 'demo_t1', text: 'Test AI Connection in Settings', done: false, isDemo: true, createdAt: now };
        await window.NovaDB.putItem('memories', demoMem);
        await window.NovaDB.putItem('tasks', demoTask);
        appState.memories.push(demoMem);
        appState.tasks.push(demoTask);
        localStorage.setItem('nova_2_0_demo_seeded', '1');
      }

      if (appState.conversations.length > 0) {
        await selectConversation(appState.conversations[0].id);
      } else {
        await createNewConversation(false);
      }
    } catch (err) {
      showTransientResponse('IndexedDB unavailable; running in session-only mode.');
      await createNewConversation(false);
    }
  }

  async function createNewConversation(switchAndRender = true) {
    const now = Date.now();
    const conv = {
      id: `conv_${now}_${Math.random().toString(36).slice(2, 6)}`,
      title: appState.lang === 'ar' ? 'محادثة جديدة' : 'New Conversation',
      createdAt: now,
      updatedAt: now
    };
    appState.conversations.unshift(conv);
    appState.activeConversationId = conv.id;
    appState.messages = [];
    try { await window.NovaDB.putItem('conversations', conv); } catch (_) {}
    if (switchAndRender) {
      renderConversationSelect();
      renderMessages();
    }
  }

  async function selectConversation(convId) {
    appState.activeConversationId = convId;
    try {
      appState.messages = await window.NovaDB.getMessagesByConversation(convId);
    } catch (_) {
      appState.messages = [];
    }
    renderConversationSelect();
    renderMessages();
  }

  function renderConversationSelect() {
    convSelect.textContent = '';
    for (const c of appState.conversations) {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.title || 'Conversation';
      if (c.id === appState.activeConversationId) opt.selected = true;
      convSelect.appendChild(opt);
    }
  }

  function isUserNearBottom(el) {
    return el.scrollHeight - el.scrollTop - el.clientHeight < 64;
  }

  function renderMessages(forceScroll = false) {
    const shouldScroll = forceScroll || isUserNearBottom(convMessagesEl);
    const hasMessages = appState.messages.length > 0;
    conversationPanel.classList.toggle('open', hasMessages);
    coreStage.classList.toggle('has-chat', hasMessages);

    convMessagesEl.textContent = '';

    for (const msg of appState.messages) {
      const row = document.createElement('div');
      row.className = `msg-row ${msg.role}`;

      const bubble = document.createElement('div');
      bubble.className = 'msg-bubble';

      if (Array.isArray(msg.attachments) && msg.attachments.length > 0) {
        const attRow = document.createElement('div');
        attRow.className = 'msg-att-row';
        for (const att of msg.attachments) {
          if (att.kind === 'image' && att.base64) {
            const img = document.createElement('img');
            img.className = 'msg-att-thumb';
            img.src = `data:${att.mimeType};base64,${att.base64}`;
            img.alt = att.name;
            attRow.appendChild(img);
          } else {
            const badge = document.createElement('span');
            badge.className = 'msg-att-badge';
            badge.textContent = att.name;
            attRow.appendChild(badge);
          }
        }
        bubble.appendChild(attRow);
      }

      const contentBox = document.createElement('div');
      if (msg.role === 'assistant') {
        renderSafeMarkdownToElement(contentBox, msg.content || '...', t('copy'));
      } else {
        contentBox.textContent = msg.content || '';
      }
      bubble.appendChild(contentBox);

      const meta = document.createElement('div');
      meta.className = 'msg-meta';
      const timeSpan = document.createElement('span');
      timeSpan.textContent = new Date(msg.createdAt || Date.now()).toLocaleTimeString(
        appState.lang === 'ar' ? 'ar-AE' : 'en-US',
        { hour: '2-digit', minute: '2-digit' }
      );
      meta.appendChild(timeSpan);

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'msg-tool-btn';
      copyBtn.textContent = t('copy');
      copyBtn.addEventListener('click', () => {
        navigator.clipboard?.writeText(msg.content || '').catch(() => {});
        copyBtn.textContent = t('copied');
        setTimeout(() => { copyBtn.textContent = t('copy'); }, 1400);
      });
      meta.appendChild(copyBtn);

      if (msg.role === 'assistant' && msg.isMock) {
        const mockBadge = document.createElement('span');
        mockBadge.className = 'status-tag warn';
        mockBadge.textContent = 'MOCK AI';
        meta.appendChild(mockBadge);
      }

      if (msg.role === 'assistant' && msg.content) {
        const speakBtn = document.createElement('button');
        speakBtn.type = 'button';
        speakBtn.className = 'msg-tool-btn';
        speakBtn.textContent = t('speak');
        speakBtn.addEventListener('click', () => speakText(msg.content));
        meta.appendChild(speakBtn);
      }

      row.append(bubble, meta);
      convMessagesEl.appendChild(row);
    }

    if (shouldScroll) {
      convMessagesEl.scrollTop = convMessagesEl.scrollHeight;
    }
  }

  // ---------- Real AI Chat Submission & Streaming ----------
  function showChatError(msgText) {
    convErrorText.textContent = msgText;
    convErrorBanner.classList.add('visible');
    conversationPanel.classList.add('open');
    coreStage.classList.add('has-chat');
  }

  function hideChatError() {
    convErrorBanner.classList.remove('visible');
    convErrorText.textContent = '';
  }

  function setGeneratingUI(active) {
    appState.isGenerating = active;
    stopGenBtn.style.display = active ? 'inline-block' : 'none';
    sendBtn.classList.toggle('stop', active);
  }

  function stopGeneration() {
    if (appState.activeAbortController) {
      appState.activeAbortController.abort();
      appState.activeAbortController = null;
    }
    setGeneratingUI(false);
    setAIState('IDLE');
  }

  async function submitChatMessage({ textOverride = null, attachmentsOverride = null } = {}) {
    if (appState.isGenerating) return;

    const rawText = textOverride !== null ? textOverride : cmdInput.value;
    const text = rawText.trim();
    const atts = attachmentsOverride !== null ? attachmentsOverride : appState.pendingAttachments.filter(a => a.status === 'ready');

    if (!text && atts.length === 0) return;

    // Reject if any attachment is still uploading
    if (appState.pendingAttachments.some(a => a.status === 'uploading')) {
      showTransientResponse(appState.lang === 'ar' ? 'يرجى انتظار اكتمال رفع المرفقات.' : 'Please wait for attachments to finish uploading.');
      return;
    }

    hideChatError();
    playTone(540, 0.05);

    const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    appState.activeRequestId = requestId;
    const abortController = new AbortController();
    appState.activeAbortController = abortController;
    setGeneratingUI(true);

    const hasMedia = atts.length > 0;
    setAIState(hasMedia ? 'ANALYZING' : 'THINKING');

    const convId = appState.activeConversationId;
    const userMsg = {
      id: `msg_${Date.now()}_u`,
      conversationId: convId,
      role: 'user',
      content: text,
      attachments: atts.map(a => ({
        name: a.name,
        mimeType: a.mimeType,
        kind: a.kind,
        base64: a.base64,
        extractedText: a.extractedText
      })),
      createdAt: Date.now()
    };

    // Build history payload BEFORE mutating UI permanently, or append optimistically and rollback on failure
    const historyPayload = [...appState.messages, userMsg].map(m => ({
      role: m.role,
      content: m.content,
      attachments: m.attachments
    }));

    // Preserve unsent input in case of failure
    const savedInputText = cmdInput.value;
    const savedPendingAtts = [...appState.pendingAttachments];

    // Optimistic display
    appState.messages.push(userMsg);
    const assistantMsg = {
      id: `msg_${Date.now() + 1}_a`,
      conversationId: convId,
      role: 'assistant',
      content: '',
      createdAt: Date.now() + 1
    };
    appState.messages.push(assistantMsg);
    renderMessages(true);

    // Clear input optimistically only after saving rollback state
    if (textOverride === null) {
      cmdInput.value = '';
      autoResizeInput();
    }
    if (attachmentsOverride === null) {
      appState.pendingAttachments = [];
      renderAttachments();
    }

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: convId,
          language: appState.lang,
          messages: historyPayload,
          stream: true
        }),
        signal: abortController.signal
      });

      // Ignore stale responses if superseded
      if (appState.activeRequestId !== requestId) return;

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok && contentType.includes('application/json')) {
        const errData = await res.json();
        throw new Error(errData?.error?.message || `HTTP ${res.status}`);
      }

      if (contentType.includes('text/event-stream')) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';
        let currentEvent = 'message';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (appState.activeRequestId !== requestId) return;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (line.startsWith('event:')) {
              currentEvent = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              const rawJson = line.slice(5).trim();
              if (!rawJson) continue;
              let payload;
              try { payload = JSON.parse(rawJson); } catch (_) { continue; }

              if (currentEvent === 'delta' && typeof payload.delta === 'string') {
                assistantMsg.content += payload.delta;
                renderMessages(false);
              } else if (currentEvent === 'error') {
                throw new Error(payload?.error?.message || 'AI provider error');
              } else if (currentEvent === 'done' && payload?.message?.content) {
                assistantMsg.content = payload.message.content;
                assistantMsg.isMock = Boolean(payload.isMock || payload.message.isMock);
                renderMessages(false);
              }
            }
          }
        }
      } else {
        const data = await res.json();
        if (!data.success) throw new Error(data?.error?.message || 'AI request failed');
        assistantMsg.content = data.message.content;
        assistantMsg.isMock = Boolean(data.isMock || data.message.isMock);
        renderMessages(false);
      }

      if (!assistantMsg.content.trim()) {
        throw new Error(appState.lang === 'ar' ? 'أعاد المزوّد استجابة فارغة.' : 'AI provider returned an empty response.');
      }

      // Persist both messages and update conversation title
      const conv = appState.conversations.find(c => c.id === convId);
      if (conv) {
        if (conv.title === 'New Conversation' || conv.title === 'محادثة جديدة') {
          conv.title = (text || atts[0]?.name || 'Conversation').slice(0, 42);
        }
        conv.updatedAt = Date.now();
        await window.NovaDB.putItem('conversations', conv).catch(() => {});
        renderConversationSelect();
      }
      await window.NovaDB.putItem('messages', userMsg).catch(() => {});
      await window.NovaDB.putItem('messages', assistantMsg).catch(() => {});
      await logActivity('SUCCESS', `AI replied (${assistantMsg.content.length} chars)`);

      appState.lastFailedPayload = null;
      setGeneratingUI(false);
      refreshBackendHealth();

      if (appState.ttsAutoPlay) {
        speakText(assistantMsg.content);
      } else {
        setAIState('SUCCESS', 2000);
      }
    } catch (err) {
      if (appState.activeRequestId !== requestId) return;
      setGeneratingUI(false);

      // Remove failed empty assistant placeholder & rollback user message so user can retry cleanly
      appState.messages = appState.messages.filter(m => m.id !== userMsg.id && m.id !== assistantMsg.id);
      renderMessages(false);

      if (err.name === 'AbortError') {
        setAIState('IDLE');
        return;
      }

      // Restore unsent text & attachments so nothing is lost
      if (textOverride === null && !cmdInput.value.trim()) {
        cmdInput.value = savedInputText;
        autoResizeInput();
      }
      if (attachmentsOverride === null && appState.pendingAttachments.length === 0) {
        appState.pendingAttachments = savedPendingAtts;
        renderAttachments();
      }

      const errMsg = err.message === 'Failed to fetch'
        ? (appState.lang === 'ar' ? 'تعذر الاتصال بالخادم الخلفي لـ NOVA.' : 'Backend connection failed. Ensure the NOVA server is running.')
        : err.message;

      appState.lastFailedPayload = { text, atts };
      setAIState('ERROR', 4000);
      showChatError(errMsg);
      await logActivity('ERROR', errMsg);
      refreshBackendHealth();
    }
  }

  // ---------- Input Behavior ----------
  function autoResizeInput() {
    cmdInput.style.height = 'auto';
    const nextH = Math.min(cmdInput.scrollHeight, 110);
    cmdInput.style.height = nextH + 'px';
    cmdInput.style.overflowY = cmdInput.scrollHeight > 110 ? 'auto' : 'hidden';
  }

  cmdInput.addEventListener('input', autoResizeInput);
  cmdInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!appState.isGenerating) submitChatMessage();
    }
  });

  commandForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (appState.isGenerating) {
      stopGeneration();
    } else {
      submitChatMessage();
    }
  });

  stopGenBtn.addEventListener('click', stopGeneration);
  retryMsgBtn.addEventListener('click', () => {
    if (appState.lastFailedPayload) {
      submitChatMessage({
        textOverride: appState.lastFailedPayload.text,
        attachmentsOverride: appState.lastFailedPayload.atts
      });
    } else {
      submitChatMessage();
    }
  });

  convSelect.addEventListener('change', (e) => selectConversation(e.target.value));
  newConvBtn.addEventListener('click', () => createNewConversation(true));
  clearConvBtn.addEventListener('click', async () => {
    if (!window.confirm(t('confirmClearConv'))) return;
    await window.NovaDB.deleteConversationAndMessages(appState.activeConversationId).catch(() => {});
    appState.conversations = appState.conversations.filter(c => c.id !== appState.activeConversationId);
    if (appState.conversations.length > 0) {
      await selectConversation(appState.conversations[0].id);
    } else {
      await createNewConversation(true);
    }
  });

  // ---------- Real File Attachment System ----------
  function renderAttachments() {
    attachList.textContent = '';
    attachList.classList.toggle('visible', appState.pendingAttachments.length > 0);
    for (const att of appState.pendingAttachments) {
      const chip = document.createElement('div');
      chip.className = `attach-chip ${att.status === 'error' ? 'error' : ''}`;

      if (att.previewUrl) {
        const img = document.createElement('img');
        img.src = att.previewUrl;
        img.alt = att.name;
        chip.appendChild(img);
      }

      const label = document.createElement('span');
      const kb = Math.max(1, Math.round((att.size || 0) / 1024));
      const statusSuffix = att.status === 'uploading' ? ' (uploading...)' : att.status === 'error' ? ` (${att.error})` : ` (${kb} KB)`;
      label.textContent = `${att.name}${statusSuffix}`;
      chip.appendChild(label);

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.textContent = '×';
      rmBtn.style.cssText = 'background:none;border:none;color:inherit;cursor:pointer;font-weight:700;';
      rmBtn.addEventListener('click', () => {
        appState.pendingAttachments = appState.pendingAttachments.filter(x => x.id !== att.id);
        renderAttachments();
      });
      chip.appendChild(rmBtn);
      attachList.appendChild(chip);
    }
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read file.'));
      reader.readAsDataURL(file);
    });
  }

  async function handleFilesSelected(fileList) {
    for (const file of Array.from(fileList)) {
      if (appState.pendingAttachments.length >= MAX_ATTACHMENTS) {
        showTransientResponse(appState.lang === 'ar' ? `الحد الأقصى ${MAX_ATTACHMENTS} مرفقات.` : `Maximum ${MAX_ATTACHMENTS} attachments allowed.`);
        break;
      }

      const ext = ('.' + (file.name.split('.').pop() || '')).toLowerCase();
      const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const entry = {
        id,
        name: file.name,
        size: file.size,
        mimeType: file.type,
        status: 'uploading',
        previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : null
      };

      if (!ALLOWED_EXTS.has(ext)) {
        entry.status = 'error';
        entry.error = appState.lang === 'ar' ? 'صيغة غير مدعومة' : 'Unsupported type';
        appState.pendingAttachments.push(entry);
        renderAttachments();
        continue;
      }
      if (file.size > MAX_CLIENT_FILE_BYTES) {
        entry.status = 'error';
        entry.error = appState.lang === 'ar' ? 'أكبر من 10MB' : 'Exceeds 10MB';
        appState.pendingAttachments.push(entry);
        renderAttachments();
        continue;
      }

      appState.pendingAttachments.push(entry);
      renderAttachments();

      try {
        const dataUrl = await fileToBase64(file);
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: file.name, base64: dataUrl })
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data?.error?.message || 'Upload failed');
        }
        entry.status = 'ready';
        entry.kind = data.file.kind;
        entry.mimeType = data.file.mimeType;
        entry.base64 = data.file.base64;
        entry.extractedText = data.file.extractedText;
      } catch (err) {
        entry.status = 'error';
        entry.error = err.message;
      }
      renderAttachments();
    }
  }

  attachBtn.addEventListener('click', () => filePicker.click());
  filePicker.addEventListener('change', (e) => {
    if (e.target.files?.length) handleFilesSelected(e.target.files);
    filePicker.value = '';
  });

  // ---------- Real Voice Input (SpeechRecognition + MediaRecorder Fallback) ----------
  let micStream = null;
  let micAudioCtx = null;
  let analyser = null;
  let analyserBuffer = null;
  let micActive = false;
  let speechRec = null;
  let mediaRecorder = null;
  let recordedChunks = [];

  function cleanupMicHardware() {
    micActive = false;
    if (speechRec) {
      try { speechRec.onresult = null; speechRec.onerror = null; speechRec.onend = null; speechRec.stop(); } catch (_) {}
      speechRec = null;
    }
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      try { mediaRecorder.stop(); } catch (_) {}
    }
    mediaRecorder = null;
    if (micStream) {
      micStream.getTracks().forEach(tr => tr.stop());
      micStream = null;
    }
    if (micAudioCtx) {
      try { micAudioCtx.close(); } catch (_) {}
      micAudioCtx = null;
    }
    analyser = null;
    analyserBuffer = null;
  }

  async function startVoiceInput() {
    if (micActive) {
      stopVoiceInput();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setAIState('ERROR', 3000);
      showTransientResponse(t('voiceUnavailable'));
      return;
    }

    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      cleanupMicHardware();
      setAIState('ERROR', 3500);
      showTransientResponse(err.name === 'NotAllowedError' ? t('voiceDenied') : t('voiceUnavailable'));
      return;
    }

    // Only activate LISTENING after mic access succeeds
    micActive = true;
    setAIState('LISTENING');
    voiceTranscriptInput.value = '';
    voiceTranscriptInput.placeholder = t('voiceListening');
    voiceBar.classList.add('visible');

    try {
      micAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const src = micAudioCtx.createMediaStreamSource(micStream);
      analyser = micAudioCtx.createAnalyser();
      analyser.fftSize = 64;
      analyserBuffer = new Uint8Array(analyser.frequencyBinCount);
      src.connect(analyser);
    } catch (_) {}

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec) {
      speechRec = new SpeechRec();
      speechRec.lang = appState.lang === 'ar' ? 'ar-SA' : 'en-US';
      speechRec.interimResults = true;
      speechRec.continuous = true;

      let finalTranscript = '';
      speechRec.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalTranscript += piece + ' ';
          else interim += piece;
        }
        voiceTranscriptInput.value = (finalTranscript + interim).trim();
      };
      speechRec.onerror = (ev) => {
        if (ev.error !== 'aborted' && ev.error !== 'no-speech') {
          showTransientResponse(`Speech error: ${ev.error}`);
        }
      };
      speechRec.onend = () => {
        if (micActive) stopVoiceInput();
      };
      try { speechRec.start(); } catch (_) {}
    } else if (typeof MediaRecorder !== 'undefined') {
      recordedChunks = [];
      mediaRecorder = new MediaRecorder(micStream);
      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordedChunks.push(ev.data);
      };
      mediaRecorder.onstop = async () => {
        if (!recordedChunks.length) return;
        const blob = new Blob(recordedChunks, { type: mediaRecorder?.mimeType || 'audio/webm' });
        recordedChunks = [];
        voiceTranscriptInput.placeholder = t('voiceProcessing');
        try {
          const b64 = await fileToBase64(blob);
          const res = await fetch('/api/stt', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: b64, mimeType: blob.type, language: appState.lang })
          });
          const data = await res.json();
          if (!res.ok || !data.success) throw new Error(data?.error?.message || 'Transcription failed');
          voiceTranscriptInput.value = data.text;
        } catch (err) {
          showTransientResponse(err.message);
        }
      };
      mediaRecorder.start();
    } else {
      cleanupMicHardware();
      voiceBar.classList.remove('visible');
      setAIState('ERROR', 3000);
      showTransientResponse(t('voiceUnavailable'));
    }
  }

  function stopVoiceInput() {
    cleanupMicHardware();
    if (!appState.isGenerating) setAIState('IDLE');
  }

  micBtn.addEventListener('click', startVoiceInput);
  voiceStopBtn.addEventListener('click', stopVoiceInput);
  voiceClearBtn.addEventListener('click', () => { voiceTranscriptInput.value = ''; });
  voiceCancelBtn.addEventListener('click', () => {
    stopVoiceInput();
    voiceTranscriptInput.value = '';
    voiceBar.classList.remove('visible');
  });
  voiceSendBtn.addEventListener('click', () => {
    const text = voiceTranscriptInput.value.trim();
    stopVoiceInput();
    voiceBar.classList.remove('visible');
    if (text) {
      submitChatMessage({ textOverride: text });
    }
  });

  // ---------- Real Text-to-Speech (TTS) ----------
  let ttsSpeaking = false;
  function speakText(rawText) {
    if (!('speechSynthesis' in window)) {
      showTransientResponse('Text-to-speech is not supported in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    const clean = String(rawText || '').replace(/```[\s\S]*?```/g, ' ').replace(/[#*`]/g, '').trim();
    if (!clean) return;

    const utter = new SpeechSynthesisUtterance(clean);
    const hasArabic = /[\u0600-\u06FF]/.test(clean);
    utter.lang = hasArabic ? 'ar-SA' : 'en-US';
    utter.rate = appState.ttsRate;
    utter.volume = appState.ttsVolume;

    const voices = window.speechSynthesis.getVoices();
    if (appState.ttsVoiceURI) {
      const chosen = voices.find(v => v.voiceURI === appState.ttsVoiceURI);
      if (chosen) utter.voice = chosen;
    } else {
      const langPrefix = hasArabic ? 'ar' : 'en';
      const match = voices.find(v => v.lang.toLowerCase().startsWith(langPrefix));
      if (match) utter.voice = match;
    }

    utter.onstart = () => {
      ttsSpeaking = true;
      stopTtsBtn.style.display = 'inline-block';
      setAIState('SPEAKING');
    };
    utter.onend = () => {
      ttsSpeaking = false;
      stopTtsBtn.style.display = 'none';
      if (!appState.isGenerating && !micActive) setAIState('IDLE');
    };
    utter.onerror = () => {
      ttsSpeaking = false;
      stopTtsBtn.style.display = 'none';
      if (!appState.isGenerating && !micActive) setAIState('IDLE');
    };

    window.speechSynthesis.speak(utter);
  }

  function stopTTS() {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    ttsSpeaking = false;
    stopTtsBtn.style.display = 'none';
    if (!appState.isGenerating && !micActive) setAIState('IDLE');
  }

  stopTtsBtn.addEventListener('click', stopTTS);

  // ---------- Real Camera Capture & Vision Analysis ----------
  let cameraStream = null;
  let cameraFacing = 'environment';
  let capturedImageDataUrl = null;

  function stopCameraTracks() {
    if (cameraStream) {
      cameraStream.getTracks().forEach(t => t.stop());
      cameraStream = null;
    }
  }

  async function startCameraStream(videoEl) {
    stopCameraTracks();
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Camera API unavailable in this browser.');
    }
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: cameraFacing }
    });
    videoEl.srcObject = cameraStream;
    await videoEl.play();
  }

  cameraBtn.addEventListener('click', () => openPanel('camera'));

  // ---------- Language & Overlay Panels ----------
  function applyLanguage(lang) {
    appState.lang = lang;
    savePrefs();
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.getElementById('langToggleBtn').textContent = lang === 'ar' ? 'EN' : 'AR';
    cmdInput.placeholder = t('placeholder');
    newConvBtn.textContent = t('newConv');
    clearConvBtn.textContent = t('clearConv');
    stopGenBtn.textContent = t('stopGen');
    stopTtsBtn.textContent = t('stopAudio');
    retryMsgBtn.textContent = t('retry');
    voiceSendBtn.textContent = t('send');
    voiceStopBtn.textContent = t('stopGen');
    voiceClearBtn.textContent = t('clearConv');
    voiceCancelBtn.textContent = t('cancel');

    document.querySelectorAll('[data-i18n]').forEach(el => {
      const k = el.dataset.i18n;
      const val = I18N[lang][k];
      if (val) el.textContent = val;
    });

    updateClock();
    updateNetworkTelemetry();
    updateSystemStatusPill();
    setAIState(appState.aiState);
    renderMessages(false);
    if (appState.activePanel) renderPanel(appState.activePanel);
  }

  document.getElementById('langToggleBtn').addEventListener('click', () => {
    playTone(560, 0.05);
    applyLanguage(appState.lang === 'en' ? 'ar' : 'en');
  });

  function openPanel(name) {
    playTone(600, 0.05);
    appState.activePanel = name;
    document.querySelectorAll('.qc-btn').forEach(b => b.classList.toggle('active', b.dataset.panel === name));
    renderPanel(name);
    overlayBackdrop.classList.add('open');
    overlayBackdrop.setAttribute('aria-hidden', 'false');
  }

  function closePanel() {
    playTone(460, 0.04);
    stopCameraTracks();
    appState.activePanel = null;
    document.querySelectorAll('.qc-btn').forEach(b => b.classList.remove('active'));
    overlayBackdrop.classList.remove('open');
    overlayBackdrop.setAttribute('aria-hidden', 'true');
  }

  document.querySelectorAll('.qc-btn').forEach(btn => btn.addEventListener('click', () => openPanel(btn.dataset.panel)));
  document.getElementById('topSettingsBtn').addEventListener('click', () => openPanel('settings'));
  document.getElementById('sysStatusPill').addEventListener('click', () => openPanel('settings'));
  document.getElementById('closePanelBtn').addEventListener('click', closePanel);
  overlayBackdrop.addEventListener('click', (e) => { if (e.target === overlayBackdrop) closePanel(); });

  document.getElementById('orbTrigger').addEventListener('click', () => {
    if (appState.aiState === 'IDLE' || appState.aiState === 'LISTENING') startVoiceInput();
    else if (appState.isGenerating) stopGeneration();
    else setAIState('IDLE');
  });

  document.querySelectorAll('.state-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      playTone(500, 0.04);
      if (micActive && chip.dataset.state !== 'LISTENING') stopVoiceInput();
      setAIState(chip.dataset.state);
    });
  });

  function getSavedProfiles() {
    try { return JSON.parse(localStorage.getItem(PROFILES_KEY) || '[]'); } catch (_) { return []; }
  }
  function saveProfilesList(list) {
    try { localStorage.setItem(PROFILES_KEY, JSON.stringify(list)); } catch (_) {}
  }

  function createEl(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function renderPanel(name) {
    const dict = I18N[appState.lang];
    panelTitle.textContent = dict.panels[name] || name;
    panelBody.textContent = '';

    // ===== CAMERA VISION =====
    if (name === 'camera') {
      capturedImageDataUrl = null;
      const stage = createEl('div', 'camera-stage');
      const video = document.createElement('video');
      video.playsInline = true;
      video.muted = true;
      const previewImg = document.createElement('img');
      previewImg.style.display = 'none';
      const camErr = createEl('div', 'tile-sub', '');
      camErr.style.padding = '16px';
      camErr.style.display = 'none';
      stage.append(video, previewImg, camErr);
      panelBody.appendChild(stage);

      const promptInput = document.createElement('input');
      promptInput.type = 'text';
      promptInput.className = 'panel-input';
      promptInput.value = t('cameraPromptDefault');
      panelBody.appendChild(promptInput);

      const btnRow = createEl('div');
      btnRow.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';

      const switchBtn = createEl('button', 'secondary-pill-btn', t('cameraSwitch'));
      switchBtn.type = 'button';
      const captureBtn = createEl('button', 'primary-pill-btn', t('cameraCapture'));
      captureBtn.type = 'button';
      const retakeBtn = createEl('button', 'secondary-pill-btn', t('cameraRetake'));
      retakeBtn.type = 'button';
      retakeBtn.style.display = 'none';
      const analyzeBtn = createEl('button', 'primary-pill-btn', t('cameraAnalyze'));
      analyzeBtn.type = 'button';
      analyzeBtn.style.display = 'none';

      switchBtn.addEventListener('click', () => {
        cameraFacing = cameraFacing === 'environment' ? 'user' : 'environment';
        startCameraStream(video).catch(e => { camErr.textContent = e.message; camErr.style.display = 'block'; });
      });

      captureBtn.addEventListener('click', () => {
        if (!video.videoWidth) return;
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvas.getContext('2d').drawImage(video, 0, 0);
        capturedImageDataUrl = canvas.toDataURL('image/jpeg', 0.88);
        previewImg.src = capturedImageDataUrl;
        previewImg.style.display = 'block';
        video.style.display = 'none';
        captureBtn.style.display = 'none';
        switchBtn.style.display = 'none';
        retakeBtn.style.display = 'inline-block';
        analyzeBtn.style.display = 'inline-block';
      });

      retakeBtn.addEventListener('click', () => {
        capturedImageDataUrl = null;
        previewImg.style.display = 'none';
        video.style.display = 'block';
        captureBtn.style.display = 'inline-block';
        switchBtn.style.display = 'inline-block';
        retakeBtn.style.display = 'none';
        analyzeBtn.style.display = 'none';
      });

      analyzeBtn.addEventListener('click', async () => {
        if (!capturedImageDataUrl) return;
        const b64 = capturedImageDataUrl.split(',')[1];
        const q = promptInput.value.trim() || t('cameraPromptDefault');
        closePanel();
        await submitChatMessage({
          textOverride: q,
          attachmentsOverride: [{
            name: `camera_capture_${Date.now()}.jpg`,
            mimeType: 'image/jpeg',
            kind: 'image',
            base64: b64,
            status: 'ready'
          }]
        });
      });

      btnRow.append(switchBtn, captureBtn, retakeBtn, analyzeBtn);
      panelBody.appendChild(btnRow);

      startCameraStream(video).catch(err => {
        video.style.display = 'none';
        captureBtn.disabled = true;
        camErr.textContent = err.name === 'NotAllowedError'
          ? (appState.lang === 'ar' ? 'تم رفض إذن الكاميرا.' : 'Camera permission denied.')
          : err.message;
        camErr.style.display = 'block';
      });
      return;
    }

    // ===== STUDIO =====
    if (name === 'studio') {
      const tabs = createEl('div', 'studio-tabs');
      [
        { id: 'dashboard', label: appState.lang === 'ar' ? 'لوحة التحكم' : 'Dashboard' },
        { id: 'orb', label: appState.lang === 'ar' ? 'استوديو النواة' : 'Orb Studio' },
        { id: 'profiles', label: appState.lang === 'ar' ? 'الملفات والتصدير' : 'Profiles' }
      ].forEach(tb => {
        const b = createEl('button', `studio-tab ${appState.studioTab === tb.id ? 'active' : ''}`, tb.label);
        b.type = 'button';
        b.addEventListener('click', () => { appState.studioTab = tb.id; renderPanel('studio'); });
        tabs.appendChild(b);
      });
      panelBody.appendChild(tabs);

      const summary = createEl('div', 'config-summary');
      const pairs = [
        [appState.lang === 'ar' ? 'النواة' : 'Active Orb', ORB_STYLES[userConfig.orb.style]?.label[appState.lang]],
        [appState.lang === 'ar' ? 'اللون' : 'Orb Color', userConfig.orb.primaryColor],
        [appState.lang === 'ar' ? 'الحجم' : 'Orb Size', `${userConfig.orb.size}%`],
        [appState.lang === 'ar' ? 'السمة' : 'Theme', THEMES[userConfig.theme.name]?.label[appState.lang]],
        [appState.lang === 'ar' ? 'التخطيط' : 'Layout', LAYOUTS[userConfig.dashboard.layout]?.label[appState.lang]],
        [appState.lang === 'ar' ? 'الملف' : 'Profile', userConfig.profileName]
      ];
      for (const [k, v] of pairs) {
        const kv = createEl('div', 'cfg-kv');
        kv.append(createEl('span', 'cfg-k', k), createEl('span', 'cfg-v', v));
        summary.appendChild(kv);
      }
      panelBody.appendChild(summary);

      if (appState.studioTab === 'dashboard') {
        panelBody.appendChild(createEl('div', 'tile-label', appState.lang === 'ar' ? 'سمة اللوحة' : 'Dashboard Theme'));
        const tGrid = createEl('div', 'grid-2');
        Object.entries(THEMES).forEach(([key, th]) => {
          const card = createEl('button', `tile-card ${userConfig.theme.name === key ? 'active' : ''}`);
          card.type = 'button';
          const head = createEl('div', 'tile-head');
          const dot = createEl('span');
          dot.style.cssText = `width:14px;height:14px;border-radius:50%;background:${th.accentPrimary};border:1px solid rgba(255,255,255,0.3);`;
          head.append(createEl('span', 'tile-label', th.label[appState.lang]), dot);
          card.append(head, createEl('div', 'tile-sub', `${th.bgPrimary} • ${th.accentPrimary}`));
          card.addEventListener('click', () => { userConfig.theme.name = key; applyConfigToLiveUI(); renderPanel('studio'); });
          tGrid.appendChild(card);
        });
        panelBody.appendChild(tGrid);

        panelBody.appendChild(createEl('div', 'tile-label', appState.lang === 'ar' ? 'تخطيط اللوحة' : 'Dashboard Layout'));
        const lGrid = createEl('div', 'grid-3');
        Object.entries(LAYOUTS).forEach(([key, ly]) => {
          const card = createEl('button', `tile-card ${userConfig.dashboard.layout === key ? 'active' : ''}`);
          card.type = 'button';
          card.append(createEl('div', 'tile-label', ly.label[appState.lang]), createEl('div', 'tile-sub', ly.desc[appState.lang]));
          card.addEventListener('click', () => { userConfig.dashboard.layout = key; applyConfigToLiveUI(); renderPanel('studio'); });
          lGrid.appendChild(card);
        });
        panelBody.appendChild(lGrid);
      }

      if (appState.studioTab === 'orb') {
        panelBody.appendChild(createEl('div', 'tile-label', appState.lang === 'ar' ? 'نمط النواة' : 'Orb Style'));
        const sGrid = createEl('div', 'grid-2');
        Object.entries(ORB_STYLES).forEach(([key, st]) => {
          const card = createEl('button', `tile-card ${userConfig.orb.style === key ? 'active' : ''}`);
          card.type = 'button';
          card.append(createEl('div', 'tile-label', st.label[appState.lang]), createEl('div', 'tile-sub', st.desc[appState.lang]));
          card.addEventListener('click', () => { userConfig.orb.style = key; applyConfigToLiveUI(); renderPanel('studio'); });
          sGrid.appendChild(card);
        });
        panelBody.appendChild(sGrid);

        const colRow = createEl('div', 'slider-row');
        const colHead = createEl('div', 'slider-head');
        const colVal = createEl('span', '', userConfig.orb.primaryColor);
        colHead.append(createEl('span', '', appState.lang === 'ar' ? 'لون النواة الأساسي' : 'Primary Orb Color'), colVal);
        const swRow = createEl('div', 'swatch-row');
        ['#54DFFF', '#887BFF', '#91E8FF', '#38BDF8', '#34D399', '#F59E0B'].forEach(hex => {
          const b = createEl('button', `swatch-btn ${userConfig.orb.primaryColor === hex ? 'active' : ''}`);
          b.type = 'button';
          b.style.background = hex;
          b.addEventListener('click', () => { userConfig.orb.primaryColor = hex; applyConfigToLiveUI(); renderPanel('studio'); });
          swRow.appendChild(b);
        });
        const picker = document.createElement('input');
        picker.type = 'color';
        picker.value = userConfig.orb.primaryColor;
        picker.style.cssText = 'width:30px;height:30px;border:none;background:none;cursor:pointer;';
        picker.addEventListener('input', (e) => {
          userConfig.orb.primaryColor = e.target.value.toUpperCase();
          colVal.textContent = userConfig.orb.primaryColor;
          applyConfigToLiveUI();
        });
        swRow.appendChild(picker);
        colRow.append(colHead, swRow);
        panelBody.appendChild(colRow);

        const szRow = createEl('div', 'slider-row');
        const szHead = createEl('div', 'slider-head');
        const szVal = createEl('span', '', `${userConfig.orb.size}%`);
        szHead.append(createEl('span', '', appState.lang === 'ar' ? 'حجم النواة' : 'Orb Size'), szVal);
        const szInput = document.createElement('input');
        szInput.type = 'range'; szInput.min = '40'; szInput.max = '100'; szInput.value = String(userConfig.orb.size);
        szInput.addEventListener('input', (e) => {
          userConfig.orb.size = Number(e.target.value);
          szVal.textContent = `${userConfig.orb.size}%`;
          applyConfigToLiveUI();
        });
        szRow.append(szHead, szInput);
        panelBody.appendChild(szRow);
      }

      if (appState.studioTab === 'profiles') {
        const actionRow = createEl('div');
        actionRow.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';
        const saveBtn = createEl('button', 'primary-pill-btn', t('save'));
        saveBtn.type = 'button';
        saveBtn.addEventListener('click', () => {
          savePersistedConfig(userConfig);
          showTransientResponse(appState.lang === 'ar' ? 'تم حفظ الإعدادات.' : `Saved (${userConfig.profileName}).`);
        });
        const resetBtn = createEl('button', 'secondary-pill-btn', 'Reset NOVA SPATIAL OBSIDIAN');
        resetBtn.type = 'button';
        resetBtn.addEventListener('click', () => {
          Object.assign(userConfig, deepClone(DEFAULT_CONFIG));
          applyConfigToLiveUI();
          renderPanel('studio');
        });
        const exportBtn = createEl('button', 'secondary-pill-btn', 'Export JSON');
        exportBtn.type = 'button';
        exportBtn.addEventListener('click', () => {
          const blob = new Blob([JSON.stringify(userConfig, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${userConfig.profileName.toLowerCase().replace(/\s+/g, '_')}.json`;
          a.click();
          URL.revokeObjectURL(url);
        });
        actionRow.append(saveBtn, resetBtn, exportBtn);
        panelBody.appendChild(actionRow);

        const saveAsForm = createEl('form', 'inline-form');
        const saveAsInput = createEl('input', 'panel-input');
        saveAsInput.type = 'text';
        saveAsInput.placeholder = appState.lang === 'ar' ? 'اسم الملف الجديد...' : 'Save as new profile name...';
        const saveAsBtn = createEl('button', 'primary-pill-btn', t('save'));
        saveAsBtn.type = 'submit';
        saveAsForm.append(saveAsInput, saveAsBtn);
        saveAsForm.addEventListener('submit', (e) => {
          e.preventDefault();
          const pname = saveAsInput.value.trim();
          if (!pname) return;
          userConfig.profileName = pname.toUpperCase().slice(0, 64);
          const list = getSavedProfiles().filter(p => p.profileName !== userConfig.profileName);
          list.unshift(deepClone(userConfig));
          saveProfilesList(list);
          applyConfigToLiveUI();
          renderPanel('studio');
        });
        panelBody.appendChild(saveAsForm);

        const importForm = createEl('form', 'inline-form');
        const importInput = createEl('input', 'panel-input');
        importInput.type = 'text';
        importInput.placeholder = appState.lang === 'ar' ? 'الصق JSON للاستيراد...' : 'Paste profile JSON to import...';
        const importBtn = createEl('button', 'secondary-pill-btn', 'Import');
        importBtn.type = 'submit';
        importForm.append(importInput, importBtn);
        importForm.addEventListener('submit', (e) => {
          e.preventDefault();
          try {
            const parsed = JSON.parse(importInput.value);
            const result = validateProfileSchema(parsed, DEFAULT_CONFIG);
            if (!result.valid) {
              setAIState('ERROR', 3000);
              showTransientResponse(result.error);
              return;
            }
            Object.assign(userConfig, result.config);
            applyConfigToLiveUI();
            renderPanel('studio');
            showTransientResponse(`Imported: ${userConfig.profileName}`);
          } catch (_) {
            setAIState('ERROR', 3000);
            showTransientResponse('Malformed JSON profile.');
          }
        });
        panelBody.appendChild(importForm);

        for (const p of getSavedProfiles()) {
          const item = createEl('div', 'list-item');
          const info = createEl('div');
          info.append(
            createEl('div', 'tile-label', p.profileName),
            createEl('div', 'tile-sub', `${p.orb?.style} • ${p.orb?.primaryColor} • ${p.orb?.size}%`)
          );
          const loadBtn = createEl('button', 'primary-pill-btn', t('load'));
          loadBtn.type = 'button';
          loadBtn.addEventListener('click', () => {
            const check = validateProfileSchema(p, DEFAULT_CONFIG);
            if (check.valid) {
              Object.assign(userConfig, check.config);
              applyConfigToLiveUI();
              renderPanel('studio');
            }
          });
          item.append(info, loadBtn);
          panelBody.appendChild(item);
        }
      }
      return;
    }

    // ===== APPS (Honest Native Android vs Browser Separation) =====
    if (name === 'apps') {
      const hasBridge = Boolean(window.NovaAndroidBridge?.getInstalledApps);
      if (hasBridge) {
        try {
          const rawApps = JSON.parse(window.NovaAndroidBridge.getInstalledApps() || '[]');
          const grid = createEl('div', 'grid-3');
          for (const a of rawApps) {
            const btn = createEl('button', 'tile-card');
            btn.type = 'button';
            btn.append(createEl('div', 'tile-label', a.label), createEl('div', 'tile-sub', a.packageName));
            btn.addEventListener('click', () => {
              const ok = window.NovaAndroidBridge.launchApp(a.packageName);
              if (ok) {
                setAIState('SUCCESS', 2000);
                closePanel();
              } else {
                setAIState('ERROR', 2500);
                showTransientResponse(`Unable to launch ${a.label}.`);
              }
            });
            grid.appendChild(btn);
          }
          panelBody.appendChild(grid);
        } catch (err) {
          panelBody.appendChild(createEl('div', 'tile-sub', err.message));
        }
      } else {
        panelBody.appendChild(createEl('div', 'list-item', appState.lang === 'ar'
          ? 'تشغيل تطبيقات الجهاز غير متاح في متصفح الويب. يتوفر عند التشغيل داخل تطبيق أندرويد (APK).'
          : 'NOT AVAILABLE IN WEB VERSION — Native device app launching requires an OS-level runtime.'));
      }
      return;
    }

    // ===== DEVICE (Honest Capabilities) =====
    if (name === 'device') {
      const hasBridge = Boolean(window.NovaAndroidBridge);
      const badge = createEl('div', 'list-item');
      badge.append(
        createEl('span', 'tile-label', appState.lang === 'ar' ? 'بيئة التشغيل' : 'Runtime Environment'),
        createEl('span', `status-tag ${hasBridge ? 'ok' : 'warn'}`, hasBridge ? 'Android Native Bridge' : 'Browser Sandbox')
      );
      panelBody.appendChild(badge);

      const grid = createEl('div', 'grid-2');
      const items = [
        {
          label: 'Wi-Fi Settings',
          sub: hasBridge ? 'Open Android Wi-Fi settings' : t('unavailableInBrowser'),
          supported: hasBridge && Boolean(window.NovaAndroidBridge.openSystemSettings),
          onClick: () => window.NovaAndroidBridge.openSystemSettings('wifi')
        },
        {
          label: 'Bluetooth Settings',
          sub: hasBridge ? 'Open Android Bluetooth settings' : t('unavailableInBrowser'),
          supported: hasBridge && Boolean(window.NovaAndroidBridge.openSystemSettings),
          onClick: () => window.NovaAndroidBridge.openSystemSettings('bluetooth')
        },
        {
          label: appState.lang === 'ar' ? 'الشبكة' : 'Network',
          sub: navigator.onLine ? 'Online' : 'Offline',
          supported: true,
          onClick: () => updateNetworkTelemetry()
        },
        {
          label: appState.lang === 'ar' ? 'البطارية' : 'Battery',
          sub: document.getElementById('batteryText').textContent,
          supported: document.getElementById('batteryText').textContent !== 'N/A',
          onClick: () => {}
        }
      ];

      for (const it of items) {
        const card = createEl('button', `tile-card ${it.supported ? '' : 'disabled-card'}`);
        card.type = 'button';
        card.disabled = !it.supported;
        card.append(createEl('div', 'tile-label', it.label), createEl('div', 'tile-sub', it.sub));
        if (it.supported) card.addEventListener('click', it.onClick);
        grid.appendChild(card);
      }
      panelBody.appendChild(grid);

      if (hasBridge && window.NovaAndroidBridge.setMediaVolume) {
        const volRow = createEl('div', 'slider-row');
        const volHead = createEl('div', 'slider-head');
        const curVol = window.NovaAndroidBridge.getMediaVolume();
        const volVal = createEl('span', '', `${curVol}%`);
        volHead.append(createEl('span', '', 'Media Volume'), volVal);
        const slider = document.createElement('input');
        slider.type = 'range'; slider.min = '0'; slider.max = '100'; slider.value = String(curVol);
        slider.addEventListener('input', (e) => {
          const ok = window.NovaAndroidBridge.setMediaVolume(Number(e.target.value));
          if (ok) volVal.textContent = `${e.target.value}%`;
        });
        volRow.append(volHead, slider);
        panelBody.appendChild(volRow);
      }
      return;
    }

    // ===== MEMORY (XSS-safe + IndexedDB persisted) =====
    if (name === 'memory') {
      const form = createEl('form', 'inline-form');
      const input = createEl('input', 'panel-input');
      input.type = 'text';
      input.placeholder = appState.lang === 'ar' ? 'ابحث أو احفظ معلومة جديدة...' : 'Search or store new memory...';
      const saveBtn = createEl('button', 'primary-pill-btn', t('save'));
      saveBtn.type = 'submit';
      form.append(input, saveBtn);

      const listWrap = createEl('div');
      listWrap.style.cssText = 'display:flex;flex-direction:column;gap:8px;';

      const drawMemories = (q = '') => {
        listWrap.textContent = '';
        appState.memories
          .filter(m => (m.title + ' ' + m.detail).toLowerCase().includes(q.toLowerCase()))
          .forEach(m => {
            const item = createEl('div', 'list-item');
            const left = createEl('div');
            const titleEl = createEl('div', 'tile-label', m.title + (m.isDemo ? ` (${t('demoBadge')})` : ''));
            const detailEl = createEl('div', 'tile-sub', m.detail);
            left.append(titleEl, detailEl);
            const delBtn = createEl('button', 'icon-btn', '✕');
            delBtn.type = 'button';
            delBtn.addEventListener('click', async () => {
              appState.memories = appState.memories.filter(x => x.id !== m.id);
              await window.NovaDB.deleteItem('memories', m.id).catch(() => {});
              drawMemories(input.value);
            });
            item.append(left, delBtn);
            listWrap.appendChild(item);
          });
      };

      input.addEventListener('input', () => drawMemories(input.value));
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const val = input.value.trim();
        if (!val) return;
        const mem = {
          id: 'mem_' + Date.now(),
          title: appState.lang === 'ar' ? 'ذاكرة محفوظة' : 'Saved Memory',
          detail: val.slice(0, 500),
          tag: 'Pinned',
          isDemo: false,
          createdAt: Date.now()
        };
        appState.memories.unshift(mem);
        await window.NovaDB.putItem('memories', mem).catch(() => {});
        input.value = '';
        drawMemories();
      });

      panelBody.append(form, listWrap);
      drawMemories();
      return;
    }

    // ===== TASKS (XSS-safe + IndexedDB persisted) =====
    if (name === 'tasks') {
      const form = createEl('form', 'inline-form');
      const input = createEl('input', 'panel-input');
      input.type = 'text';
      input.placeholder = appState.lang === 'ar' ? 'مهمة أو تذكير جديد...' : 'New task or reminder...';
      const addBtn = createEl('button', 'primary-pill-btn', t('add'));
      addBtn.type = 'submit';
      form.append(input, addBtn);

      const listWrap = createEl('div');
      listWrap.style.cssText = 'display:flex;flex-direction:column;gap:8px;';

      const drawTasks = () => {
        listWrap.textContent = '';
        appState.tasks.forEach(tk => {
          const item = createEl('div', 'list-item');
          const lbl = document.createElement('label');
          lbl.style.cssText = 'display:flex;align-items:center;gap:10px;cursor:pointer;flex:1;';
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = Boolean(tk.done);
          cb.style.cssText = 'accent-color:var(--accent-primary);width:16px;height:16px;';
          cb.addEventListener('change', async () => {
            tk.done = !tk.done;
            await window.NovaDB.putItem('tasks', tk).catch(() => {});
            drawTasks();
          });
          const span = createEl('span', '', tk.text + (tk.isDemo ? ` (${t('demoBadge')})` : ''));
          span.style.cssText = `font-size:13px;${tk.done ? 'text-decoration:line-through;opacity:0.5;' : ''}`;
          lbl.append(cb, span);

          const delBtn = createEl('button', 'icon-btn', '✕');
          delBtn.type = 'button';
          delBtn.addEventListener('click', async () => {
            appState.tasks = appState.tasks.filter(x => x.id !== tk.id);
            await window.NovaDB.deleteItem('tasks', tk.id).catch(() => {});
            drawTasks();
          });
          item.append(lbl, delBtn);
          listWrap.appendChild(item);
        });
      };

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const val = input.value.trim();
        if (!val) return;
        const tk = { id: 'task_' + Date.now(), text: val.slice(0, 300), done: false, isDemo: false, createdAt: Date.now() };
        appState.tasks.unshift(tk);
        await window.NovaDB.putItem('tasks', tk).catch(() => {});
        input.value = '';
        drawTasks();
      });

      panelBody.append(form, listWrap);
      drawTasks();
      return;
    }

    // ===== ACTIVITY (XSS-safe) =====
    if (name === 'activity') {
      for (const a of appState.activities) {
        const row = createEl('div', 'timeline-row');
        const dot = createEl('span', 'tl-dot');
        const hex = getActiveStateHex(a.state);
        dot.style.background = hex;
        dot.style.boxShadow = `0 0 8px ${hex}`;

        const content = createEl('div');
        content.style.flex = '1';
        const top = createEl('div');
        top.style.cssText = 'display:flex;justify-content:space-between;font-size:11px;color:var(--text-secondary);margin-bottom:2px;';
        top.append(createEl('span', '', a.state), createEl('span', '', a.time));
        const txt = createEl('div', '', a.text);
        txt.style.cssText = 'font-size:13px;color:var(--text-primary);';
        content.append(top, txt);
        row.append(dot, content);
        panelBody.appendChild(row);
      }
      return;
    }

    // ===== SETTINGS & AI CONNECTION DIAGNOSTICS =====
    if (name === 'settings') {
      const c = t('aiConn');
      const diagBox = createEl('div', 'slider-row');
      const diagHead = createEl('div', 'slider-head');
      diagHead.append(
        createEl('span', 'tile-label', c.title),
        createEl('span', `status-tag ${appState.health.backendConnected && appState.health.configValid ? 'ok' : 'err'}`,
          appState.health.backendConnected ? c.connected : c.disconnected)
      );
      diagBox.appendChild(diagHead);

      const kvGrid = createEl('div', 'config-summary');
      const diagRows = [
        [c.provider, appState.health.provider || '—'],
        [c.model, appState.health.model || '—'],
        [c.apiKey, appState.health.apiKeyConfigured ? c.configured : c.missing],
        [c.latency, appState.health.diagnostics?.lastLatencyMs != null ? `${appState.health.diagnostics.lastLatencyMs} ms` : '—'],
        [c.lastSuccess, appState.health.diagnostics?.lastSuccessAt ? new Date(appState.health.diagnostics.lastSuccessAt).toLocaleTimeString() : '—'],
        [c.lastError, appState.health.diagnostics?.lastError?.message || '—']
      ];
      for (const [k, v] of diagRows) {
        const kv = createEl('div', 'cfg-kv');
        kv.append(createEl('span', 'cfg-k', k), createEl('span', 'cfg-v', String(v)));
        kvGrid.appendChild(kv);
      }
      diagBox.appendChild(kvGrid);

      const testRow = createEl('div');
      testRow.style.cssText = 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;';
      const testBtn = createEl('button', 'primary-pill-btn', c.testBtn);
      testBtn.type = 'button';
      const testOut = createEl('span', 'tile-sub', appState.health.lastTestResult || '');
      testBtn.addEventListener('click', async () => {
        testBtn.disabled = true;
        testBtn.textContent = c.testing;
        try {
          const res = await fetch('/api/health/test', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ language: appState.lang })
          });
          const data = await res.json();
          if (res.ok && data.success) {
            appState.health.lastTestResult = `OK (${data.latencyMs}ms): ${data.replyPreview}`;
          } else {
            appState.health.lastTestResult = data?.error?.message || `Failed (${res.status})`;
          }
        } catch (_) {
          appState.health.lastTestResult = 'Backend unreachable';
        }
        await refreshBackendHealth();
      });
      testRow.append(testBtn, testOut);
      diagBox.appendChild(testRow);
      panelBody.appendChild(diagBox);

      // TTS Settings
      const ttsRow = createEl('div', 'list-item');
      ttsRow.append(
        createEl('div', 'tile-label', appState.lang === 'ar' ? 'تشغيل الصوت تلقائياً للردود' : 'Auto-Speak AI Responses'),
        (() => {
          const sw = createEl('button', `toggle-switch ${appState.ttsAutoPlay ? 'on' : ''}`);
          sw.type = 'button';
          sw.addEventListener('click', () => { appState.ttsAutoPlay = !appState.ttsAutoPlay; savePrefs(); renderPanel('settings'); });
          return sw;
        })()
      );
      panelBody.appendChild(ttsRow);

      // Toggles
      [
        { key: 'particlesEnabled', label: appState.lang === 'ar' ? 'الجزيئات الخلفية' : 'Ambient Background Particles' },
        { key: 'reduceMotion', label: appState.lang === 'ar' ? 'تقليل الحركة' : 'Reduce Motion' },
        { key: 'soundEnabled', label: appState.lang === 'ar' ? 'التنبيهات الصوتية' : 'Acoustic Micro-Feedback' }
      ].forEach(tg => {
        const row = createEl('div', 'list-item');
        row.append(createEl('div', 'tile-label', tg.label));
        const sw = createEl('button', `toggle-switch ${appState[tg.key] ? 'on' : ''}`);
        sw.type = 'button';
        sw.addEventListener('click', () => { appState[tg.key] = !appState[tg.key]; savePrefs(); renderPanel('settings'); });
        row.appendChild(sw);
        panelBody.appendChild(row);
      });

      // Data Management
      const dataRow = createEl('div');
      dataRow.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';
      const clearDemoBtn = createEl('button', 'secondary-pill-btn', t('clearDemo'));
      clearDemoBtn.type = 'button';
      clearDemoBtn.addEventListener('click', async () => {
        for (const m of appState.memories.filter(x => x.isDemo)) await window.NovaDB.deleteItem('memories', m.id).catch(() => {});
        for (const tk of appState.tasks.filter(x => x.isDemo)) await window.NovaDB.deleteItem('tasks', tk.id).catch(() => {});
        appState.memories = appState.memories.filter(x => !x.isDemo);
        appState.tasks = appState.tasks.filter(x => !x.isDemo);
        showTransientResponse('Demo items cleared.');
      });
      const clearAllBtn = createEl('button', 'secondary-pill-btn', t('clearAllData'));
      clearAllBtn.type = 'button';
      clearAllBtn.addEventListener('click', async () => {
        if (!window.confirm(t('confirmClearAll'))) return;
        await window.NovaDB.clearAllData().catch(() => {});
        appState.memories = [];
        appState.tasks = [];
        appState.activities = [];
        appState.conversations = [];
        await createNewConversation(true);
        showTransientResponse('All local data cleared.');
      });
      dataRow.append(clearDemoBtn, clearAllBtn);
      panelBody.appendChild(dataRow);
    }
  }

  // ---------- Ambient & Orb Canvas Rendering (DPR + ResizeObserver + Visibility Aware) ----------
  const ambCanvas = document.getElementById('ambientCanvas');
  const ambCtx = ambCanvas.getContext('2d');
  const orbCanvas = document.getElementById('novaOrbCanvas');
  const ctx = orbCanvas.getContext('2d');

  if (!ctx || !ambCtx) {
    document.getElementById('orbFallback').style.display = 'flex';
  }

  const ambParticles = Array.from({ length: 42 }, () => ({
    x: Math.random(), y: Math.random(), r: 0.7 + Math.random() * 1.3,
    vx: (Math.random() - 0.5) * 0.00016, vy: -0.00012 - Math.random() * 0.0002, a: 0.1 + Math.random() * 0.25
  }));

  function resizeCanvases() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const shellRect = deviceShell.getBoundingClientRect();
    ambCanvas.width = Math.max(1, Math.floor(shellRect.width * dpr));
    ambCanvas.height = Math.max(1, Math.floor(shellRect.height * dpr));

    const orbRect = orbCanvas.getBoundingClientRect();
    const orbDim = Math.max(120, Math.round(Math.min(orbRect.width, orbRect.height) * dpr));
    if (orbCanvas.width !== orbDim || orbCanvas.height !== orbDim) {
      orbCanvas.width = orbDim;
      orbCanvas.height = orbDim;
    }
  }

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(resizeCanvases);
    ro.observe(deviceShell);
    ro.observe(document.getElementById('orbTrigger'));
  } else {
    window.addEventListener('resize', resizeCanvases);
  }
  resizeCanvases();

  const NEURAL_NODES = [];
  const N_NODES = 210;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N_NODES; i++) {
    const y = 1 - (i / (N_NODES - 1)) * 2;
    const rShell = Math.sqrt(1 - y * y);
    const theta = goldenAngle * i;
    const layerRadius = i % 5 === 0 ? 0.68 : (i % 3 === 0 ? 0.86 : 1.0);
    NEURAL_NODES.push({
      x: Math.cos(theta) * rShell * layerRadius,
      y: y * layerRadius,
      z: Math.sin(theta) * rShell * layerRadius,
      phase: Math.random() * Math.PI * 2
    });
  }

  const NEURAL_EDGES = [];
  for (let i = 0; i < N_NODES; i++) {
    let links = 0;
    for (let j = i + 1; j < N_NODES; j++) {
      const dx = NEURAL_NODES[i].x - NEURAL_NODES[j].x;
      const dy = NEURAL_NODES[i].y - NEURAL_NODES[j].y;
      const dz = NEURAL_NODES[i].z - NEURAL_NODES[j].z;
      if (dx * dx + dy * dy + dz * dz < 0.145 && links < 4) {
        NEURAL_EDGES.push({ a: i, b: j, pulseOffset: Math.random() * 6.28 });
        links++;
      }
    }
  }

  const ORB_PARAMS = {
    IDLE:      { speed: 0.35, scale: 1.00, pulse: 0.030, activity: 0.45, scan: 0, exec: 0 },
    LISTENING: { speed: 0.85, scale: 1.06, pulse: 0.070, activity: 0.85, scan: 0, exec: 0 },
    THINKING:  { speed: 1.65, scale: 0.98, pulse: 0.045, activity: 1.25, scan: 0, exec: 0 },
    ANALYZING: { speed: 1.15, scale: 1.02, pulse: 0.030, activity: 0.95, scan: 1, exec: 0 },
    SPEAKING:  { speed: 1.05, scale: 1.05, pulse: 0.090, activity: 1.00, scan: 0, exec: 0 },
    EXECUTING: { speed: 1.45, scale: 1.02, pulse: 0.040, activity: 1.15, scan: 0, exec: 1 },
    SUCCESS:   { speed: 0.70, scale: 1.08, pulse: 0.050, activity: 0.80, scan: 0, exec: 0 },
    ERROR:     { speed: 0.50, scale: 0.98, pulse: 0.030, activity: 0.60, scan: 0, exec: 0 }
  };

  const cur = { ...ORB_PARAMS.IDLE };
  let rotY = 0, rotX = 0.24, scanAngle = 0, execAngle = 0, lastTime = performance.now();
  let curRGB = hexToRgb(userConfig.orb.primaryColor);
  let rafId = null;

  function lerp(a, b, tVal) { return a + (b - a) * tVal; }

  function renderLoop(now) {
    if (document.hidden) {
      rafId = null;
      return;
    }

    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    const motionFactor = appState.reduceMotion ? 0.22 : 1.0;

    if (ambCtx) {
      ambCtx.clearRect(0, 0, ambCanvas.width, ambCanvas.height);
      if (appState.particlesEnabled && !appState.reduceMotion) {
        for (const p of ambParticles) {
          p.x = (p.x + p.vx + 1) % 1;
          p.y = (p.y + p.vy + 1) % 1;
          ambCtx.beginPath();
          ambCtx.arc(p.x * ambCanvas.width, p.y * ambCanvas.height, p.r, 0, Math.PI * 2);
          ambCtx.fillStyle = `rgba(145, 232, 255, ${p.a})`;
          ambCtx.fill();
        }
      }
    }

    if (ctx) {
      let audioAmp = 0;
      if (appState.aiState === 'LISTENING' && analyser && analyserBuffer) {
        analyser.getByteFrequencyData(analyserBuffer);
        let sum = 0;
        for (let i = 0; i < analyserBuffer.length; i++) sum += analyserBuffer[i];
        audioAmp = Math.min(sum / (analyserBuffer.length * 135), 1);
      } else if (appState.aiState === 'SPEAKING' && ttsSpeaking) {
        audioAmp = 0.4 + 0.4 * Math.abs(Math.sin(now * 0.011));
      }

      const target = ORB_PARAMS[appState.aiState] || ORB_PARAMS.IDLE;
      const smooth = Math.min(dt * 4.5, 1);
      for (const k of Object.keys(cur)) cur[k] = lerp(cur[k], target[k], smooth);

      const targetRGB = hexToRgb(getActiveStateHex(appState.aiState));
      curRGB = [
        lerp(curRGB[0], targetRGB[0], smooth),
        lerp(curRGB[1], targetRGB[1], smooth),
        lerp(curRGB[2], targetRGB[2], smooth)
      ];
      const cr = Math.round(curRGB[0]), cg = Math.round(curRGB[1]), cb = Math.round(curRGB[2]);

      rotY += dt * cur.speed * motionFactor;
      rotX = 0.24 + Math.sin(now * 0.0006) * 0.14 * motionFactor;
      scanAngle += dt * 2.1 * motionFactor;
      execAngle += dt * 3.2 * motionFactor;

      const W = orbCanvas.width, H = orbCanvas.height;
      const cx = W / 2, cy = H / 2;
      ctx.clearRect(0, 0, W, H);

      const breath = 1 + Math.sin(now * 0.0022) * cur.pulse + audioAmp * 0.08;
      const baseR = W * 0.34 * cur.scale * breath;

      const halo = ctx.createRadialGradient(cx, cy, baseR * 0.15, cx, cy, baseR * 1.42);
      halo.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0.22)`);
      halo.addColorStop(0.55, `rgba(${cr}, ${cg}, ${cb}, 0.06)`);
      halo.addColorStop(1, 'rgba(8, 11, 16, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 1.42, 0, Math.PI * 2);
      ctx.fill();

      const nucR = baseR * (0.28 + audioAmp * 0.12);
      const nucGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, nucR);
      nucGrad.addColorStop(0, 'rgba(245, 252, 255, 0.92)');
      nucGrad.addColorStop(0.35, `rgba(${cr}, ${cg}, ${cb}, 0.58)`);
      nucGrad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
      ctx.beginPath();
      ctx.arc(cx, cy, nucR, 0, Math.PI * 2);
      ctx.fillStyle = nucGrad;
      ctx.fill();

      const style = userConfig.orb.style || 'neural-core';
      if (style === 'neural-core') {
        const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
        const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
        const projected = new Array(N_NODES);

        for (let i = 0; i < N_NODES; i++) {
          const pt = NEURAL_NODES[i];
          const organic = 1 + Math.sin(now * 0.0024 + pt.phase) * 0.035 * motionFactor;
          const x1 = pt.x * cosY - pt.z * sinY;
          const z1 = pt.z * cosY + pt.x * sinY;
          const y2 = pt.y * cosX - z1 * sinX;
          const z2 = z1 * cosX + pt.y * sinX;
          const depth = (z2 + 1.35) / 2.35;
          projected[i] = {
            x: cx + x1 * baseR * organic,
            y: cy + y2 * baseR * organic,
            depth: Math.max(0.12, Math.min(1, depth)),
            phase: pt.phase
          };
        }

        ctx.lineWidth = Math.max(0.75, W / 640);
        for (let e = 0; e < NEURAL_EDGES.length; e++) {
          const edge = NEURAL_EDGES[e];
          const pA = projected[edge.a];
          const pB = projected[edge.b];
          const avgDepth = (pA.depth + pB.depth) * 0.5;
          const pulse = 0.5 + 0.5 * Math.sin(now * 0.0038 * cur.activity + edge.pulseOffset);
          const alpha = (0.07 + avgDepth * 0.24 + pulse * 0.16 * cur.activity).toFixed(3);
          ctx.beginPath();
          ctx.moveTo(pA.x, pA.y);
          ctx.lineTo(pB.x, pB.y);
          ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${alpha})`;
          ctx.stroke();
        }

        for (let i = 0; i < N_NODES; i++) {
          const p = projected[i];
          const nodePulse = 0.75 + 0.35 * Math.sin(now * 0.004 + p.phase);
          const rNode = ((0.9 + p.depth * 1.9) * nodePulse + audioAmp * 0.7) * (W / 560);
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.8, rNode), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${(0.22 + p.depth * 0.72).toFixed(2)})`;
          ctx.fill();
        }
      } else if (style === 'quantum-rings') {
        for (let i = 0; i < 4; i++) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(rotY * (i % 2 === 0 ? 0.5 : -0.45) + i * 0.78);
          ctx.beginPath();
          ctx.ellipse(0, 0, baseR * (0.92 + i * 0.06), baseR * (0.32 + i * 0.05), 0, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.55 - i * 0.08})`;
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.restore();
        }
      } else if (style === 'plasma-sphere') {
        const coreGrad = ctx.createRadialGradient(cx - baseR * 0.25, cy - baseR * 0.25, baseR * 0.08, cx, cy, baseR);
        coreGrad.addColorStop(0, 'rgba(235, 250, 255, 0.55)');
        coreGrad.addColorStop(0.35, `rgba(${cr}, ${cg}, ${cb}, 0.38)`);
        coreGrad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0.14)`);
        ctx.beginPath();
        ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
        ctx.fillStyle = coreGrad;
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(cx, cy, baseR * 0.88, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, 0.65)`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    rafId = requestAnimationFrame(renderLoop);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !rafId) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(renderLoop);
    }
  });

  // ---------- Boot Sequence ----------
  applyConfigToLiveUI();
  initTelemetry();
  applyLanguage(appState.lang);
  loadPersistedData();
  refreshBackendHealth();
  setInterval(refreshBackendHealth, 30000);
  rafId = requestAnimationFrame(renderLoop);
})();
