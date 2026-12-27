// DiscordPHP Message Studio — canonical state model, presets, payload builder, and GA validator.

export const FLAG_SUPPRESS_EMBEDS = 1 << 2;          // 4
export const FLAG_SUPPRESS_NOTIFICATIONS = 1 << 12;  // 4096
export const FLAG_IS_COMPONENTS_V2 = 1 << 15;        // 32768

export const COMPONENT_TYPES = {
  ACTION_ROW: 1,
  BUTTON: 2,
  STRING_SELECT: 3,
  USER_SELECT: 5,
  ROLE_SELECT: 6,
  MENTIONABLE_SELECT: 7,
  CHANNEL_SELECT: 8,
  SECTION: 9,
  TEXT_DISPLAY: 10,
  THUMBNAIL: 11,
  MEDIA_GALLERY: 12,
  FILE: 13,
  SEPARATOR: 14,
  CONTAINER: 17,
};

export const V2_ONLY_TYPES = new Set([9, 10, 11, 12, 13, 14, 17]);
export const SELECT_TYPES = new Set([3, 5, 6, 7, 8]);

export const BUTTON_STYLES = [
  { value: 1, label: 'Primary', php: 'primary', color: '#5865f2' },
  { value: 2, label: 'Secondary', php: 'secondary', color: '#4e5058' },
  { value: 3, label: 'Success', php: 'success', color: '#248046' },
  { value: 4, label: 'Danger', php: 'danger', color: '#da373c' },
  { value: 5, label: 'Link', php: 'link', color: '#4e5058' },
];

export const ACCENT_SWATCHES = [
  { label: 'DiscordPHP Indigo', hex: '#5b4fd6' },
  { label: 'Discord Blurple', hex: '#5865f2' },
  { label: 'Online / Success', hex: '#2ecc71' },
  { label: 'Warning', hex: '#b7791f' },
  { label: 'Danger / Error', hex: '#d83c3e' },
  { label: 'Offline / Muted', hex: '#4f545c' },
];

export const SELECT_TYPE_OPTIONS = [
  { value: 3, label: 'String Select', className: 'StringSelect' },
  { value: 5, label: 'User Select', className: 'UserSelect' },
  { value: 6, label: 'Role Select', className: 'RoleSelect' },
  { value: 7, label: 'Mentionable Select', className: 'MentionableSelect' },
  { value: 8, label: 'Channel Select', className: 'ChannelSelect' },
];

let uidCounter = 1;
export function nextId(prefix = 'id') {
  return `${prefix}_${uidCounter++}`;
}

export function hexToInt(hex) {
  if (typeof hex === 'number' && Number.isInteger(hex) && hex >= 0 && hex <= 0xffffff) {
    return hex;
  }
  if (typeof hex !== 'string') {
    return null;
  }
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return null;
  }
  return Number.parseInt(clean, 16);
}

export function intToHex(value) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 0xffffff) {
    return '';
  }
  return `#${value.toString(16).padStart(6, '0')}`;
}

