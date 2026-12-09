/* NOVA 2.0 Security, Profile Schema Validation & Safe Markdown DOM Renderer */
(function (global) {
  'use strict';

  const VALID_ORB_STYLES = new Set(['neural-core', 'quantum-rings', 'plasma-sphere', 'minimal-pulse']);
  const VALID_APPEARANCE_MODES = new Set(['automatic', 'custom', 'hybrid']);
  const VALID_THEMES = new Set(['obsidian', 'midnight-violet', 'arctic-slate', 'deep-abyss']);
  const VALID_LAYOUTS = new Set(['spatial-command', 'focused-minimal', 'telemetry-dock']);
  const VALID_STATES = ['IDLE', 'LISTENING', 'THINKING', 'ANALYZING', 'SPEAKING', 'EXECUTING', 'SUCCESS', 'ERROR'];
  const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

  function isPlainObject(v) {
    return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  }

  function validateProfileSchema(input, defaults) {
    if (!isPlainObject(input)) {
      return { valid: false, error: 'Profile must be a JSON object.' };
    }

    const errors = [];
    const profileName = typeof input.profileName === 'string' && input.profileName.trim()
      ? input.profileName.trim().slice(0, 64)
      : null;
    if (!profileName) errors.push('profileName must be a non-empty string.');

    if (!isPlainObject(input.orb)) {
      errors.push('orb configuration object is required.');
    }
    if (!isPlainObject(input.theme)) {
      errors.push('theme configuration object is required.');
    }
    if (!isPlainObject(input.dashboard)) {
      errors.push('dashboard configuration object is required.');
    }

    if (errors.length > 0) {
      return { valid: false, error: errors.join(' ') };
    }

    const orbStyle = input.orb.style;
    if (!VALID_ORB_STYLES.has(orbStyle)) {
      errors.push(`Unsupported orb.style "${String(orbStyle)}".`);
    }

    const primaryColor = typeof input.orb.primaryColor === 'string' ? input.orb.primaryColor.trim().toUpperCase() : '';
    if (!HEX_RE.test(primaryColor)) {
      errors.push('orb.primaryColor must be a strict #RRGGBB hex color.');
    }

    const sizeNum = Number(input.orb.size);
    if (!Number.isFinite(sizeNum) || sizeNum < 40 || sizeNum > 100) {
      errors.push('orb.size must be a number between 40 and 100.');
    }

    const appearanceMode = input.orb.appearanceMode || defaults.orb.appearanceMode;
    if (!VALID_APPEARANCE_MODES.has(appearanceMode)) {
      errors.push(`Unsupported orb.appearanceMode "${String(appearanceMode)}".`);
    }

    const themeName = input.theme.name;
    if (!VALID_THEMES.has(themeName)) {
      errors.push(`Unsupported theme.name "${String(themeName)}".`);
    }

    const layoutName = input.dashboard.layout;
    if (!VALID_LAYOUTS.has(layoutName)) {
      errors.push(`Unsupported dashboard.layout "${String(layoutName)}".`);
    }

    const mergedOverrides = { ...defaults.orb.stateOverrides };
    if (input.orb.stateOverrides !== undefined) {
      if (!isPlainObject(input.orb.stateOverrides)) {
        errors.push('orb.stateOverrides must be an object.');
      } else {
        for (const st of VALID_STATES) {
          if (input.orb.stateOverrides[st] !== undefined) {
            const c = String(input.orb.stateOverrides[st]).trim().toUpperCase();
            if (!HEX_RE.test(c)) {
              errors.push(`Invalid stateOverrides.${st} hex color.`);
            } else {
              mergedOverrides[st] = c;
            }
          }
        }
      }
    }

    if (errors.length > 0) {
      return { valid: false, error: errors.join(' ') };
    }

    return {
      valid: true,
      config: {
        profileName,
        orb: {
          style: orbStyle,
          primaryColor,
          size: Math.round(sizeNum),
          appearanceMode,
          stateOverrides: mergedOverrides
        },
        theme: { name: themeName },
        dashboard: { layout: layoutName }
      }
    };
  }

  function isSafeHttpUrl(rawUrl) {
    try {
      const base = (typeof window !== "undefined" && window.location) ? window.location.origin : "http://localhost";
      const parsed = new URL(rawUrl, base);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch (_) {
      return false;
    }
  }

  // Appends inline formatted text (bold, italic, inline code, safe links) using pure DOM nodes (no innerHTML).
  function appendInlineMarkdown(parent, text) {
    const tokenRe = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[([^\]\n]+)\]\(([^)\s]+)\))/g;
    let lastIdx = 0;
    let match;

    while ((match = tokenRe.exec(text)) !== null) {
      if (match.index > lastIdx) {
        parent.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
      }
      const token = match[0];
      if (token.startsWith('`') && token.endsWith('`')) {
        const code = document.createElement('code');
        code.className = 'md-inline-code';
        code.textContent = token.slice(1, -1);
        parent.appendChild(code);
      } else if (token.startsWith('**') && token.endsWith('**')) {
        const strong = document.createElement('strong');
        strong.textContent = token.slice(2, -2);
        parent.appendChild(strong);
      } else if (token.startsWith('*') && token.endsWith('*')) {
        const em = document.createElement('em');
        em.textContent = token.slice(1, -1);
        parent.appendChild(em);
      } else if (match[2] && match[3]) {
        const label = match[2];
        const url = match[3];
        if (isSafeHttpUrl(url)) {
          const a = document.createElement('a');
          a.href = url;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.className = 'md-link';
          a.textContent = label;
          parent.appendChild(a);
        } else {
          parent.appendChild(document.createTextNode(label));
        }
      }
      lastIdx = tokenRe.lastIndex;
    }

    if (lastIdx < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIdx)));
    }
  }

  // Renders Markdown safely into a target DOM container without innerHTML.
  function renderSafeMarkdownToElement(container, markdownText, copyLabel = 'Copy') {
    container.textContent = '';
    const text = String(markdownText || '');
    const lines = text.split(/\r?\n/);

    let i = 0;
    while (i < lines.length) {
      const line = lines[i];

      // Fenced code block
      if (line.trim().startsWith('```')) {
        const lang = line.trim().slice(3).trim();
        const codeLines = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i++;
        }
        i++; // skip closing ```

        const wrapper = document.createElement('div');
        wrapper.className = 'md-code-wrap';

        const header = document.createElement('div');
        header.className = 'md-code-header';
        const langSpan = document.createElement('span');
        langSpan.textContent = lang || 'code';
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'md-copy-btn';
        copyBtn.textContent = copyLabel;
        const codeStr = codeLines.join('\n');
        copyBtn.addEventListener('click', () => {
          navigator.clipboard?.writeText(codeStr).catch(() => {});
        });
        header.append(langSpan, copyBtn);

        const pre = document.createElement('pre');
        pre.className = 'md-pre';
        const codeEl = document.createElement('code');
        codeEl.textContent = codeStr;
        pre.appendChild(codeEl);

        wrapper.append(header, pre);
        container.appendChild(wrapper);
        continue;
      }

      // Headings
      const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
      if (headingMatch) {
        const lvl = headingMatch[1].length;
        const h = document.createElement(`h${lvl + 2}`); // h3..h5 inside chat
        h.className = 'md-heading';
        appendInlineMarkdown(h, headingMatch[2]);
        container.appendChild(h);
        i++;
        continue;
      }

      // Ordered list
      if (/^\s*\d+\.\s+/.test(line)) {
        const ol = document.createElement('ol');
        ol.className = 'md-list';
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          const li = document.createElement('li');
          appendInlineMarkdown(li, lines[i].replace(/^\s*\d+\.\s+/, ''));
          ol.appendChild(li);
          i++;
        }
        container.appendChild(ol);
        continue;
      }

      // Unordered list
      if (/^\s*[-*]\s+/.test(line)) {
        const ul = document.createElement('ul');
        ul.className = 'md-list';
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
          const li = document.createElement('li');
          appendInlineMarkdown(li, lines[i].replace(/^\s*[-*]\s+/, ''));
          ul.appendChild(li);
          i++;
        }
        container.appendChild(ul);
        continue;
      }

      // Blank line
      if (!line.trim()) {
        i++;
        continue;
      }

      // Paragraph
      const p = document.createElement('p');
      p.className = 'md-p';
      appendInlineMarkdown(p, line);
      container.appendChild(p);
      i++;
    }
  }

  const exported = {
    VALID_ORB_STYLES,
    VALID_APPEARANCE_MODES,
    VALID_THEMES,
    VALID_LAYOUTS,
    VALID_STATES,
    validateProfileSchema,
    isSafeHttpUrl,
    renderSafeMarkdownToElement
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    global.NovaSecurity = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
