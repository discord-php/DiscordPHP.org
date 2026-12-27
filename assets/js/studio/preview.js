// DiscordPHP Message Studio — Discord-accurate live message preview renderer (Dark & Light).

import { escapeHtml, renderDiscordMarkdown } from './markdown.js';
import {
  COMPONENT_TYPES,
  SELECT_TYPES,
  intToHex,
  stripAttachmentPrefix,
} from './schema.js';

function safeUrl(url) {
  const value = String(url ?? '').trim();
  if (/^https?:\/\//i.test(value)) return value;
  return '';
}

function renderEmoji(emoji) {
  if (!emoji) return '';
  if (typeof emoji === 'string') {
    const custom = emoji.trim().match(/^<a?:([A-Za-z0-9_]{1,32}):(\d{17,22})>$/);
    if (custom) {
      return `<span class="dc-btn-emoji dc-custom-emoji">:${escapeHtml(custom[1])}:</span>`;
    }
    return `<span class="dc-btn-emoji">${escapeHtml(emoji.trim())}</span>`;
  }
  if (emoji.name) {
    return `<span class="dc-btn-emoji">${escapeHtml(emoji.id ? `:${emoji.name}:` : emoji.name)}</span>`;
  }
  return '';
}

function renderButton(btn) {
  const style = Number(btn.style || 1);
  const styleClass = {
    1: 'dc-btn-primary',
    2: 'dc-btn-secondary',
    3: 'dc-btn-success',
    4: 'dc-btn-danger',
    5: 'dc-btn-link',
  }[style] ?? 'dc-btn-primary';
  const disabled = btn.disabled ? ' disabled aria-disabled="true"' : '';
  const emoji = renderEmoji(btn.emoji);
  const label = escapeHtml(btn.label || '');
  const externalIcon = style === 5
    ? '<svg class="dc-link-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M6.5 3a.5.5 0 0 0 0 1h4.793L3.146 12.146a.5.5 0 0 0 .708.708L12 4.707V9.5a.5.5 0 0 0 1 0v-6a.5.5 0 0 0-.5-.5h-6Z"/></svg>'
    : '';

  if (style === 5 && !btn.disabled) {
    const href = safeUrl(btn.url);
    if (href) {
      return `<a class="dc-btn ${styleClass}" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${emoji}<span>${label || 'Link'}</span>${externalIcon}</a>`;
    }
  }
  return `<button type="button" class="dc-btn ${styleClass}"${disabled} title="${escapeHtml(style === 5 ? (btn.url || 'Missing URL') : `custom_id: ${btn.custom_id || ''}`)}">${emoji}<span>${label || 'Button'}</span>${externalIcon}</button>`;
}

function renderSelect(sel) {
  const typeLabel = {
    [COMPONENT_TYPES.STRING_SELECT]: 'Make a selection',
    [COMPONENT_TYPES.USER_SELECT]: 'Select users',
    [COMPONENT_TYPES.ROLE_SELECT]: 'Select roles',
    [COMPONENT_TYPES.MENTIONABLE_SELECT]: 'Select users or roles',
    [COMPONENT_TYPES.CHANNEL_SELECT]: 'Select channels',
  }[Number(sel.type)] ?? 'Select an option';

  const placeholder = sel.placeholder || typeLabel;
  const disabledClass = sel.disabled ? ' is-disabled' : '';
  const options = Number(sel.type) === COMPONENT_TYPES.STRING_SELECT && Array.isArray(sel.options) ? sel.options : [];
  const defaultOpt = options.find((o) => o.default);

  const optionsHtml = options.length > 0
    ? `<div class="dc-select-menu" hidden>${options.map((opt) => `
        <div class="dc-select-opt${opt.default ? ' is-default' : ''}">
          <div class="dc-select-opt-main">${renderEmoji(opt.emoji)}<span>${escapeHtml(opt.label || opt.value || 'Option')}</span></div>
          ${opt.description ? `<div class="dc-select-opt-desc">${escapeHtml(opt.description)}</div>` : ''}
        </div>`).join('')}</div>`
    : `<div class="dc-select-menu" hidden><div class="dc-select-opt"><div class="dc-select-opt-desc">Discord populates ${escapeHtml(typeLabel.toLowerCase())} dynamically in client.</div></div></div>`;

  return `
    <div class="dc-select-wrap${disabledClass}">
      <button type="button" class="dc-select-trigger" data-dc-select-toggle${sel.disabled ? ' disabled' : ''}>
        <span class="dc-select-placeholder">${escapeHtml(defaultOpt ? defaultOpt.label : placeholder)}</span>
        <span class="dc-select-chevron" aria-hidden="true">▾</span>
      </button>
      ${optionsHtml}
    </div>`;
}

function renderMediaBox(url, alt, spoiler, extraClass = '') {
  const cleanUrl = String(url ?? '').trim();
  const isAttachment = /^attachment:\/\//i.test(cleanUrl);
  const httpUrl = safeUrl(cleanUrl);
  const spoilerAttr = spoiler ? ' data-spoiler="true"' : '';
  const spoilerOverlay = spoiler ? '<span class="dc-media-spoiler-badge">SPOILER</span>' : '';

  if (httpUrl) {
    return `<div class="dc-media-frame ${extraClass}${spoiler ? ' is-spoiler' : ''}"${spoilerAttr}><img src="${escapeHtml(httpUrl)}" alt="${escapeHtml(alt || 'Media preview')}" loading="lazy">${spoilerOverlay}</div>`;
  }
  const label = isAttachment ? stripAttachmentPrefix(cleanUrl) : (cleanUrl || 'No media URL');
  return `<div class="dc-media-frame dc-media-placeholder ${extraClass}${spoiler ? ' is-spoiler' : ''}"${spoilerAttr}><span>${escapeHtml(isAttachment ? `📎 ${label}` : label)}</span>${spoilerOverlay}</div>`;
}

function renderV2Component(node) {
  if (!node || typeof node !== 'object') return '';
  const type = Number(node.type);

  switch (type) {
    case COMPONENT_TYPES.TEXT_DISPLAY:
      return `<div class="dc-text-display">${renderDiscordMarkdown(node.content)}</div>`;

    case COMPONENT_TYPES.SEPARATOR: {
      const spacingClass = Number(node.spacing) === 2 ? 'dc-sep-large' : 'dc-sep-small';
      const dividerClass = node.divider === false ? 'dc-sep-blank' : 'dc-sep-line';
      return `<div class="dc-separator ${spacingClass} ${dividerClass}" role="separator"></div>`;
    }

    case COMPONENT_TYPES.SECTION: {
      const texts = (node.components ?? []).map((child) => renderV2Component(child)).join('');
      let accessoryHtml = '';
      if (node.accessory) {
        if (Number(node.accessory.type) === COMPONENT_TYPES.THUMBNAIL) {
          accessoryHtml = renderMediaBox(
            node.accessory.media?.url,
            node.accessory.description,
            node.accessory.spoiler === true,
            'dc-thumb',
          );
        } else if (Number(node.accessory.type) === COMPONENT_TYPES.BUTTON) {
          accessoryHtml = `<div class="dc-section-btn">${renderButton(node.accessory)}</div>`;
        }
      }
      return `<div class="dc-section"><div class="dc-section-text">${texts}</div><div class="dc-section-accessory">${accessoryHtml}</div></div>`;
    }

    case COMPONENT_TYPES.MEDIA_GALLERY: {
      const items = Array.isArray(node.items) ? node.items : [];
      const countClass = `dc-gallery-n${Math.min(items.length, 4)}`;
      return `<div class="dc-gallery ${countClass}">${items.map((item) =>
        renderMediaBox(item.media?.url, item.description, item.spoiler === true, 'dc-gallery-item'),
      ).join('')}</div>`;
    }

    case COMPONENT_TYPES.FILE: {
      const filename = stripAttachmentPrefix(node.file?.url ?? '') || 'attachment.txt';
      const spoilerClass = node.spoiler ? ' is-spoiler' : '';
      return `
        <div class="dc-file-card${spoilerClass}"${node.spoiler ? ' data-spoiler="true"' : ''}>
          <div class="dc-file-icon" aria-hidden="true">📄</div>
          <div class="dc-file-meta">
            <div class="dc-file-name">${escapeHtml(filename)}</div>
            <div class="dc-file-sub">attachment://${escapeHtml(filename)}</div>
          </div>
          ${node.spoiler ? '<span class="dc-media-spoiler-badge">SPOILER</span>' : ''}
        </div>`;
    }

    case COMPONENT_TYPES.ACTION_ROW: {
      const children = Array.isArray(node.components) ? node.components : [];
      const hasSelect = children.some((c) => SELECT_TYPES.has(Number(c?.type)));
      const inner = children.map((child) => (
        Number(child.type) === COMPONENT_TYPES.BUTTON ? renderButton(child) : renderSelect(child)
      )).join('');
      return `<div class="dc-action-row${hasSelect ? ' is-select-row' : ''}">${inner}</div>`;
    }

    case COMPONENT_TYPES.CONTAINER: {
      const hex = intToHex(node.accent_color);
      const styleAttr = hex ? ` style="--dc-accent: ${hex};"` : '';
      const accentClass = hex ? ' has-accent' : '';
      const spoilerClass = node.spoiler ? ' is-spoiler' : '';
      const inner = (node.components ?? []).map(renderV2Component).join('');
      return `<div class="dc-container${accentClass}${spoilerClass}"${styleAttr}${node.spoiler ? ' data-spoiler="true"' : ''}>${inner}${node.spoiler ? '<span class="dc-media-spoiler-badge">SPOILER</span>' : ''}</div>`;
    }

    default:
      return '';
  }
}

function renderEmbed(embed) {
  const hex = intToHex(embed.color);
  const styleAttr = hex ? ` style="--dc-embed-color: ${hex};"` : '';
  const hasThumb = Boolean(safeUrl(embed.thumbnail?.url));

  const authorHtml = embed.author?.name ? (() => {
    const icon = safeUrl(embed.author.icon_url)
      ? `<img class="dc-embed-author-icon" src="${escapeHtml(safeUrl(embed.author.icon_url))}" alt="">`
      : '';
    const nameText = escapeHtml(embed.author.name);
    const link = safeUrl(embed.author.url);
    const nameHtml = link
      ? `<a class="dc-embed-author-link" href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">${nameText}</a>`
      : `<span>${nameText}</span>`;
    return `<div class="dc-embed-author">${icon}${nameHtml}</div>`;
  })() : '';

  const titleHtml = embed.title ? (() => {
    const text = escapeHtml(embed.title);
    const link = safeUrl(embed.url);
    return link
      ? `<div class="dc-embed-title"><a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">${text}</a></div>`
      : `<div class="dc-embed-title">${text}</div>`;
  })() : '';

  const descHtml = embed.description
    ? `<div class="dc-embed-desc">${renderDiscordMarkdown(embed.description)}</div>`
    : '';

  const fieldsHtml = Array.isArray(embed.fields) && embed.fields.length > 0
    ? `<div class="dc-embed-fields">${embed.fields.map((f) => `
        <div class="dc-embed-field${f.inline ? ' is-inline' : ''}">
          <div class="dc-embed-field-name">${escapeHtml(f.name || '\u200b')}</div>
          <div class="dc-embed-field-val">${renderDiscordMarkdown(f.value || '\u200b')}</div>
        </div>`).join('')}</div>`
    : '';

  const thumbHtml = hasThumb
    ? `<img class="dc-embed-thumb" src="${escapeHtml(safeUrl(embed.thumbnail.url))}" alt="Embed thumbnail" loading="lazy">`
    : '';

  const imageHtml = safeUrl(embed.image?.url)
    ? `<div class="dc-embed-image"><img src="${escapeHtml(safeUrl(embed.image.url))}" alt="Embed image" loading="lazy"></div>`
    : '';

  const footerParts = [];
  if (embed.footer?.text) footerParts.push(escapeHtml(embed.footer.text));
  if (embed.timestamp) {
    const d = new Date(embed.timestamp);
    footerParts.push(escapeHtml(Number.isNaN(d.getTime()) ? embed.timestamp : d.toLocaleString()));
  }
  const footerHtml = footerParts.length > 0 ? (() => {
    const icon = safeUrl(embed.footer?.icon_url)
      ? `<img class="dc-embed-footer-icon" src="${escapeHtml(safeUrl(embed.footer.icon_url))}" alt="">`
      : '';
    return `<div class="dc-embed-footer">${icon}<span>${footerParts.join(' • ')}</span></div>`;
  })() : '';

  return `
    <article class="dc-embed${hasThumb ? ' has-thumb' : ''}"${styleAttr}>
      <div class="dc-embed-grid">
        <div class="dc-embed-main">
          ${authorHtml}
          ${titleHtml}
          ${descHtml}
          ${fieldsHtml}
        </div>
        ${thumbHtml}
      </div>
      ${imageHtml}
      ${footerHtml}
    </article>`;
}

/**
 * Renders the Discord message canvas inside `container`.
 */
export function renderDiscordPreview(container, state, previewTheme = 'dark') {
  container.dataset.dcTheme = previewTheme;

  const username = state.profile?.username || 'D.PHP';
  const avatarUrl = safeUrl(state.profile?.avatar_url) || 'assets/images/discordphp.png';
  const now = new Date();
  const timeStr = `Today at ${now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;

  let bodyHtml = '';
  if (state.mode === 'link-preview') {
    const rootContainer = (state.components ?? []).find((c) => Number(c.type) === COMPONENT_TYPES.CONTAINER);
    bodyHtml = `
      <div class="dc-link-unfurl-url">https://discordphp.org/studio.html</div>
      <div class="dc-v2-stack">${rootContainer ? renderV2Component(rootContainer) : '<div class="dc-empty">Add a Container to preview link embed.</div>'}</div>`;
  } else if (state.mode === 'v2') {
    const blocks = (state.components ?? []).map(renderV2Component).join('');
    bodyHtml = `<div class="dc-v2-stack">${blocks || '<div class="dc-empty">Add a Container, Section, or TextDisplay to start building.</div>'}</div>`;
  } else {
    const contentHtml = state.content
      ? `<div class="dc-msg-content">${renderDiscordMarkdown(state.content)}</div>`
      : '';
    const embedsHtml = (state.embeds ?? []).length > 0
      ? `<div class="dc-embeds">${state.embeds.map(renderEmbed).join('')}</div>`
      : '';
    const rowsHtml = (state.components ?? []).length > 0
      ? `<div class="dc-v1-rows">${state.components.map(renderV2Component).join('')}</div>`
      : '';
    bodyHtml = (contentHtml || embedsHtml || rowsHtml)
      ? `${contentHtml}${embedsHtml}${rowsHtml}`
      : '<div class="dc-empty">Type message content or add an embed / action row.</div>';
  }

  container.innerHTML = `
    <div class="dc-message">
      <img class="dc-avatar" src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(username)} avatar">
      <div class="dc-msg-body">
        <div class="dc-msg-head">
          <span class="dc-username">${escapeHtml(username)}</span>
          <span class="dc-app-badge">APP</span>
          <span class="dc-msg-time">${escapeHtml(timeStr)}</span>
          ${state.mode === 'v2' ? '<span class="dc-flag-pill">Components V2</span>' : ''}
          ${state.mode === 'link-preview' ? '<span class="dc-flag-pill">Component Link Preview</span>' : ''}
        </div>
        ${bodyHtml}
      </div>
    </div>`;

  // Interactive preview affordances: reveal spoilers & toggle select dropdown preview.
  container.querySelectorAll('.dc-spoiler').forEach((el) => {
    const toggle = () => el.classList.toggle('is-revealed');
    el.addEventListener('click', toggle);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    });
  });

  container.querySelectorAll('[data-spoiler="true"]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('a, button')) return;
      el.classList.toggle('is-revealed');
    });
  });

  container.querySelectorAll('[data-dc-select-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const menu = btn.nextElementSibling;
      if (menu) menu.hidden = !menu.hidden;
    });
  });
}
