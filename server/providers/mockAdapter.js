'use strict';

/**
 * Local Mock AI Provider for Development & Demo Mode.
 * Used ONLY when AI_PROVIDER=mock or when no AI_API_KEY is configured yet.
 * Always marks responses with isMock: true so they are never mistaken for live LLM output.
 */
async function generateMock({ cfg, messages, signal, stream = false, onToken }) {
  const lastUser = [...messages].reverse().find(m => m.role === 'user');
  const prevUsers = messages.filter(m => m.role === 'user');
  const text = (lastUser?.content || '').trim();
  const isArabic = /[\u0600-\u06FF]/.test(text);

  const attachments = Array.isArray(lastUser?.attachments) ? lastUser.attachments : [];
  const imageCount = attachments.filter(a => a.kind === 'image').length;
  const docs = attachments.filter(a => a.kind === 'document');

  let bodyText = '';

  if (imageCount > 0) {
    bodyText = isArabic
      ? `[وضع العرض التجريبي — MOCK AI]\n\nتم استلام ${imageCount} صورة عبر الخادم المحلي. في وضع المحاكاة لا يتم تشغيل نموذج رؤية خارجي؛ أضف مفتاح API في ملف .env لتحليل الصور فعلياً.`
      : `[DEMO MODE — MOCK AI]\n\nReceived ${imageCount} image(s) on the local backend. In mock mode, no external vision model is called; configure AI_API_KEY in .env for real visual analysis.`;
  } else if (docs.length > 0) {
    const docSummary = docs.map(d => `- **${d.name}** (${d.extractedText ? `${d.extractedText.length} chars extracted` : d.mimeType})`).join('\n');
    bodyText = isArabic
      ? `[وضع العرض التجريبي — MOCK AI]\n\nتمت قراءة الملفات المرفقة على الخادم:\n${docSummary}\n\nأضف مفتاح API في ملف .env لتحليل المستندات عبر نموذج ذكاء اصطناعي حقيقي.`
      : `[DEMO MODE — MOCK AI]\n\nProcessed attached document(s) on the backend:\n${docSummary}\n\nConfigure AI_API_KEY in .env to analyze these documents with a live AI model.`;
  } else if (/example|مثال|explain again|اشرح|shorter|أقصر|earlier|سابق|continue|تابع/i.test(text) && prevUsers.length > 1) {
    const earlierPrompt = prevUsers[prevUsers.length - 2]?.content || '';
    bodyText = isArabic
      ? `[وضع العرض التجريبي — MOCK AI]\n\nمتابعةً لسؤالك السابق ("${earlierPrompt.slice(0, 80)}"): سياق المحادثة محفوظ ويتم إرساله بنجاح مع كل طلب.`
      : `[DEMO MODE — MOCK AI]\n\nFollowing up on your earlier message ("${earlierPrompt.slice(0, 80)}"): conversation history is preserved and sent with each request.`;
  } else {
    bodyText = isArabic
      ? `[وضع العرض التجريبي — MOCK AI]\n\nتم استلام رسالتك: "${text}".\nهذه استجابة محاكاة محلية لاختبار الواجهة والتدفق. لتفعيل الذكاء الاصطناعي الحقيقي، أضف AI_API_KEY في ملف .env.`
      : `[DEMO MODE — MOCK AI]\n\nReceived your message: "${text}".\nThis is a local mock development response verifying end-to-end backend/frontend flow. Add AI_API_KEY in .env to connect a live AI model.`;
  }

  if (stream && onToken) {
    const tokens = bodyText.split(/(\s+)/);
    for (const tok of tokens) {
      if (signal?.aborted) {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        throw err;
      }
      onToken(tok);
      await new Promise(r => setTimeout(r, 12));
    }
  }

  return {
    content: bodyText,
    usage: null,
    model: cfg.model || 'nova-local-mock',
    isMock: true
  };
}

module.exports = { generateMock };
