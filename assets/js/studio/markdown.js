// DiscordPHP Message Studio — XSS-safe Discord Markdown renderer.
// Escapes all HTML entities before applying Discord formatting rules.

export function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[ch]);
}

function formatDiscordTimestamp(unixSeconds, style) {
  const date = new Date(Number(unixSeconds) * 1000);
  if (Number.isNaN(date.getTime())) {
    return `&lt;t:${escapeHtml(unixSeconds)}&gt;`;
  }
  const styles = {
    t: () => date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
    T: () => date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' }),
    d: () => date.toLocaleDateString(undefined, { year: 'numeric', month: '2-digit', day: '2-digit' }),
    D: () => date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }),
    f: () => date.toLocaleString(undefined, { year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
    F: () => date.toLocaleString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
    R: () => {
      const diff = Math.round((date.getTime() - Date.now()) / 1000);
      const abs = Math.abs(diff);
      const rtf = typeof Intl !== 'undefined' && Intl.RelativeTimeFormat
        ? new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
        : null;
      const fmt = (value, unit) => (rtf ? rtf.format(value, unit) : `${value} ${unit}`);
      if (abs < 60) return fmt(diff, 'second');
      if (abs < 3600) return fmt(Math.round(diff / 60), 'minute');
      if (abs < 86400) return fmt(Math.round(diff / 3600), 'hour');
      return fmt(Math.round(diff / 86400), 'day');
    },
  };
  const rendered = (styles[style] ?? styles.f)();
  return `<time class="dc-timestamp" title="${escapeHtml(date.toISOString())}">${escapeHtml(rendered)}</time>`;
}

function renderInline(escaped) {
  const stash = [];
  const hold = (html) => {
    const idx = stash.length;
    stash.push(html);
    return `\u0000${idx}\u0000`;
  };

  // Inline code first so formatting inside backticks is untouched.
  let out = escaped.replace(/`([^`\n]+)`/g, (_, code) => hold(`<code class="dc-inline-code">${code}</code>`));

  // Masked links [label](https://...)
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) =>
    hold(`<a class="dc-link" href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`),
  );

  // Bare http(s) URLs
  out = out.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, (_, lead, url) =>
    `${lead}${hold(`<a class="dc-link" href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`)}`,
  );

  // Discord timestamps <t:1234567890:R>
  out = out.replace(/&lt;t:(-?\d+)(?::([tTdDfFR]))?&gt;/g, (_, ts, style) =>
    hold(formatDiscordTimestamp(ts, style || 'f')),
  );

  // Mentions & channels
  out = out.replace(/&lt;@!?(\d+)&gt;/g, (_, id) => hold(`<span class="dc-mention">@user-${id.slice(-4)}</span>`));
  out = out.replace(/&lt;@&amp;(\d+)&gt;/g, (_, id) => hold(`<span class="dc-mention dc-mention-role">@role-${id.slice(-4)}</span>`));
  out = out.replace(/&lt;#(\d+)&gt;/g, (_, id) => hold(`<span class="dc-mention">#channel-${id.slice(-4)}</span>`));
  out = out.replace(/(^|[\s(])(@everyone|@here)\b/g, (_, lead, tag) => `${lead}${hold(`<span class="dc-mention">${tag}</span>`)}`);

  // Custom emoji <:name:123>
  out = out.replace(/&lt;a?:([A-Za-z0-9_]{1,32}):\d+&gt;/g, (_, name) =>
    hold(`<span class="dc-custom-emoji" title=":${name}:">:${name}:</span>`),
  );

  // Spoilers ||text||
  out = out.replace(/\|\|([^|\n]+?)\|\|/g, (_, inner) =>
    `<span class="dc-spoiler" role="button" tabindex="0" title="Click to reveal spoiler">${inner}</span>`,
  );

  // Bold, underline, italic, strikethrough
  out = out
    .replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>')
    .replace(/__([\s\S]+?)__/g, '<u>$1</u>')
    .replace(/~~([\s\S]+?)~~/g, '<s>$1</s>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>')
    .replace(/(^|[^_\w])_([^_\s][^_]*?)_(?!\w)/g, '$1<em>$2</em>');

  return out.replace(/\u0000(\d+)\u0000/g, (_, i) => stash[Number(i)]);
}

/**
 * Renders Discord-flavored Markdown safely to HTML.
 */
export function renderDiscordMarkdown(raw) {
  const source = String(raw ?? '').replace(/\r\n/g, '\n');
  if (!source) return '';

  // Extract fenced code blocks before line parsing.
  const codeBlocks = [];
  const withPlaceholders = source.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_, lang, body) => {
    const idx = codeBlocks.length;
    const cleanBody = body.replace(/\n$/, '');
    const langAttr = lang ? ` data-lang="${escapeHtml(lang)}"` : '';
    codeBlocks.push(`<pre class="dc-code-block"${langAttr}><code>${escapeHtml(cleanBody)}</code></pre>`);
    return `\n\u0001CODEBLOCK_${idx}\u0001\n`;
  });

  const lines = withPlaceholders.split('\n');
  const html = [];
  let listItems = null;
  let quoteLines = null;

  const flushList = () => {
    if (listItems) {
      html.push(`<ul class="dc-md-list">${listItems.map((item) => `<li>${renderInline(escapeHtml(item))}</li>`).join('')}</ul>`);
      listItems = null;
    }
  };
  const flushQuote = () => {
    if (quoteLines) {
      html.push(`<blockquote class="dc-quote">${quoteLines.map((l) => renderInline(escapeHtml(l))).join('<br>')}</blockquote>`);
      quoteLines = null;
    }
  };

  for (const line of lines) {
    const codeMatch = line.match(/^\u0001CODEBLOCK_(\d+)\u0001$/);
    if (codeMatch) {
      flushList();
      flushQuote();
      html.push(codeBlocks[Number(codeMatch[1])]);
      continue;
    }

    const hMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (hMatch) {
      flushList();
      flushQuote();
      const level = hMatch[1].length;
      html.push(`<div class="dc-h${level}">${renderInline(escapeHtml(hMatch[2]))}</div>`);
      continue;
    }

    const subMatch = line.match(/^-#\s+(.+)$/);
    if (subMatch) {
      flushList();
      flushQuote();
      html.push(`<div class="dc-subtext">${renderInline(escapeHtml(subMatch[1]))}</div>`);
      continue;
    }

    const quoteMatch = line.match(/^>\s?(.*)$/);
    if (quoteMatch) {
      flushList();
      (quoteLines ??= []).push(quoteMatch[1]);
      continue;
    }

    const bulletMatch = line.match(/^\s*[-*]\s+(.+)$/);
    if (bulletMatch) {
      flushQuote();
      (listItems ??= []).push(bulletMatch[1]);
      continue;
    }

    flushList();
    flushQuote();

    if (line.trim() === '') {
      html.push('<div class="dc-md-spacer"></div>');
    } else {
      html.push(`<div class="dc-md-line">${renderInline(escapeHtml(line))}</div>`);
    }
  }

  flushList();
  flushQuote();
  return html.join('');
}
