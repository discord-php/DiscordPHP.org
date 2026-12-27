// DiscordPHP Message Studio — Verified team-reflex/discord-php v10.65+ PHP Code Generator.
// Strictly follows verified DiscordPHP APIs & avoids all documented builder gotchas:
// - Canonical namespaces (Discord\Parts\Channel\Message\*, Discord\Builders\*)
// - File::new('name.ext') without 'attachment://' prefix (DiscordPHP auto-prepends it)
// - Thumbnail::setSpoiler(true) / Container::setSpoiler(true) / File::setSpoiler(true) omitted when false
// - Button always sets ->setLabel(...) on non-premium buttons
// - Separator never passes null to ->setSpacing(...)
// - AllowedMentions::none() or ->setParse([...]) before addUser/addRole
// - Stateless custom_id (never generates Button::setListener() closures)

import {
  COMPONENT_TYPES,
  FLAG_SUPPRESS_EMBEDS,
  FLAG_SUPPRESS_NOTIFICATIONS,
  buildDiscordPayload,
  hexToInt,
  serializeLinkPreviewJson,
  stripAttachmentPrefix,
} from './schema.js';

function phpString(value) {
  const text = String(value ?? '');
  if (/[\n\r\t]/.test(text)) {
    const escaped = text
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\$/g, '\\$')
      .replace(/\r/g, '\\r')
      .replace(/\n/g, '\\n')
      .replace(/\t/g, '\\t');
    return `"${escaped}"`;
  }
  return `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function phpHexColor(value) {
  const intVal = hexToInt(value);
  if (intVal === null) return null;
  return `0x${intVal.toString(16).toUpperCase().padStart(6, '0')}`;
}

function indent(depth) {
  return '    '.repeat(depth);
}

/**
 * Formats an emoji object or string for DiscordPHP's Button::setEmoji() / Option::setEmoji().
 * DiscordPHP parses custom emoji via explode(':', $emoji, 3) and expects "a:name:id" or ":name:id"
 * without angle brackets.
 */
function formatPhpEmoji(emoji) {
  if (!emoji) return '';
  if (typeof emoji === 'string') {
    const trimmed = emoji.trim();
    if (!trimmed) return '';
    const custom = trimmed.match(/^<(a?):([^:>]+):(\d+)>$/);
    if (custom) {
      return `${custom[1]}:${custom[2]}:${custom[3]}`;
    }
    return trimmed;
  }
  if (typeof emoji === 'object') {
    if (emoji.id && emoji.name) {
      return `${emoji.animated ? 'a' : ''}:${emoji.name}:${emoji.id}`;
    }
    return String(emoji.name ?? '').trim();
  }
  return '';
}

function emitButton(btn, imports, depth) {
  imports.add('Discord\\Builders\\Components\\Button');
  const style = Number(btn.style || 1);
  const label = String(btn.label || 'Button');
  let expr;
  if (style === 5) {
    expr = `Button::link(${phpString(btn.url || 'https://discordphp.org/')})`;
  } else {
    const ctor = { 1: 'primary', 2: 'secondary', 3: 'success', 4: 'danger' }[style] ?? 'primary';
    expr = `Button::${ctor}(${phpString(btn.custom_id || 'button_id')})`;
  }

  const lines = [expr, `${indent(depth + 1)}->setLabel(${phpString(label)})`];
  const emojiStr = formatPhpEmoji(btn.emoji);
  if (emojiStr) {
    lines.push(`${indent(depth + 1)}->setEmoji(${phpString(emojiStr)})`);
  }
  if (btn.disabled === true) {
    lines.push(`${indent(depth + 1)}->setDisabled(true)`);
  }
  return lines.join('\n');
}

function emitSelect(sel, imports, depth) {
  const map = {
    [COMPONENT_TYPES.STRING_SELECT]: 'StringSelect',
    [COMPONENT_TYPES.USER_SELECT]: 'UserSelect',
    [COMPONENT_TYPES.ROLE_SELECT]: 'RoleSelect',
    [COMPONENT_TYPES.MENTIONABLE_SELECT]: 'MentionableSelect',
    [COMPONENT_TYPES.CHANNEL_SELECT]: 'ChannelSelect',
  };
  const cls = map[Number(sel.type)] ?? 'StringSelect';
  imports.add(`Discord\\Builders\\Components\\${cls}`);

  const lines = [`${cls}::new(${phpString(sel.custom_id || 'select_id')})`];
  if (sel.placeholder) {
    lines.push(`${indent(depth + 1)}->setPlaceholder(${phpString(sel.placeholder)})`);
  }
  if (sel.min_values !== undefined && Number(sel.min_values) !== 1) {
    lines.push(`${indent(depth + 1)}->setMinValues(${Number(sel.min_values)})`);
  }
  if (sel.max_values !== undefined && Number(sel.max_values) !== 1) {
    lines.push(`${indent(depth + 1)}->setMaxValues(${Number(sel.max_values)})`);
  }
  if (sel.disabled === true) {
    lines.push(`${indent(depth + 1)}->setDisabled(true)`);
  }
  if (Number(sel.type) === COMPONENT_TYPES.STRING_SELECT && Array.isArray(sel.options)) {
    imports.add('Discord\\Builders\\Components\\SelectMenuOption');
    for (const opt of sel.options) {
      const optParts = [`SelectMenuOption::new(${phpString(opt.label || 'Option')}, ${phpString(opt.value || 'value')})`];
      if (opt.description) optParts.push(`->setDescription(${phpString(opt.description)})`);
      const emojiStr = formatPhpEmoji(opt.emoji);
      if (emojiStr) optParts.push(`->setEmoji(${phpString(emojiStr)})`);
      if (opt.default === true) optParts.push('->setDefault(true)');
      lines.push(`${indent(depth + 1)}->addOption(${optParts.join('')})`);
    }
  }
  if (Number(sel.type) === COMPONENT_TYPES.CHANNEL_SELECT && Array.isArray(sel.channel_types) && sel.channel_types.length > 0) {
    lines.push(`${indent(depth + 1)}->setChannelTypes([${sel.channel_types.map(Number).join(', ')}])`);
  }
  return lines.join('\n');
}

function emitComponent(node, imports, attachments, depth) {
  const type = Number(node.type);

  switch (type) {
    case COMPONENT_TYPES.TEXT_DISPLAY:
      imports.add('Discord\\Builders\\Components\\TextDisplay');
      return `TextDisplay::new(${phpString(node.content ?? '')})`;

    case COMPONENT_TYPES.THUMBNAIL: {
      imports.add('Discord\\Builders\\Components\\Thumbnail');
      const url = String(node.media?.url ?? '');
      if (/^attachment:\/\//i.test(url)) {
        attachments.add(stripAttachmentPrefix(url));
      }
      const lines = [`Thumbnail::new(${phpString(url)})`];
      if (node.description) {
        lines.push(`${indent(depth + 1)}->setDescription(${phpString(node.description)})`);
      }
      // Never call setSpoiler(false) — DiscordPHP Thumbnail bug emits spoiler=true whenever set.
      if (node.spoiler === true) {
        lines.push(`${indent(depth + 1)}->setSpoiler(true)`);
      }
      return lines.join('\n');
    }

    case COMPONENT_TYPES.BUTTON:
      return emitButton(node, imports, depth);

    case COMPONENT_TYPES.STRING_SELECT:
    case COMPONENT_TYPES.USER_SELECT:
    case COMPONENT_TYPES.ROLE_SELECT:
    case COMPONENT_TYPES.MENTIONABLE_SELECT:
    case COMPONENT_TYPES.CHANNEL_SELECT:
      return emitSelect(node, imports, depth);

    case COMPONENT_TYPES.ACTION_ROW: {
      imports.add('Discord\\Builders\\Components\\ActionRow');
      const lines = ['ActionRow::new()'];
      for (const child of node.components ?? []) {
        lines.push(`${indent(depth + 1)}->addComponent(${emitComponent(child, imports, attachments, depth + 1)})`);
      }
      return lines.join('\n');
    }

    case COMPONENT_TYPES.SECTION: {
      imports.add('Discord\\Builders\\Components\\Section');
      const lines = ['Section::new()'];
      for (const child of node.components ?? []) {
        lines.push(`${indent(depth + 1)}->addComponent(${emitComponent(child, imports, attachments, depth + 1)})`);
      }
      if (node.accessory) {
        lines.push(`${indent(depth + 1)}->setAccessory(${emitComponent(node.accessory, imports, attachments, depth + 1)})`);
      }
      return lines.join('\n');
    }

    case COMPONENT_TYPES.MEDIA_GALLERY: {
      imports.add('Discord\\Builders\\Components\\MediaGallery');
      imports.add('Discord\\Builders\\Components\\MediaGalleryItem');
      const lines = ['MediaGallery::new()'];
      for (const item of node.items ?? []) {
        const url = String(item.media?.url ?? '');
        const isAttachment = /^attachment:\/\//i.test(url);
        const descArg = item.description ? phpString(item.description) : 'null';
        const spoilerArg = item.spoiler === true ? 'true' : 'false';
        let itemExpr;
        if (isAttachment) {
          const bare = stripAttachmentPrefix(url);
          attachments.add(bare);
          itemExpr = item.description || item.spoiler === true
            ? `MediaGalleryItem::fromAttachment(${phpString(bare)}, ${descArg}, ${spoilerArg})`
            : `MediaGalleryItem::fromAttachment(${phpString(bare)})`;
        } else {
          itemExpr = item.description || item.spoiler === true
            ? `MediaGalleryItem::new(${phpString(url)}, ${descArg}, ${spoilerArg})`
            : `MediaGalleryItem::new(${phpString(url)})`;
        }
        lines.push(`${indent(depth + 1)}->addItem(${itemExpr})`);
      }
      return lines.join('\n');
    }

    case COMPONENT_TYPES.FILE: {
      imports.add('Discord\\Builders\\Components\\File');
      // Never pass 'attachment://' into File::new() — DiscordPHP prepends it automatically!
      const bare = stripAttachmentPrefix(node.file?.url ?? 'attachment.txt') || 'attachment.txt';
      attachments.add(bare);
      const lines = [`File::new(${phpString(bare)})`];
      if (node.spoiler === true) {
        lines.push(`${indent(depth + 1)}->setSpoiler(true)`);
      }
      return lines.join('\n');
    }

    case COMPONENT_TYPES.SEPARATOR: {
      imports.add('Discord\\Builders\\Components\\Separator');
      const spacingConst = Number(node.spacing) === 2 ? 'Separator::SPACING_LARGE' : 'Separator::SPACING_SMALL';
      const dividerLit = node.divider === false ? 'false' : 'true';
      return `Separator::new()->setDivider(${dividerLit})->setSpacing(${spacingConst})`;
    }

    case COMPONENT_TYPES.CONTAINER: {
      imports.add('Discord\\Builders\\Components\\Container');
      const lines = ['Container::new()'];
      const hex = phpHexColor(node.accent_color);
      if (hex !== null) {
        lines.push(`${indent(depth + 1)}->setAccentColor(${hex})`);
      }
      if (node.spoiler === true) {
        lines.push(`${indent(depth + 1)}->setSpoiler(true)`);
      }
      for (const child of node.components ?? []) {
        lines.push(`${indent(depth + 1)}->addComponent(${emitComponent(child, imports, attachments, depth + 1)})`);
      }
      return lines.join('\n');
    }

    default:
      return '/* Unsupported component */';
  }
}

function emitEmbedArray(embed, depth) {
  const entries = [];
  if (embed.title) entries.push(`'title' => ${phpString(embed.title)}`);
  if (embed.url) entries.push(`'url' => ${phpString(embed.url)}`);
  if (embed.description) entries.push(`'description' => ${phpString(embed.description)}`);
  const hex = phpHexColor(embed.color);
  if (hex !== null) entries.push(`'color' => ${hex}`);
  if (embed.timestamp) entries.push(`'timestamp' => ${phpString(embed.timestamp)}`);

  if (embed.author?.name) {
    const a = [`'name' => ${phpString(embed.author.name)}`];
    if (embed.author.url) a.push(`'url' => ${phpString(embed.author.url)}`);
    if (embed.author.icon_url) a.push(`'icon_url' => ${phpString(embed.author.icon_url)}`);
    entries.push(`'author' => [${a.join(', ')}]`);
  }
  if (embed.thumbnail?.url) {
    entries.push(`'thumbnail' => ['url' => ${phpString(embed.thumbnail.url)}]`);
  }
  if (embed.image?.url) {
    entries.push(`'image' => ['url' => ${phpString(embed.image.url)}]`);
  }
  if (embed.footer?.text) {
    const f = [`'text' => ${phpString(embed.footer.text)}`];
    if (embed.footer.icon_url) f.push(`'icon_url' => ${phpString(embed.footer.icon_url)}`);
    entries.push(`'footer' => [${f.join(', ')}]`);
  }
  if (Array.isArray(embed.fields) && embed.fields.length > 0) {
    const fieldLines = embed.fields.map((field) => {
      const parts = [
        `'name' => ${phpString(field.name ?? '')}`,
        `'value' => ${phpString(field.value ?? '')}`,
      ];
      if (field.inline === true) parts.push("'inline' => true");
      return `${indent(depth + 2)}[${parts.join(', ')}]`;
    });
    entries.push(`'fields' => [\n${fieldLines.join(',\n')},\n${indent(depth + 1)}]`);
  }

  return `[\n${entries.map((line) => `${indent(depth + 1)}${line},`).join('\n')}\n${indent(depth)}]`;
}

/**
 * Generates copy-ready, syntax-valid PHP code for team-reflex/discord-php ^10.65.
 * @param {object} state
 * @param {'builder'|'interaction'|'channel'} target
 */
export function generateDiscordPhpCode(state, target = 'builder') {
  const imports = new Set();
  const attachments = new Set();

  if (state.mode === 'link-preview') {
    imports.add('Discord\\Builders\\ComponentEmbedBuilder');
    const payload = buildDiscordPayload(state);
    const containerExpr = emitComponent(payload.component, imports, attachments, 1);
    const useBlock = [...imports].sort().map((cls) => `use ${cls};`).join('\n');
    const escaped = serializeLinkPreviewJson(payload);

    return {
      php: `<?php\n\ndeclare(strict_types=1);\n\n${useBlock}\n\n// Build-time helper for static-host Discord Component Link Previews\n// (display-only root Container, <= 3,000 UTF-8 bytes, Link buttons only).\n$preview = ComponentEmbedBuilder::new(\n    ${containerExpr}\n);\n\n// Outputs <script id="discord:component-embed" type="application/json">...</script>\necho $preview->toScript();\n`,
      htmlSnippet: `<script id="discord:component-embed" type="application/json">${escaped}</script>`,
    };
  }

  imports.add('Discord\\Builders\\MessageBuilder');
  const isV2 = state.mode === 'v2';
  const payload = buildDiscordPayload(state);
  const builderLines = ['$builder = MessageBuilder::new()'];

  if (isV2) {
    builderLines.push('    ->setIsComponentsV2Flag(true)');
  }

  const extraFlags = Number(payload.flags || 0);
  if (!isV2 && (extraFlags & FLAG_SUPPRESS_EMBEDS) !== 0) {
    builderLines.push('    ->setSuppressEmbedsFlag(true)');
  }
  if ((extraFlags & FLAG_SUPPRESS_NOTIFICATIONS) !== 0) {
    builderLines.push('    ->setSuppressNotificationsFlag(true)');
  }

  if (state.allowed_mentions?.disableAll) {
    imports.add('Discord\\Parts\\Channel\\Message\\AllowedMentions');
    builderLines.push('    ->setAllowedMentions(AllowedMentions::none())');
  } else if (Array.isArray(state.allowed_mentions?.parse) && state.allowed_mentions.parse.length < 3) {
    imports.add('Discord\\Parts\\Channel\\Message\\AllowedMentions');
    const parseArr = state.allowed_mentions.parse.map(phpString).join(', ');
    builderLines.push(`    ->setAllowedMentions(AllowedMentions::new()->setParse([${parseArr}]))`);
  }

  if (!isV2) {
    if (payload.content) {
      builderLines.push(`    ->setContent(${phpString(payload.content)})`);
    }
    for (const embed of payload.embeds ?? []) {
      builderLines.push(`    ->addEmbed(${emitEmbedArray(embed, 1)})`);
    }
  }

  for (const comp of payload.components ?? []) {
    builderLines.push(`    ->addComponent(${emitComponent(comp, imports, attachments, 1)})`);
  }

  for (const filename of attachments) {
    builderLines.push(`    ->addFileFromContent(${phpString(filename)}, 'Replace with file contents')`);
  }

  const builderStmt = `${builderLines.join('\n')};`;
  const useBlock = [...imports].sort().map((cls) => `use ${cls};`).join('\n');

  let deliveryBlock = '';
  if (target === 'interaction') {
    deliveryBlock = '\n\n// Inside an Interaction handler (CLI / ReactPHP bot process):\n$interaction->respondWithMessage($builder, ephemeral: false);';
  } else if (target === 'channel') {
    deliveryBlock = '\n\n// Inside an async DiscordPHP bot process (returns a ReactPHP Promise):\n$channel->sendMessage($builder);';
  }

  return {
    php: `<?php\n\ndeclare(strict_types=1);\n\n// Requires team-reflex/discord-php ^10.65 (server-side PHP CLI / ReactPHP bot)\n${useBlock}\n\n${builderStmt}${deliveryBlock}\n`,
    htmlSnippet: null,
  };
}
