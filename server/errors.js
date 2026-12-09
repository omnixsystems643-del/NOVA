'use strict';

const { maskSecrets } = require('./config');

const ERROR_MESSAGES = {
  MISSING_API_KEY: {
    status: 503,
    retryable: false,
    en: 'AI service unavailable: API key is not configured on the server.',
    ar: 'خدمة الذكاء الاصطناعي غير متاحة: مفتاح API غير مُعد على الخادم.'
  },
  INVALID_API_KEY: {
    status: 401,
    retryable: false,
    en: 'Invalid API credentials. Check AI_API_KEY in server configuration.',
    ar: 'مفتاح API غير صالح. تحقق من إعدادات مزوّد الذكاء الاصطناعي.'
  },
  UNAUTHORIZED_PROVIDER: {
    status: 403,
    retryable: false,
    en: 'Unauthorized provider access. Your credentials lack permission for this model or endpoint.',
    ar: 'الوصول إلى مزوّد الذكاء الاصطناعي غير مصرّح به.'
  },
  UNSUPPORTED_PROVIDER: {
    status: 400,
    retryable: false,
    en: 'Unsupported AI provider configured. Check AI_PROVIDER.',
    ar: 'مزوّد الذكاء الاصطناعي المحدد غير مدعوم. تحقق من إعدادات المزوّد.'
  },
  MISSING_MODEL: {
    status: 400,
    retryable: false,
    en: 'AI model is not configured. Check AI_MODEL.',
    ar: 'النموذج المحدد غير مُعد. تحقق من إعدادات مزوّد الذكاء الاصطناعي.'
  },
  MODEL_NOT_FOUND: {
    status: 404,
    retryable: false,
    en: 'Requested model unavailable or endpoint not found.',
    ar: 'النموذج المحدد غير متاح أو نقطة النهاية غير موجودة.'
  },
  INVALID_ENDPOINT: {
    status: 400,
    retryable: false,
    en: 'Invalid AI provider endpoint. Check AI_BASE_URL.',
    ar: 'عنوان نقطة نهاية مزوّد الذكاء الاصطناعي غير صالح.'
  },
  VALIDATION_ERROR: {
    status: 400,
    retryable: false,
    en: 'Invalid request payload.',
    ar: 'بيانات الطلب غير صالحة.'
  },
  RATE_LIMIT_EXCEEDED: {
    status: 429,
    retryable: true,
    en: 'Usage limit exceeded or rate limit reached. Please wait and retry.',
    ar: 'تم تجاوز حد الاستخدام. يرجى الانتظار والمحاولة مجدداً.'
  },
  PROVIDER_ERROR: {
    status: 502,
    retryable: true,
    en: 'AI provider returned an internal error.',
    ar: 'تعذر الاتصال بخدمة الذكاء الاصطناعي بسبب خطأ من المزوّد.'
  },
  NETWORK_ERROR: {
    status: 502,
    retryable: true,
    en: 'Network connection to AI provider failed.',
    ar: 'تعذر الاتصال بخدمة الذكاء الاصطناعي.'
  },
  TIMEOUT: {
    status: 504,
    retryable: true,
    en: 'Request timed out while waiting for the AI provider.',
    ar: 'انتهت مهلة الطلب أثناء انتظار استجابة الذكاء الاصطناعي.'
  },
  MALFORMED_RESPONSE: {
    status: 502,
    retryable: false,
    en: 'AI provider returned a malformed JSON response.',
    ar: 'استجاب مزوّد الذكاء الاصطناعي ببيانات غير صالحة.'
  },
  EMPTY_RESPONSE: {
    status: 502,
    retryable: false,
    en: 'AI provider returned an empty response.',
    ar: 'أعاد مزوّد الذكاء الاصطناعي استجابة فارغة.'
  },
  VISION_UNSUPPORTED: {
    status: 400,
    retryable: false,
    en: 'The configured AI model or provider does not support image analysis.',
    ar: 'النموذج أو المزوّد الحالي لا يدعم تحليل الصور.'
  },
  UPLOAD_TOO_LARGE: {
    status: 413,
    retryable: false,
    en: 'Uploaded file exceeds the maximum allowed size.',
    ar: 'حجم الملف المرفق يتجاوز الحد الأقصى المسموح به.'
  },
  UNSUPPORTED_FILE_TYPE: {
    status: 415,
    retryable: false,
    en: 'Unsupported or invalid file format.',
    ar: 'صيغة الملف غير مدعومة أو غير صالحة.'
  },
  STT_NOT_CONFIGURED: {
    status: 501,
    retryable: false,
    en: 'Server speech-to-text fallback is not configured.',
    ar: 'خدمة تحويل الصوت إلى نص على الخادم غير مُعدة.'
  },
  UNAUTHORIZED_CLIENT: {
    status: 401,
    retryable: false,
    en: 'Client authorization token is missing or invalid.',
    ar: 'رمز التحقق غير موجود أو غير صالح.'
  },
  REQUEST_ABORTED: {
    status: 499,
    retryable: false,
    en: 'Request was cancelled.',
    ar: 'تم إلغاء الطلب.'
  }
};

class NovaError extends Error {
  constructor(code, detail = '', overrideStatus = null) {
    const meta = ERROR_MESSAGES[code] || ERROR_MESSAGES.PROVIDER_ERROR;
    super(detail || meta.en);
    this.name = 'NovaError';
    this.code = code;
    this.status = overrideStatus || meta.status;
    this.retryable = meta.retryable;
    this.userMessage = { en: meta.en, ar: meta.ar };
    this.detail = detail;
  }

  toPublicJSON(requestId, lang = 'en', cfg = null) {
    const safeDetail = cfg ? maskSecrets(this.detail, cfg) : this.detail;
    return {
      success: false,
      requestId,
      error: {
        code: this.code,
        status: this.status,
        retryable: this.retryable,
        message: lang === 'ar' ? this.userMessage.ar : this.userMessage.en,
        messages: this.userMessage,
        detail: safeDetail || undefined
      }
    };
  }
}

function mapProviderHttpError(status, bodyText, cfg) {
  const safeBody = maskSecrets(String(bodyText || '').slice(0, 400), cfg);
  if (status === 400) {
    if (/vision|image|multimodal/i.test(safeBody)) {
      return new NovaError('VISION_UNSUPPORTED', safeBody, 400);
    }
    if (/model/i.test(safeBody) && /(not found|does not exist|invalid model|unknown model)/i.test(safeBody)) {
      return new NovaError('MODEL_NOT_FOUND', safeBody, 404);
    }
    return new NovaError('VALIDATION_ERROR', safeBody, 400);
  }
  if (status === 401) return new NovaError('INVALID_API_KEY', safeBody, 401);
  if (status === 403) return new NovaError('UNAUTHORIZED_PROVIDER', safeBody, 403);
  if (status === 404) return new NovaError('MODEL_NOT_FOUND', safeBody, 404);
  if (status === 429) return new NovaError('RATE_LIMIT_EXCEEDED', safeBody, 429);
  if (status >= 500) return new NovaError('PROVIDER_ERROR', safeBody, status);
  return new NovaError('PROVIDER_ERROR', safeBody, status || 502);
}

module.exports = {
  ERROR_MESSAGES,
  NovaError,
  mapProviderHttpError
};