export function stripAttachmentPrefix(value) {
  return String(value ?? '').trim().replace(/^attachment:\/\//i, '');
}

export function ensureAttachmentUrl(filename) {
  const clean = stripAttachmentPrefix(filename);
  return clean ? `attachment://${clean}` : '';
}

export function makeTextDisplay(content = 'Hello from **DiscordPHP**!') {
  return { type: COMPONENT_TYPES.TEXT_DISPLAY, content };
}

export function makeThumbnail(url = 'https://discordphp.org/assets/images/discordphp.png', description = 'DiscordPHP logo') {
  return {
    type: COMPONENT_TYPES.THUMBNAIL,
    media: { url },
    description,
    spoiler: false,
  };
}

export function makeButton(style = 1, overrides = {}) {
  const isLink = style === 5;
  const base = {
    type: COMPONENT_TYPES.BUTTON,
    style,
    label: isLink ? 'Read the guide' : 'Action',
    emoji: '',
    disabled: false,
  };
  if (isLink) {
    base.url = 'https://discordphp.org/guides.html';
  } else {
    base.custom_id = nextId('btn');
  }
  return { ...base, ...overrides };
}

export function makeSelect(type = COMPONENT_TYPES.STRING_SELECT, overrides = {}) {
  const base = {
    type,
    custom_id: nextId('select'),
    placeholder: 'Choose an option…',
    min_values: 1,
    max_values: 1,
    disabled: false,
  };
  if (type === COMPONENT_TYPES.STRING_SELECT) {
    base.options = [
      { label: 'Core Library', value: 'core', description: 'Gateway, REST, and cache', emoji: '', default: false },
      { label: 'Components V2', value: 'v2', description: 'Containers, sections, galleries', emoji: '', default: false },
    ];
  }
  return { ...base, ...overrides };
}

export function makeActionRow(kind = 'buttons') {
  if (kind === 'select') {
    return {
      type: COMPONENT_TYPES.ACTION_ROW,
      components: [makeSelect(COMPONENT_TYPES.STRING_SELECT)],
    };
  }
  return {
    type: COMPONENT_TYPES.ACTION_ROW,
    components: [
      makeButton(1, { label: 'Primary Action', custom_id: nextId('btn') }),
      makeButton(5, { label: 'Docs', url: 'https://discord-php.github.io/DiscordPHP/guide/' }),
    ],
  };
}

export function makeSection(accessoryKind = 'thumbnail') {
  return {
    type: COMPONENT_TYPES.SECTION,
    components: [makeTextDisplay('### Section heading\nPair 1–3 text blocks directly with a thumbnail or action button.')],
    accessory: accessoryKind === 'button'
      ? makeButton(2, { label: 'Inspect', custom_id: nextId('sec_btn') })
      : makeThumbnail(),
  };
}

export function makeMediaGallery() {
  return {
    type: COMPONENT_TYPES.MEDIA_GALLERY,
    items: [
      {
        media: { url: 'https://discordphp.org/assets/images/discordphp.png' },
        description: 'DiscordPHP brand mark',
        spoiler: false,
      },
    ],
  };
}

export function makeFile(filename = 'report.json') {
  return {
    type: COMPONENT_TYPES.FILE,
    file: { url: ensureAttachmentUrl(filename) },
    spoiler: false,
  };
}

export function makeSeparator(divider = true, spacing = 1) {
  return {
    type: COMPONENT_TYPES.SEPARATOR,
    divider,
    spacing,
  };
}

export function makeContainer(children = null, accentColor = 0x5b4fd6) {
  return {
    type: COMPONENT_TYPES.CONTAINER,
    accent_color: accentColor,
    spoiler: false,
    components: children ?? [
      makeTextDisplay('## Container title\nBuild structured Discord cards using Components V2.'),
    ],
  };
}

export function makeEmbed(overrides = {}) {
  return {
    title: 'DiscordPHP Embed',
    url: 'https://discordphp.org/',
    description: 'Compose legacy embeds with Markdown, inline fields, and V1 action rows.',
    color: 0x5b4fd6,
    timestamp: '',
    author: { name: '', url: '', icon_url: '' },
    thumbnail: { url: '' },
    image: { url: '' },
    footer: { text: '', icon_url: '' },
    fields: [],
    ...overrides,
  };
}

export function makeDefaultState(presetKey = 'v2-dashboard') {
  const preset = PRESETS[presetKey] ?? PRESETS['v2-dashboard'];
  return structuredClone(preset.state);
}

export const PRESETS = {
  'v2-dashboard': {
    label: 'V2 — Status & Release Card',
    mode: 'v2',
    state: {
      mode: 'v2',
      profile: {
        username: 'D.PHP',
        avatar_url: 'https://discordphp.org/assets/images/discordphp.png',
      },
      flags: FLAG_IS_COMPONENTS_V2,
      allowed_mentions: { disableAll: true, parse: [] },
      content: '',
      embeds: [],
      components: [
        {
          type: COMPONENT_TYPES.CONTAINER,
          accent_color: 0x5b4fd6,
          spoiler: false,
          components: [
            {
              type: COMPONENT_TYPES.SECTION,
              components: [
                {
                  type: COMPONENT_TYPES.TEXT_DISPLAY,
                  content: '## DiscordPHP v10 Components V2\nDesign structured Discord layouts in your browser, preview them live, and export verified `team-reflex/discord-php` builder code.',
                },
              ],
              accessory: {
                type: COMPONENT_TYPES.THUMBNAIL,
                media: { url: 'https://discordphp.org/assets/images/discordphp.png' },
                description: 'DiscordPHP logo',
                spoiler: false,
              },
            },
            { type: COMPONENT_TYPES.SEPARATOR, divider: true, spacing: 1 },
            {
              type: COMPONENT_TYPES.TEXT_DISPLAY,
              content: '- **Mode switching**: Legacy embeds + V1 rows, Components V2, or Website Link Previews\n- **Live safety checks**: 40-component recursive cap, 4,000-char TextDisplay budget, and `allowed_mentions` guards\n- **D.PHP Bridge**: Share `#state=` links directly into `/studio import` or `/studio preview`\n-# Built for static hosting on DiscordPHP.org — zero secrets stored in the browser.',
            },
            { type: COMPONENT_TYPES.SEPARATOR, divider: true, spacing: 1 },
            {
              type: COMPONENT_TYPES.ACTION_ROW,
              components: [
                {
                  type: COMPONENT_TYPES.BUTTON,
                  style: 1,
                  label: 'Refresh Status',
                  custom_id: 'studio:demo:refresh',
                  emoji: '',
                  disabled: false,
                },
                {
                  type: COMPONENT_TYPES.BUTTON,
                  style: 5,
                  label: 'Read the Guide',
                  url: 'https://discord-php.github.io/DiscordPHP/guide/',
                  emoji: '',
                  disabled: false,
                },
                {
                  type: COMPONENT_TYPES.BUTTON,
                  style: 5,
                  label: 'Discord Server',
                  url: 'https://discord.gg/dphp',
                  emoji: '',
                  disabled: false,
                },
              ],
            },
          ],
        },
      ],
    },
  },
  'v2-announcement': {
    label: 'V2 — Announcement + Gallery & File',
    mode: 'v2',
    state: {
      mode: 'v2',
      profile: {
        username: 'D.PHP',
        avatar_url: 'https://discordphp.org/assets/images/discordphp.png',
      },
      flags: FLAG_IS_COMPONENTS_V2,
      allowed_mentions: { disableAll: true, parse: [] },
      content: '',
      embeds: [],
      components: [
        {
          type: COMPONENT_TYPES.CONTAINER,
          accent_color: 0x2ecc71,
          spoiler: false,
          components: [
            {
              type: COMPONENT_TYPES.TEXT_DISPLAY,
              content: '## Release Announcement\nA new patch release is live with updated Components V2 builders and REST route coverage.',
            },
            {
              type: COMPONENT_TYPES.MEDIA_GALLERY,
              items: [
                {
                  media: { url: 'https://discordphp.org/assets/images/discordphp.png' },
                  description: 'DiscordPHP release emblem',
                  spoiler: false,
                },
              ],
            },
            { type: COMPONENT_TYPES.SEPARATOR, divider: true, spacing: 1 },
            {
              type: COMPONENT_TYPES.SECTION,
              components: [
                {
                  type: COMPONENT_TYPES.TEXT_DISPLAY,
                  content: '### Upgrade instructions\nRun `composer update team-reflex/discord-php` and review the migration notes.',
                },
              ],
              accessory: {
                type: COMPONENT_TYPES.BUTTON,
                style: 5,
                label: 'Changelog',
                url: 'https://github.com/discord-php/DiscordPHP/releases',
                emoji: '',
                disabled: false,
              },
            },
            {
              type: COMPONENT_TYPES.FILE,
              file: { url: 'attachment://release-notes.txt' },
              spoiler: false,
            },
            {
              type: COMPONENT_TYPES.TEXT_DISPLAY,
              content: '-# Attachments referenced via `attachment://` display inline under Components V2.',
            },
          ],
        },
      ],
    },
  },
  'v2-blank': {
    label: 'V2 — Minimal Card',
    mode: 'v2',
    state: {
      mode: 'v2',
      profile: {
        username: 'D.PHP',
        avatar_url: 'https://discordphp.org/assets/images/discordphp.png',
      },
      flags: FLAG_IS_COMPONENTS_V2,
      allowed_mentions: { disableAll: true, parse: [] },
      content: '',
      embeds: [],
      components: [
        {
          type: COMPONENT_TYPES.CONTAINER,
          accent_color: 0x5865f2,
          spoiler: false,
          components: [
            {
              type: COMPONENT_TYPES.TEXT_DISPLAY,
              content: '## New Components V2 Card\nStart adding sections, galleries, separators, files, and action rows.',
            },
          ],
        },
      ],
    },
  },
  'legacy-embed': {
    label: 'Legacy — Rich Embed + V1 Rows',
    mode: 'legacy',
    state: {
      mode: 'legacy',
      profile: {
        username: 'D.PHP',
        avatar_url: 'https://discordphp.org/assets/images/discordphp.png',
      },
      flags: 0,
      allowed_mentions: { disableAll: true, parse: [] },
      content: 'Welcome to **DiscordPHP**! Here is a classic message with a rich embed and V1 components.',
      embeds: [
        {
          title: 'Getting Started with DiscordPHP',
          url: 'https://discord-php.github.io/DiscordPHP/guide/',
          description: 'DiscordPHP runs on **ReactPHP** from the command line, keeping a live cache of guilds, channels, and members.',
          color: 0x5b4fd6,
          timestamp: '',
          author: {
            name: 'DiscordPHP Ecosystem',
            url: 'https://discordphp.org/',
            icon_url: 'https://discordphp.org/assets/images/discordphp.png',
          },
          thumbnail: { url: 'https://discordphp.org/assets/images/discordphp.png' },
          image: { url: '' },
          footer: {
            text: 'team-reflex/discord-php • MIT License',
            icon_url: 'https://discordphp.org/assets/images/discordphp.png',
          },
          fields: [
            { name: 'PHP Requirement', value: '`PHP >= 8.1.2`', inline: true },
            { name: 'Runtime', value: 'CLI / ReactPHP loop', inline: true },
            { name: 'Install', value: '```sh\ncomposer require team-reflex/discord-php\n```', inline: false },
          ],
        },
      ],
      components: [
        {
          type: COMPONENT_TYPES.ACTION_ROW,
          components: [
            {
              type: COMPONENT_TYPES.BUTTON,
              style: 1,
              label: 'Verify Setup',
              custom_id: 'studio:demo:verify',
              emoji: '',
              disabled: false,
            },
            {
              type: COMPONENT_TYPES.BUTTON,
              style: 5,
              label: 'Class Reference',
              url: 'https://discord-php.github.io/DiscordPHP/namespaces/discord.html',
              emoji: '',
              disabled: false,
            },
          ],
        },
        {
          type: COMPONENT_TYPES.ACTION_ROW,
          components: [
            {
              type: COMPONENT_TYPES.STRING_SELECT,
              custom_id: 'studio:demo:topic',
              placeholder: 'Select a documentation topic…',
              min_values: 1,
              max_values: 1,
              disabled: false,
              options: [
                { label: 'Message Builder', value: 'message_builder', description: 'Composing embeds, files, and components', emoji: '', default: false },
                { label: 'Interactions', value: 'interactions', description: 'Slash commands, modals, and buttons', emoji: '', default: false },
                { label: 'Gateway Events', value: 'events', description: 'Intents and async event listeners', emoji: '', default: false },
              ],
            },
          ],
        },
      ],
    },
  },
  'website-preview': {
    label: 'Website — Discord Component Link Preview',
    mode: 'link-preview',
    state: {
      mode: 'link-preview',
      profile: {
        username: 'Link Preview',
        avatar_url: 'https://discordphp.org/assets/images/discordphp.png',
      },
      flags: 0,
      allowed_mentions: { disableAll: true, parse: [] },
      content: '',
      embeds: [],
      components: [
        {
          type: COMPONENT_TYPES.CONTAINER,
          accent_color: 0x5b4fd6,
          spoiler: false,
          components: [
            {
              type: COMPONENT_TYPES.SECTION,
              components: [
                {
                  type: COMPONENT_TYPES.TEXT_DISPLAY,
                  content: '# Message Studio — DiscordPHP\nBuild Discord messages, embeds, and Components V2 visually with live DiscordPHP code generation.',
                },
              ],
              accessory: {
                type: COMPONENT_TYPES.THUMBNAIL,
                media: { url: 'https://discordphp.org/assets/images/discordphp.png' },
                description: 'DiscordPHP logo',
                spoiler: false,
              },
            },
            { type: COMPONENT_TYPES.SEPARATOR, divider: true, spacing: 1 },
            {
              type: COMPONENT_TYPES.ACTION_ROW,
              components: [
                {
                  type: COMPONENT_TYPES.BUTTON,
                  style: 5,
                  label: 'Open Message Studio',
                  url: 'https://discordphp.org/studio.html',
                  emoji: '',
                  disabled: false,
                },
                {
                  type: COMPONENT_TYPES.BUTTON,
                  style: 5,
                  label: 'Read the guide',
                  url: 'https://discord-php.github.io/DiscordPHP/guide/',
                  emoji: '',
                  disabled: false,
                },
              ],
            },
          ],
        },
      ],
    },
  },
};

function parseEmojiInput(raw) {
  if (!raw) return null;
  if (typeof raw === 'object' && (raw.name || raw.id)) {
    const out = {};
    if (raw.name) out.name = String(raw.name);
    if (raw.id) out.id = String(raw.id);
    if (raw.animated) out.animated = true;
    return out;
  }
  const text = String(raw).trim();
  if (!text) return null;
  const custom = text.match(/^<(a?):([A-Za-z0-9_]{1,32}):(\d{17,22})>$/)
    || text.match(/^(a?):([A-Za-z0-9_]{1,32}):(\d{17,22})$/);
  if (custom) {
    const out = { name: custom[2], id: custom[3] };
    if (custom[1] === 'a') out.animated = true;
    return out;
  }
  return { name: text };
}

export function formatEmojiInput(emoji) {
  if (!emoji) return '';
  if (typeof emoji === 'string') return emoji;
  if (emoji.id && emoji.name) {
    return `<${emoji.animated ? 'a' : ''}:${emoji.name}:${emoji.id}>`;
  }
  return emoji.name ? String(emoji.name) : '';
}

function serializeComponent(node, { linkPreviewOnly = false } = {}) {
  if (!node || typeof node !== 'object') return null;
  const type = Number(node.type);

  switch (type) {
    case COMPONENT_TYPES.TEXT_DISPLAY:
      return {
        type: 10,
        content: String(node.content ?? ''),
      };

    case COMPONENT_TYPES.THUMBNAIL: {
      const out = {
        type: 11,
        media: { url: String(node.media?.url ?? '') },
      };
      if (node.description && String(node.description).trim() !== '') {
        out.description = String(node.description);
      }
      if (node.spoiler === true) {
        out.spoiler = true;
      }
      return out;
    }

    case COMPONENT_TYPES.BUTTON: {
      const style = linkPreviewOnly ? 5 : Number(node.style || 1);
      const out = { type: 2, style };
      if (node.label !== undefined && String(node.label) !== '') {
        out.label = String(node.label);
      }
      const emoji = parseEmojiInput(node.emoji);
      if (emoji) {
        out.emoji = emoji;
      }
      if (style === 5) {
        out.url = String(node.url ?? '');
      } else {
        out.custom_id = String(node.custom_id ?? '');
      }
      if (node.disabled === true) {
        out.disabled = true;
      }
      return out;
    }

    case COMPONENT_TYPES.STRING_SELECT:
    case COMPONENT_TYPES.USER_SELECT:
    case COMPONENT_TYPES.ROLE_SELECT:
    case COMPONENT_TYPES.MENTIONABLE_SELECT:
    case COMPONENT_TYPES.CHANNEL_SELECT: {
      const out = {
        type,
        custom_id: String(node.custom_id ?? ''),
      };
      if (node.placeholder && String(node.placeholder).trim() !== '') {
        out.placeholder = String(node.placeholder);
      }
      if (Number.isInteger(Number(node.min_values)) && Number(node.min_values) !== 1) {
        out.min_values = Number(node.min_values);
      }
      if (Number.isInteger(Number(node.max_values)) && Number(node.max_values) !== 1) {
        out.max_values = Number(node.max_values);
      }
      if (node.disabled === true) {
        out.disabled = true;
      }
      if (type === COMPONENT_TYPES.STRING_SELECT) {
        out.options = (Array.isArray(node.options) ? node.options : []).map((opt) => {
          const item = {
            label: String(opt.label ?? ''),
            value: String(opt.value ?? ''),
          };
          if (opt.description && String(opt.description).trim() !== '') {
            item.description = String(opt.description);
          }
          const emoji = parseEmojiInput(opt.emoji);
          if (emoji) {
            item.emoji = emoji;
          }
          if (opt.default === true) {
            item.default = true;
          }
          return item;
        });
      }
      if (type === COMPONENT_TYPES.CHANNEL_SELECT && Array.isArray(node.channel_types) && node.channel_types.length > 0) {
        out.channel_types = node.channel_types.map(Number).filter(Number.isInteger);
      }
      return out;
    }

    case COMPONENT_TYPES.ACTION_ROW:
      return {
        type: 1,
        components: (Array.isArray(node.components) ? node.components : [])
          .map((child) => serializeComponent(child, { linkPreviewOnly }))
          .filter(Boolean),
      };

    case COMPONENT_TYPES.SECTION: {
      const out = {
        type: 9,
        components: (Array.isArray(node.components) ? node.components : [])
          .map((child) => serializeComponent(child, { linkPreviewOnly }))
          .filter(Boolean),
      };
      if (node.accessory) {
        out.accessory = serializeComponent(node.accessory, { linkPreviewOnly });
      }
      return out;
    }

    case COMPONENT_TYPES.MEDIA_GALLERY:
      return {
        type: 12,
        items: (Array.isArray(node.items) ? node.items : []).map((item) => {
          const out = {
            media: { url: String(item.media?.url ?? '') },
          };
          if (item.description && String(item.description).trim() !== '') {
            out.description = String(item.description);
          }
          if (item.spoiler === true) {
            out.spoiler = true;
          }
          return out;
        }),
      };

    case COMPONENT_TYPES.FILE: {
      const out = {
        type: 13,
        file: { url: ensureAttachmentUrl(node.file?.url ?? '') },
      };
      if (node.spoiler === true) {
        out.spoiler = true;
      }
      return out;
    }

    case COMPONENT_TYPES.SEPARATOR: {
      const out = { type: 14 };
      if (node.divider === false) {
        out.divider = false;
      } else {
        out.divider = true;
      }
      out.spacing = Number(node.spacing) === 2 ? 2 : 1;
      return out;
    }

    case COMPONENT_TYPES.CONTAINER: {
      const out = { type: 17 };
      const color = hexToInt(node.accent_color);
      if (color !== null) {
        out.accent_color = color;
      }
      if (node.spoiler === true) {
        out.spoiler = true;
      }
      out.components = (Array.isArray(node.components) ? node.components : [])
        .map((child) => serializeComponent(child, { linkPreviewOnly }))
        .filter(Boolean);
      return out;
    }

    default:
      return null;
  }
}

function serializeEmbed(embed) {
  const out = {};
  if (embed.title && embed.title.trim() !== '') out.title = embed.title;
  if (embed.url && embed.url.trim() !== '') out.url = embed.url.trim();
  if (embed.description && embed.description.trim() !== '') out.description = embed.description;
  const color = hexToInt(embed.color);
  if (color !== null) out.color = color;
  if (embed.timestamp && embed.timestamp.trim() !== '') out.timestamp = embed.timestamp.trim();

  if (embed.author && embed.author.name && embed.author.name.trim() !== '') {
    out.author = { name: embed.author.name };
    if (embed.author.url && embed.author.url.trim() !== '') out.author.url = embed.author.url.trim();
    if (embed.author.icon_url && embed.author.icon_url.trim() !== '') out.author.icon_url = embed.author.icon_url.trim();
  }
  if (embed.thumbnail?.url && embed.thumbnail.url.trim() !== '') {
    out.thumbnail = { url: embed.thumbnail.url.trim() };
  }
  if (embed.image?.url && embed.image.url.trim() !== '') {
    out.image = { url: embed.image.url.trim() };
  }
  if (embed.footer && embed.footer.text && embed.footer.text.trim() !== '') {
    out.footer = { text: embed.footer.text };
    if (embed.footer.icon_url && embed.footer.icon_url.trim() !== '') out.footer.icon_url = embed.footer.icon_url.trim();
  }
  if (Array.isArray(embed.fields) && embed.fields.length > 0) {
    out.fields = embed.fields.map((field) => {
      const f = {
        name: String(field.name ?? ''),
        value: String(field.value ?? ''),
      };
      if (field.inline === true) f.inline = true;
      return f;
    });
  }
  return out;
}

/**
 * Serializes canonical studio state into exact Discord API JSON (or component-embed JSON in link-preview mode).
 */
export function buildDiscordPayload(state) {
  if (state.mode === 'link-preview') {
    const rootContainer = (state.components ?? []).find((c) => Number(c.type) === COMPONENT_TYPES.CONTAINER)
      ?? makeContainer(state.components ?? [], 0x5b4fd6);
    return {
      component: serializeComponent(rootContainer, { linkPreviewOnly: true }),
    };
  }

  const payload = {};
  const isV2 = state.mode === 'v2';

  let flags = Number(state.flags || 0);
  if (isV2) {
    flags = (flags | FLAG_IS_COMPONENTS_V2) & ~FLAG_SUPPRESS_EMBEDS;
  } else {
    flags &= ~FLAG_IS_COMPONENTS_V2;
  }
  if (flags !== 0) {
    payload.flags = flags;
  }

  if (!isV2) {
    if (state.content && state.content.length > 0) {
      payload.content = state.content;
    }
    const embeds = (Array.isArray(state.embeds) ? state.embeds : [])
      .map(serializeEmbed)
      .filter((embed) => Object.keys(embed).length > 0);
    if (embeds.length > 0) {
      payload.embeds = embeds;
    }
  }

  const components = (Array.isArray(state.components) ? state.components : [])
    .map((c) => serializeComponent(c))
    .filter(Boolean);
  if (components.length > 0) {
    payload.components = components;
  }

  if (state.allowed_mentions?.disableAll) {
    payload.allowed_mentions = { parse: [] };
  } else if (Array.isArray(state.allowed_mentions?.parse)) {
    payload.allowed_mentions = { parse: [...state.allowed_mentions.parse] };
  }

  return payload;
}

/**
 * HTML-safe JSON serialization matching DiscordPHP.org tools/preview-payload.php.
 */
export function serializeLinkPreviewJson(payload) {
  return JSON.stringify(payload)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/'/g, '\\u0027');
}

function hydrateComponent(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const type = Number(raw.type);
  switch (type) {
    case COMPONENT_TYPES.TEXT_DISPLAY:
      return { type: 10, content: String(raw.content ?? '') };
    case COMPONENT_TYPES.THUMBNAIL:
      return {
        type: 11,
        media: { url: String(raw.media?.url ?? '') },
        description: String(raw.description ?? ''),
        spoiler: raw.spoiler === true,
      };
    case COMPONENT_TYPES.BUTTON: {
      const style = Number(raw.style || 1);
      const out = {
        type: 2,
        style,
        label: String(raw.label ?? ''),
        emoji: formatEmojiInput(raw.emoji),
        disabled: raw.disabled === true,
      };
      if (style === 5) {
        out.url = String(raw.url ?? '');
      } else {
        out.custom_id = String(raw.custom_id ?? nextId('btn'));
      }
      return out;
    }
    case COMPONENT_TYPES.STRING_SELECT:
    case COMPONENT_TYPES.USER_SELECT:
    case COMPONENT_TYPES.ROLE_SELECT:
    case COMPONENT_TYPES.MENTIONABLE_SELECT:
    case COMPONENT_TYPES.CHANNEL_SELECT: {
      const out = {
        type,
        custom_id: String(raw.custom_id ?? nextId('select')),
        placeholder: String(raw.placeholder ?? ''),
        min_values: raw.min_values !== undefined ? Number(raw.min_values) : 1,
        max_values: raw.max_values !== undefined ? Number(raw.max_values) : 1,
        disabled: raw.disabled === true,
      };
      if (type === COMPONENT_TYPES.STRING_SELECT) {
        out.options = (Array.isArray(raw.options) ? raw.options : []).map((opt) => ({
          label: String(opt.label ?? ''),
          value: String(opt.value ?? ''),
          description: String(opt.description ?? ''),
          emoji: formatEmojiInput(opt.emoji),
          default: opt.default === true,
        }));
      }
      if (Array.isArray(raw.channel_types)) {
        out.channel_types = raw.channel_types.map(Number).filter(Number.isInteger);
      }
      return out;
    }
    case COMPONENT_TYPES.ACTION_ROW:
      return {
        type: 1,
        components: (Array.isArray(raw.components) ? raw.components : []).map(hydrateComponent).filter(Boolean),
      };
    case COMPONENT_TYPES.SECTION:
      return {
        type: 9,
        components: (Array.isArray(raw.components) ? raw.components : []).map(hydrateComponent).filter(Boolean),
        accessory: raw.accessory ? hydrateComponent(raw.accessory) : makeThumbnail(),
      };
    case COMPONENT_TYPES.MEDIA_GALLERY:
      return {
        type: 12,
        items: (Array.isArray(raw.items) ? raw.items : []).map((item) => ({
          media: { url: String(item.media?.url ?? '') },
          description: String(item.description ?? ''),
          spoiler: item.spoiler === true,
        })),
      };
    case COMPONENT_TYPES.FILE:
      return {
        type: 13,
        file: { url: ensureAttachmentUrl(raw.file?.url ?? '') },
        spoiler: raw.spoiler === true,
      };
    case COMPONENT_TYPES.SEPARATOR:
      return {
        type: 14,
        divider: raw.divider !== false,
        spacing: Number(raw.spacing) === 2 ? 2 : 1,
      };
    case COMPONENT_TYPES.CONTAINER:
      return {
        type: 17,
        accent_color: hexToInt(raw.accent_color),
        spoiler: raw.spoiler === true,
        components: (Array.isArray(raw.components) ? raw.components : []).map(hydrateComponent).filter(Boolean),
      };
    default:
      return null;
  }
}

function hydrateEmbed(raw) {
  return {
    title: String(raw.title ?? ''),
    url: String(raw.url ?? ''),
    description: String(raw.description ?? ''),
    color: hexToInt(raw.color),
    timestamp: String(raw.timestamp ?? ''),
    author: {
      name: String(raw.author?.name ?? ''),
      url: String(raw.author?.url ?? ''),
      icon_url: String(raw.author?.icon_url ?? ''),
    },
    thumbnail: { url: String(raw.thumbnail?.url ?? '') },
    image: { url: String(raw.image?.url ?? '') },
    footer: {
      text: String(raw.footer?.text ?? ''),
      icon_url: String(raw.footer?.icon_url ?? ''),
    },
    fields: (Array.isArray(raw.fields) ? raw.fields : []).map((field) => ({
      name: String(field.name ?? ''),
      value: String(field.value ?? ''),
      inline: field.inline === true,
    })),
  };
}

/**
 * Hydrates studio state from any standard Discord message JSON or website component-embed JSON.
 */
export function parseDiscordPayload(raw, prevProfile = null) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Payload must be a JSON object.');
  }

  const profile = {
    username: typeof raw.username === 'string' && raw.username.trim()
      ? raw.username.trim()
      : (prevProfile?.username ?? 'D.PHP'),
    avatar_url: typeof raw.avatar_url === 'string' && raw.avatar_url.trim()
      ? raw.avatar_url.trim()
      : (prevProfile?.avatar_url ?? 'https://discordphp.org/assets/images/discordphp.png'),
  };

  if (raw.component && typeof raw.component === 'object' && Number(raw.component.type) === COMPONENT_TYPES.CONTAINER) {
    return {
      mode: 'link-preview',
      profile,
      flags: 0,
      allowed_mentions: { disableAll: true, parse: [] },
      content: '',
      embeds: [],
      components: [hydrateComponent(raw.component)],
    };
  }

  const rawFlags = Number(raw.flags || 0);
  const rawComponents = Array.isArray(raw.components) ? raw.components : [];
  const hasV2Types = rawComponents.some((c) => V2_ONLY_TYPES.has(Number(c?.type)));
  const isV2 = ((rawFlags & FLAG_IS_COMPONENTS_V2) !== 0) || hasV2Types;

  let allowedMentions = { disableAll: true, parse: [] };
  if (raw.allowed_mentions && typeof raw.allowed_mentions === 'object') {
    const parse = Array.isArray(raw.allowed_mentions.parse) ? raw.allowed_mentions.parse.map(String) : [];
    const disableAll = parse.length === 0
      && (!Array.isArray(raw.allowed_mentions.users) || raw.allowed_mentions.users.length === 0)
      && (!Array.isArray(raw.allowed_mentions.roles) || raw.allowed_mentions.roles.length === 0);
    allowedMentions = { disableAll, parse };
  } else if (raw.allowed_mentions === undefined) {
    allowedMentions = { disableAll: false, parse: ['users', 'roles', 'everyone'] };
  }

  return {
    mode: isV2 ? 'v2' : 'legacy',
    profile,
    flags: isV2 ? (rawFlags | FLAG_IS_COMPONENTS_V2) : (rawFlags & ~FLAG_IS_COMPONENTS_V2),
    allowed_mentions: allowedMentions,
    content: typeof raw.content === 'string' ? raw.content : '',
    embeds: Array.isArray(raw.embeds) ? raw.embeds.map(hydrateEmbed) : [],
    components: rawComponents.map(hydrateComponent).filter(Boolean),
  };
}

function isValidHttpUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function collectAttachments(state) {
  const names = new Set();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === COMPONENT_TYPES.FILE) {
      const name = stripAttachmentPrefix(node.file?.url);
      if (name) names.add(name);
    }
    if (node.type === COMPONENT_TYPES.THUMBNAIL && /^attachment:\/\//i.test(node.media?.url ?? '')) {
      const name = stripAttachmentPrefix(node.media.url);
      if (name) names.add(name);
    }
    if (node.type === COMPONENT_TYPES.MEDIA_GALLERY && Array.isArray(node.items)) {
      for (const item of node.items) {
        if (/^attachment:\/\//i.test(item.media?.url ?? '')) {
          const name = stripAttachmentPrefix(item.media.url);
          if (name) names.add(name);
        }
      }
    }
    if (Array.isArray(node.components)) node.components.forEach(walk);
    if (node.accessory) walk(node.accessory);
  };
  (state.components ?? []).forEach(walk);
  return [...names];
}

/**
 * Validates studio state against Discord API limits (GA V2, Legacy, or Website Link Preview).
 */
export function validateState(state) {
  const errors = [];
  const warnings = [];
  const customIds = new Set();
  let componentCount = 0;
  let textDisplayChars = 0;
  let galleryItemsTotal = 0;
  let mentionDetected = false;
  const mentionPattern = /<@!?\d+>|<@&\d+>|@everyone|@here/;

  const checkCustomId = (id, label) => {
    if (!id || typeof id !== 'string' || id.trim() === '') {
      errors.push(`${label} requires a non-empty custom_id.`);
      return;
    }
    if (id.length > 100) {
      errors.push(`${label} custom_id exceeds 100 characters (${id.length}).`);
    }
    if (customIds.has(id)) {
      errors.push(`Duplicate custom_id "${id}" — every interactive component in a message must have a unique custom_id.`);
    }
    customIds.add(id);
  };

  const walkComponent = (node, parentType = null, depth = 0) => {
    if (!node || typeof node !== 'object') return;
    componentCount += 1;
    const type = Number(node.type);

    if (state.mode === 'legacy' && V2_ONLY_TYPES.has(type)) {
      errors.push(`Component type ${type} requires Components V2 mode.`);
    }

    if (state.mode === 'link-preview') {
      const allowed = parentType === null
        ? [17]
        : parentType === 17
          ? [1, 9, 10, 12, 14]
          : parentType === 1
            ? [2]
            : parentType === 9
              ? [10, 2, 11]
              : [];
      if (!allowed.includes(type)) {
        errors.push(`Component type ${type} is not allowed in a Website Component Link Preview here.`);
      }
    }

    if (type === COMPONENT_TYPES.CONTAINER) {
      if (parentType === COMPONENT_TYPES.CONTAINER || depth > 0) {
        errors.push('Nested Containers are not allowed by Discord.');
      }
      const children = Array.isArray(node.components) ? node.components : [];
      if (children.length === 0) {
        errors.push('Container must contain at least 1 child component.');
      }
      for (const child of children) {
        if (![1, 9, 10, 12, 13, 14].includes(Number(child?.type))) {
          errors.push(`Component type ${child?.type} cannot be placed directly inside a Container.`);
        }
        walkComponent(child, type, depth + 1);
      }
      return;
    }

    if (type === COMPONENT_TYPES.SECTION) {
      const children = Array.isArray(node.components) ? node.components : [];
      if (children.length < 1 || children.length > 3) {
        errors.push(`Section must have 1–3 TextDisplay children (currently ${children.length}).`);
      }
      for (const child of children) {
        if (Number(child?.type) !== COMPONENT_TYPES.TEXT_DISPLAY) {
          errors.push('Section children must be TextDisplay components.');
        }
        walkComponent(child, type, depth + 1);
      }
      if (!node.accessory || ![COMPONENT_TYPES.THUMBNAIL, COMPONENT_TYPES.BUTTON].includes(Number(node.accessory.type))) {
        errors.push('Section requires a Thumbnail or Button accessory.');
      } else {
        walkComponent(node.accessory, type, depth + 1);
      }
      return;
    }

    if (type === COMPONENT_TYPES.TEXT_DISPLAY) {
      const text = String(node.content ?? '');
      textDisplayChars += text.length;
      if (text.trim().length === 0) {
        errors.push('TextDisplay content cannot be empty.');
      }
      if (mentionPattern.test(text)) {
        mentionDetected = true;
      }
      return;
    }

    if (type === COMPONENT_TYPES.THUMBNAIL) {
      const url = String(node.media?.url ?? '').trim();
      const isAttachment = /^attachment:\/\/\S+$/i.test(url);
      if (!url || (!isValidHttpUrl(url) && !(state.mode !== 'link-preview' && isAttachment))) {
        errors.push('Thumbnail media URL must be a valid https:// URL' + (state.mode !== 'link-preview' ? ' or attachment://<filename>.' : '.'));
      }
      if (String(node.description ?? '').length > 1024) {
        errors.push('Thumbnail description exceeds 1,024 characters.');
      }
      return;
    }

    if (type === COMPONENT_TYPES.MEDIA_GALLERY) {
      const items = Array.isArray(node.items) ? node.items : [];
      if (items.length < 1 || items.length > 10) {
        errors.push(`MediaGallery must have 1–10 items (currently ${items.length}).`);
      }
      galleryItemsTotal += items.length;
      items.forEach((item, idx) => {
        const url = String(item.media?.url ?? '').trim();
        const isAttachment = /^attachment:\/\/\S+$/i.test(url);
        if (!url || (!isValidHttpUrl(url) && !(state.mode !== 'link-preview' && isAttachment))) {
          errors.push(`MediaGallery item #${idx + 1} needs a valid https:// URL${state.mode !== 'link-preview' ? ' or attachment:// reference' : ''}.`);
        }
        if (String(item.description ?? '').length > 1024) {
          errors.push(`MediaGallery item #${idx + 1} description exceeds 1,024 characters.`);
        }
      });
      return;
    }

    if (type === COMPONENT_TYPES.FILE) {
      const url = ensureAttachmentUrl(node.file?.url ?? '');
      if (!/^attachment:\/\/[^\s/\\]+$/i.test(url)) {
        errors.push('File component requires a valid attachment filename (e.g. report.json).');
      }
      return;
    }

    if (type === COMPONENT_TYPES.ACTION_ROW) {
      const children = Array.isArray(node.components) ? node.components : [];
      if (children.length === 0) {
        errors.push('ActionRow must have at least 1 button or 1 select menu.');
      }
      const hasSelect = children.some((c) => SELECT_TYPES.has(Number(c?.type)));
      const hasButton = children.some((c) => Number(c?.type) === COMPONENT_TYPES.BUTTON);
      if (hasSelect && hasButton) {
        errors.push('ActionRow cannot mix buttons and select menus in the same row.');
      }
      if (hasSelect && children.length > 1) {
        errors.push('ActionRow can hold at most 1 select menu.');
      }
      if (hasButton && children.length > 5) {
        errors.push(`ActionRow can hold at most 5 buttons (currently ${children.length}).`);
      }
      for (const child of children) {
        walkComponent(child, type, depth + 1);
      }
      return;
    }

    if (type === COMPONENT_TYPES.BUTTON) {
      const style = Number(node.style || 1);
      const label = String(node.label ?? '');
      if (label.trim().length === 0) {
        errors.push('Button requires a non-empty label (required by DiscordPHP Button::jsonSerialize).');
      } else if (label.length > 80) {
        errors.push(`Button label exceeds 80 characters (${label.length}).`);
      } else if (label.length > (node.emoji ? 34 : 38)) {
        warnings.push(`Button "${label.slice(0, 20)}…" is ${label.length} chars; concise labels (<=34 w/ emoji, <=38 w/o) wrap better on mobile.`);
      }
      if (state.mode === 'link-preview' && style !== 5) {
        errors.push('Website Link Previews only allow Link buttons (style 5).');
      }
      if (style === 5) {
        const url = String(node.url ?? '').trim();
        if (!isValidHttpUrl(url)) {
          errors.push(`Link button "${label || 'Link'}" needs a valid http(s):// URL.`);
        } else if (url.length > 512) {
          errors.push(`Link button "${label || 'Link'}" URL exceeds Discord's 512-character limit (${url.length}).`);
        }
      } else {
        checkCustomId(node.custom_id, `Button "${label || 'Button'}"`);
      }
      return;
    }

    if (SELECT_TYPES.has(type)) {
      checkCustomId(node.custom_id, 'Select menu');
      if (String(node.placeholder ?? '').length > 150) {
        errors.push('Select placeholder exceeds 150 characters.');
      }
      const minV = Number(node.min_values ?? 1);
      const maxV = Number(node.max_values ?? 1);
      if (minV < 0 || minV > 25 || maxV < 1 || maxV > 25 || minV > maxV) {
        errors.push(`Select min/max values (${minV}..${maxV}) must satisfy 0 <= min <= max <= 25 and max >= 1.`);
      }
      if (type === COMPONENT_TYPES.STRING_SELECT) {
        const options = Array.isArray(node.options) ? node.options : [];
        if (options.length < 1 || options.length > 25) {
          errors.push(`StringSelect requires 1–25 options (currently ${options.length}).`);
        }
        const optVals = new Set();
        options.forEach((opt, idx) => {
          if (!String(opt.label ?? '').trim()) errors.push(`StringSelect option #${idx + 1} needs a label.`);
          if (!String(opt.value ?? '').trim()) errors.push(`StringSelect option #${idx + 1} needs a value.`);
          if (String(opt.label ?? '').length > 100) errors.push(`StringSelect option #${idx + 1} label exceeds 100 chars.`);
          if (String(opt.value ?? '').length > 100) errors.push(`StringSelect option #${idx + 1} value exceeds 100 chars.`);
          if (String(opt.description ?? '').length > 100) errors.push(`StringSelect option #${idx + 1} description exceeds 100 chars.`);
          if (opt.value && optVals.has(opt.value)) {
            errors.push(`StringSelect has duplicate option value "${opt.value}".`);
          }
          optVals.add(opt.value);
        });
      }
    }
  };

  if (state.mode === 'link-preview') {
    const payload = buildDiscordPayload(state);
    walkComponent(payload.component, null, 0);
    const escapedJson = serializeLinkPreviewJson(payload);
    const bytes = new TextEncoder().encode(escapedJson).length;
    if (bytes > 3000) {
      errors.push(`Website Component Link Preview exceeds 3,000 UTF-8 bytes (${bytes} bytes including escapes).`);
    }
    if (componentCount > 40) {
      errors.push(`Component count exceeds 40 (${componentCount}).`);
    }
    if (galleryItemsTotal > 10) {
      errors.push(`Total gallery items across all galleries exceeds 10 (${galleryItemsTotal}).`);
    }
    return {
      errors,
      warnings,
      metrics: {
        mode: 'link-preview',
        componentCount,
        maxComponents: 40,
        bytes,
        maxBytes: 3000,
        galleryItemsTotal,
        maxGalleryItems: 10,
      },
    };
  }

  if (state.mode === 'v2') {
    const top = Array.isArray(state.components) ? state.components : [];
    if (top.length === 0) {
      errors.push('Components V2 messages require at least 1 component.');
    }
    top.forEach((node) => walkComponent(node, null, 0));

    if (componentCount > 40) {
      errors.push(`Total recursive component count exceeds Discord's limit of 40 (${componentCount}).`);
    }
    if (textDisplayChars > 4000) {
      errors.push(`Combined TextDisplay length exceeds Discord's limit of 4,000 characters (${textDisplayChars}).`);
    } else if (textDisplayChars > 3600) {
      warnings.push(`Combined TextDisplay length is ${textDisplayChars}/4,000 chars — close to Discord's hard cap.`);
    }
    if (mentionDetected && !state.allowed_mentions?.disableAll) {
      warnings.push('Mention syntax detected in TextDisplay without disabling allowed_mentions — Discord will ping users/roles!');
    }
    return {
      errors,
      warnings,
      metrics: {
        mode: 'v2',
        componentCount,
        maxComponents: 40,
        textDisplayChars,
        maxTextDisplayChars: 4000,
        attachments: collectAttachments(state).length,
      },
    };
  }

  // Legacy mode validation
  const contentLen = String(state.content ?? '').length;
  if (contentLen > 2000) {
    errors.push(`Message content exceeds 2,000 characters (${contentLen}).`);
  }
  if (mentionPattern.test(String(state.content ?? ''))) {
    mentionDetected = true;
  }

  const embeds = Array.isArray(state.embeds) ? state.embeds : [];
  if (embeds.length > 10) {
    errors.push(`Legacy messages allow at most 10 embeds (currently ${embeds.length}).`);
  }

  let totalEmbedChars = 0;
  embeds.forEach((embed, idx) => {
    const label = `Embed #${idx + 1}`;
    const title = String(embed.title ?? '');
    const desc = String(embed.description ?? '');
    const authorName = String(embed.author?.name ?? '');
    const footerText = String(embed.footer?.text ?? '');
    const fields = Array.isArray(embed.fields) ? embed.fields : [];

    totalEmbedChars += title.length + desc.length + authorName.length + footerText.length;
    if (title.length > 256) errors.push(`${label} title exceeds 256 chars (${title.length}).`);
    if (desc.length > 4096) errors.push(`${label} description exceeds 4,096 chars (${desc.length}).`);
    if (authorName.length > 256) errors.push(`${label} author name exceeds 256 chars (${authorName.length}).`);
    if (footerText.length > 2048) errors.push(`${label} footer exceeds 2,048 chars (${footerText.length}).`);
    if (fields.length > 25) errors.push(`${label} exceeds 25 fields (${fields.length}).`);
    fields.forEach((field, fIdx) => {
      const n = String(field.name ?? '');
      const v = String(field.value ?? '');
      totalEmbedChars += n.length + v.length;
      if (!n.trim()) errors.push(`${label} field #${fIdx + 1} needs a name.`);
      if (!v.trim()) errors.push(`${label} field #${fIdx + 1} needs a value.`);
      if (n.length > 256) errors.push(`${label} field #${fIdx + 1} name exceeds 256 chars.`);
      if (v.length > 1024) errors.push(`${label} field #${fIdx + 1} value exceeds 1,024 chars.`);
    });
  });

  if (totalEmbedChars > 6000) {
    errors.push(`Combined embed text exceeds 6,000 characters (${totalEmbedChars}).`);
  }

  const rows = Array.isArray(state.components) ? state.components : [];
  if (rows.length > 5) {
    errors.push(`Legacy messages allow at most 5 top-level ActionRows (currently ${rows.length}).`);
  }
  rows.forEach((row) => {
    if (Number(row?.type) !== COMPONENT_TYPES.ACTION_ROW) {
      errors.push('Legacy messages only allow ActionRow components at the top level.');
    }
    walkComponent(row, null, 0);
  });

  if (contentLen === 0 && embeds.length === 0 && rows.length === 0) {
    errors.push('Message needs content, at least 1 embed, or components.');
  }
  if (mentionDetected && !state.allowed_mentions?.disableAll) {
    warnings.push('Mention syntax detected in message content with pings enabled.');
  }

  return {
    errors,
    warnings,
    metrics: {
      mode: 'legacy',
      contentLen,
      maxContentLen: 2000,
      embedCount: embeds.length,
      maxEmbeds: 10,
      totalEmbedChars,
      maxEmbedChars: 6000,
      rowCount: rows.length,
      maxRows: 5,
    },
  };
}
