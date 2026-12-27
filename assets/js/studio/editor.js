// DiscordPHP Message Studio — Visual Tree & Form Editor for V2, Legacy, and Website Link Previews.

import { escapeHtml } from './markdown.js';
import {
  ACCENT_SWATCHES,
  BUTTON_STYLES,
  COMPONENT_TYPES,
  FLAG_SUPPRESS_EMBEDS,
  FLAG_SUPPRESS_NOTIFICATIONS,
  SELECT_TYPES,
  SELECT_TYPE_OPTIONS,
  ensureAttachmentUrl,
  hexToInt,
  intToHex,
  makeActionRow,
  makeButton,
  makeContainer,
  makeEmbed,
  makeFile,
  makeMediaGallery,
  makeSection,
  makeSelect,
  makeSeparator,
  makeTextDisplay,
  makeThumbnail,
  nextId,
  stripAttachmentPrefix,
} from './schema.js';

const TYPE_NAMES = {
  [COMPONENT_TYPES.ACTION_ROW]: 'ActionRow',
  [COMPONENT_TYPES.BUTTON]: 'Button',
  [COMPONENT_TYPES.STRING_SELECT]: 'StringSelect',
  [COMPONENT_TYPES.USER_SELECT]: 'UserSelect',
  [COMPONENT_TYPES.ROLE_SELECT]: 'RoleSelect',
  [COMPONENT_TYPES.MENTIONABLE_SELECT]: 'MentionableSelect',
  [COMPONENT_TYPES.CHANNEL_SELECT]: 'ChannelSelect',
  [COMPONENT_TYPES.SECTION]: 'Section',
  [COMPONENT_TYPES.TEXT_DISPLAY]: 'TextDisplay',
  [COMPONENT_TYPES.THUMBNAIL]: 'Thumbnail',
  [COMPONENT_TYPES.MEDIA_GALLERY]: 'MediaGallery',
  [COMPONENT_TYPES.FILE]: 'File',
  [COMPONENT_TYPES.SEPARATOR]: 'Separator',
  [COMPONENT_TYPES.CONTAINER]: 'Container',
};

const MD_ACTIONS = [
  { label: 'B', title: 'Bold', wrap: ['**', '**'] },
  { label: 'I', title: 'Italic', wrap: ['*', '*'] },
  { label: 'U', title: 'Underline', wrap: ['__', '__'] },
  { label: '</>', title: 'Inline code', wrap: ['`', '`'] },
  { label: 'H2', title: 'Heading', prefix: '## ' },
  { label: '-#', title: 'Subtext footer', prefix: '-# ' },
  { label: '||', title: 'Spoiler', wrap: ['||', '||'] },
  { label: 'Link', title: 'Masked link', wrap: ['[', '](https://discordphp.org/)'] },
];

function createEl(tag, attrs = {}, children = []) {
  const el = document.createElement(tag);
  for (const [key, val] of Object.entries(attrs)) {
    if (val === undefined || val === null || val === false) continue;
    if (key === 'className') el.className = val;
    else if (key === 'text') el.textContent = val;
    else if (key === 'html') el.innerHTML = val;
    else if (key.startsWith('on') && typeof val === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), val);
    } else if (val === true) {
      el.setAttribute(key, '');
    } else {
      el.setAttribute(key, String(val));
    }
  }
  for (const child of Array.isArray(children) ? children : [children]) {
    if (child === null || child === undefined || child === false) continue;
    el.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return el;
}

function fieldRow(labelText, control, hint = '') {
  return createEl('label', { className: 'st-field' }, [
    createEl('span', { className: 'st-field-label', text: labelText }),
    control,
    hint ? createEl('span', { className: 'st-field-hint', text: hint }) : null,
  ]);
}

function makeMarkdownToolbar(textarea, onInputCommit) {
  const bar = createEl('div', { className: 'st-md-bar', role: 'toolbar', 'aria-label': 'Markdown formatting' });
  for (const act of MD_ACTIONS) {
    bar.append(createEl('button', {
      type: 'button',
      className: 'st-md-btn',
      title: act.title,
      text: act.label,
      onClick: () => {
        const start = textarea.selectionStart ?? textarea.value.length;
        const end = textarea.selectionEnd ?? textarea.value.length;
        const selected = textarea.value.slice(start, end);
        let replacement;
        let cursorPos;
        if (act.prefix) {
          replacement = `${act.prefix}${selected || 'Text'}`;
          cursorPos = start + replacement.length;
        } else {
          replacement = `${act.wrap[0]}${selected || 'text'}${act.wrap[1]}`;
          cursorPos = start + act.wrap[0].length + (selected || 'text').length;
        }
        textarea.value = textarea.value.slice(0, start) + replacement + textarea.value.slice(end);
        textarea.focus();
        textarea.setSelectionRange(cursorPos, cursorPos);
        onInputCommit(textarea.value);
      },
    }));
  }
  return bar;
}

function makeColorControl(currentInt, onChange) {
  const hex = intToHex(currentInt);
  const picker = createEl('input', {
    type: 'color',
    className: 'st-color-picker',
    value: hex || '#5b4fd6',
    'aria-label': 'Accent color picker',
  });
  const textInput = createEl('input', {
    type: 'text',
    className: 'st-input st-color-hex',
    value: hex,
    placeholder: '#5b4fd6 (optional)',
    maxlength: '7',
  });
  const clearBtn = createEl('button', {
    type: 'button',
    className: 'st-mini-btn',
    text: 'Clear',
    title: 'Remove accent color',
    onClick: () => {
      textInput.value = '';
      onChange(null, true);
    },
  });

  picker.addEventListener('input', () => {
    textInput.value = picker.value;
    onChange(hexToInt(picker.value), false);
  });
  textInput.addEventListener('input', () => {
    const clean = textInput.value.trim();
    if (!clean) {
      onChange(null, false);
      return;
    }
    const parsed = hexToInt(clean);
    if (parsed !== null) {
      picker.value = intToHex(parsed);
      onChange(parsed, false);
    }
  });

  const swatches = createEl('div', { className: 'st-swatches' }, ACCENT_SWATCHES.map((sw) => createEl('button', {
    type: 'button',
    className: 'st-swatch',
    title: `${sw.label} (${sw.hex})`,
    style: `background:${sw.hex}`,
    onClick: () => {
      picker.value = sw.hex;
      textInput.value = sw.hex;
      onChange(hexToInt(sw.hex), true);
    },
  })));

  return createEl('div', { className: 'st-color-wrap' }, [
    createEl('div', { className: 'st-color-row' }, [picker, textInput, clearBtn]),
    swatches,
  ]);
}

/**
 * Renders the visual editor into `container` and wires mutations through `mutate(fn, structural)`.
 */
export function renderVisualEditor(container, state, { mutate }) {
  container.replaceChildren();

  const updateField = (apply, structural = false) => mutate(apply, structural);

  // ---- Message Settings & Safety ----
  const settingsBody = createEl('div', { className: 'st-grid-2' });

  const nameInput = createEl('input', {
    type: 'text',
    className: 'st-input',
    value: state.profile?.username ?? 'D.PHP',
    placeholder: 'D.PHP',
    maxlength: '80',
  });
  nameInput.addEventListener('input', () => updateField((s) => { s.profile.username = nameInput.value; }, false));

  const avatarInput = createEl('input', {
    type: 'url',
    className: 'st-input',
    value: state.profile?.avatar_url ?? '',
    placeholder: 'https://discordphp.org/assets/images/discordphp.png',
  });
  avatarInput.addEventListener('input', () => updateField((s) => { s.profile.avatar_url = avatarInput.value; }, false));

  settingsBody.append(
    fieldRow('Preview / Webhook Username', nameInput),
    fieldRow('Preview / Webhook Avatar URL', avatarInput),
  );

  if (state.mode !== 'link-preview') {
    const checks = createEl('div', { className: 'st-checks st-span-2' });

    const disableMentions = createEl('input', { type: 'checkbox', checked: Boolean(state.allowed_mentions?.disableAll) });
    disableMentions.addEventListener('change', () => updateField((s) => {
      s.allowed_mentions = disableMentions.checked
        ? { disableAll: true, parse: [] }
        : { disableAll: false, parse: ['users', 'roles', 'everyone'] };
    }, true));
    checks.append(createEl('label', { className: 'st-check' }, [
      disableMentions,
      createEl('span', { text: 'Disable all mention pings (allowed_mentions: parse []) — recommended' }),
    ]));

    const silentFlag = createEl('input', {
      type: 'checkbox',
      checked: (Number(state.flags || 0) & FLAG_SUPPRESS_NOTIFICATIONS) !== 0,
    });
    silentFlag.addEventListener('change', () => updateField((s) => {
      s.flags = silentFlag.checked
        ? (Number(s.flags || 0) | FLAG_SUPPRESS_NOTIFICATIONS)
        : (Number(s.flags || 0) & ~FLAG_SUPPRESS_NOTIFICATIONS);
    }, true));
    checks.append(createEl('label', { className: 'st-check' }, [
      silentFlag,
      createEl('span', { text: 'Suppress push notifications (FLAG_SUPPRESS_NOTIFICATIONS)' }),
    ]));

    if (state.mode === 'legacy') {
      const suppressEmbeds = createEl('input', {
        type: 'checkbox',
        checked: (Number(state.flags || 0) & FLAG_SUPPRESS_EMBEDS) !== 0,
      });
      suppressEmbeds.addEventListener('change', () => updateField((s) => {
        s.flags = suppressEmbeds.checked
          ? (Number(s.flags || 0) | FLAG_SUPPRESS_EMBEDS)
          : (Number(s.flags || 0) & ~FLAG_SUPPRESS_EMBEDS);
      }, true));
      checks.append(createEl('label', { className: 'st-check' }, [
        suppressEmbeds,
        createEl('span', { text: 'Suppress embeds (FLAG_SUPPRESS_EMBEDS)' }),
      ]));
    }
    settingsBody.append(checks);
  }

  const settingsDetails = createEl('details', { className: 'st-block st-settings' }, [
    createEl('summary', { className: 'st-block-summary' }, [
      createEl('span', { className: 'st-block-title', text: 'Message Profile & Flags' }),
      createEl('span', {
        className: 'st-badge',
        text: state.allowed_mentions?.disableAll ? 'Pings disabled' : 'Pings enabled',
      }),
    ]),
    createEl('div', { className: 'st-block-body' }, settingsBody),
  ]);
  container.append(settingsDetails);

  // ---- Component Editor Helpers ----
  const renderButtonEditor = (btn, list, idx, { linkOnly = false, removable = true } = {}) => {
    const card = createEl('div', { className: 'st-subcard' });
    const head = createEl('div', { className: 'st-subcard-head' }, [
      createEl('strong', { text: `Button ${idx + 1}` }),
      removable ? createEl('div', { className: 'st-mini-actions' }, [
        idx > 0 ? createEl('button', {
          type: 'button', className: 'st-mini-btn', text: '↑', title: 'Move up',
          onClick: () => updateField(() => { [list[idx - 1], list[idx]] = [list[idx], list[idx - 1]]; }, true),
        }) : null,
        idx < list.length - 1 ? createEl('button', {
          type: 'button', className: 'st-mini-btn', text: '↓', title: 'Move down',
          onClick: () => updateField(() => { [list[idx], list[idx + 1]] = [list[idx + 1], list[idx]]; }, true),
        }) : null,
        list.length > 1 ? createEl('button', {
          type: 'button', className: 'st-mini-btn is-danger', text: 'Remove',
          onClick: () => updateField(() => { list.splice(idx, 1); }, true),
        }) : null,
      ]) : null,
    ]);
    card.append(head);

    const grid = createEl('div', { className: 'st-grid-2' });

    const styleSelect = createEl('select', { className: 'st-input', disabled: linkOnly });
    for (const st of BUTTON_STYLES) {
      if (linkOnly && st.value !== 5) continue;
      styleSelect.append(createEl('option', {
        value: String(st.value),
        text: st.label,
        selected: Number(btn.style) === st.value,
      }));
    }
    styleSelect.addEventListener('change', () => updateField(() => {
      const nextStyle = Number(styleSelect.value);
      btn.style = nextStyle;
      if (nextStyle === 5) {
        delete btn.custom_id;
        if (!btn.url) btn.url = 'https://discordphp.org/';
      } else {
        delete btn.url;
        if (!btn.custom_id) btn.custom_id = nextId('btn');
      }
    }, true));

    const labelInput = createEl('input', {
      type: 'text', className: 'st-input', value: btn.label ?? '', maxlength: '80', placeholder: 'Button label',
    });
    labelInput.addEventListener('input', () => updateField(() => { btn.label = labelInput.value; }, false));

    const emojiInput = createEl('input', {
      type: 'text', className: 'st-input', value: btn.emoji ?? '', placeholder: 'Optional emoji or <:name:id>',
    });
    emojiInput.addEventListener('input', () => updateField(() => { btn.emoji = emojiInput.value; }, false));

    const targetInput = Number(btn.style) === 5
      ? createEl('input', { type: 'url', className: 'st-input', value: btn.url ?? '', placeholder: 'https://discordphp.org/' })
      : createEl('input', { type: 'text', className: 'st-input', value: btn.custom_id ?? '', maxlength: '100', placeholder: 'studio:action:id' });
    targetInput.addEventListener('input', () => updateField(() => {
      if (Number(btn.style) === 5) btn.url = targetInput.value;
      else btn.custom_id = targetInput.value;
    }, false));

    const disabledCheck = createEl('input', { type: 'checkbox', checked: btn.disabled === true });
    disabledCheck.addEventListener('change', () => updateField(() => { btn.disabled = disabledCheck.checked; }, true));

    grid.append(
      fieldRow('Style', styleSelect),
      fieldRow('Label', labelInput),
      fieldRow(Number(btn.style) === 5 ? 'URL (<=512 chars)' : 'Custom ID (unique, <=100)', targetInput),
      fieldRow('Emoji (optional)', emojiInput),
      createEl('label', { className: 'st-check st-span-2' }, [disabledCheck, createEl('span', { text: 'Disabled' })]),
    );
    card.append(grid);
    return card;
  };

  const renderSelectEditor = (sel) => {
    const wrap = createEl('div', { className: 'st-stack' });
    const grid = createEl('div', { className: 'st-grid-2' });

    const typeSelect = createEl('select', { className: 'st-input' }, SELECT_TYPE_OPTIONS.map((opt) =>
      createEl('option', { value: String(opt.value), text: opt.label, selected: Number(sel.type) === opt.value }),
    ));
    typeSelect.addEventListener('change', () => updateField(() => {
      const nextType = Number(typeSelect.value);
      sel.type = nextType;
      if (nextType === COMPONENT_TYPES.STRING_SELECT && (!Array.isArray(sel.options) || sel.options.length === 0)) {
        sel.options = [{ label: 'Option 1', value: 'opt_1', description: '', emoji: '', default: false }];
      }
    }, true));

    const cidInput = createEl('input', { type: 'text', className: 'st-input', value: sel.custom_id ?? '', maxlength: '100' });
    cidInput.addEventListener('input', () => updateField(() => { sel.custom_id = cidInput.value; }, false));

    const phInput = createEl('input', { type: 'text', className: 'st-input', value: sel.placeholder ?? '', maxlength: '150', placeholder: 'Choose an option…' });
    phInput.addEventListener('input', () => updateField(() => { sel.placeholder = phInput.value; }, false));

    const minInput = createEl('input', { type: 'number', className: 'st-input', value: String(sel.min_values ?? 1), min: '0', max: '25' });
    minInput.addEventListener('input', () => updateField(() => { sel.min_values = Number(minInput.value); }, false));

    const maxInput = createEl('input', { type: 'number', className: 'st-input', value: String(sel.max_values ?? 1), min: '1', max: '25' });
    maxInput.addEventListener('input', () => updateField(() => { sel.max_values = Number(maxInput.value); }, false));

    const disCheck = createEl('input', { type: 'checkbox', checked: sel.disabled === true });
    disCheck.addEventListener('change', () => updateField(() => { sel.disabled = disCheck.checked; }, true));

    grid.append(
      fieldRow('Select Type', typeSelect),
      fieldRow('Custom ID', cidInput),
      fieldRow('Placeholder', phInput),
      createEl('div', { className: 'st-grid-2' }, [
        fieldRow('Min Values', minInput),
        fieldRow('Max Values', maxInput),
      ]),
      createEl('label', { className: 'st-check st-span-2' }, [disCheck, createEl('span', { text: 'Disabled' })]),
    );
    wrap.append(grid);

    if (Number(sel.type) === COMPONENT_TYPES.STRING_SELECT) {
      const options = (sel.options ??= []);
      const optList = createEl('div', { className: 'st-stack' });
      options.forEach((opt, idx) => {
        const optCard = createEl('div', { className: 'st-subcard' });
        optCard.append(createEl('div', { className: 'st-subcard-head' }, [
          createEl('strong', { text: `Option ${idx + 1}` }),
          options.length > 1 ? createEl('button', {
            type: 'button', className: 'st-mini-btn is-danger', text: 'Remove',
            onClick: () => updateField(() => { options.splice(idx, 1); }, true),
          }) : null,
        ]));
        const og = createEl('div', { className: 'st-grid-2' });
        const ol = createEl('input', { type: 'text', className: 'st-input', value: opt.label ?? '', maxlength: '100', placeholder: 'Label' });
        ol.addEventListener('input', () => updateField(() => { opt.label = ol.value; }, false));
        const ov = createEl('input', { type: 'text', className: 'st-input', value: opt.value ?? '', maxlength: '100', placeholder: 'value_key' });
        ov.addEventListener('input', () => updateField(() => { opt.value = ov.value; }, false));
        const od = createEl('input', { type: 'text', className: 'st-input', value: opt.description ?? '', maxlength: '100', placeholder: 'Optional description' });
        od.addEventListener('input', () => updateField(() => { opt.description = od.value; }, false));
        const oe = createEl('input', { type: 'text', className: 'st-input', value: opt.emoji ?? '', placeholder: 'Optional emoji' });
        oe.addEventListener('input', () => updateField(() => { opt.emoji = oe.value; }, false));
        og.append(
          fieldRow('Label', ol),
          fieldRow('Value', ov),
          fieldRow('Description', od),
          fieldRow('Emoji', oe),
        );
        optCard.append(og);
        optList.append(optCard);
      });
      wrap.append(optList);
      if (options.length < 25) {
        wrap.append(createEl('button', {
          type: 'button',
          className: 'st-add-inline',
          text: '+ Add Option',
          onClick: () => updateField(() => {
            options.push({
              label: `Option ${options.length + 1}`,
              value: `option_${options.length + 1}`,
              description: '',
              emoji: '',
              default: false,
            });
          }, true),
        }));
      }
    }
    return wrap;
  };

  const renderComponentBlock = (node, parentList, index, { insideContainer = false, linkPreviewOnly = false } = {}) => {
    const type = Number(node.type);
    const typeName = TYPE_NAMES[type] ?? `Type ${type}`;

    const controls = createEl('div', { className: 'st-block-actions' }, [
      index > 0 ? createEl('button', {
        type: 'button', className: 'st-mini-btn', text: '↑', title: 'Move up',
        onClick: (e) => {
          e.preventDefault();
          updateField(() => { [parentList[index - 1], parentList[index]] = [parentList[index], parentList[index - 1]]; }, true);
        },
      }) : null,
      index < parentList.length - 1 ? createEl('button', {
        type: 'button', className: 'st-mini-btn', text: '↓', title: 'Move down',
        onClick: (e) => {
          e.preventDefault();
          updateField(() => { [parentList[index], parentList[index + 1]] = [parentList[index + 1], parentList[index]]; }, true);
        },
      }) : null,
      !(linkPreviewOnly && !insideContainer) ? createEl('button', {
        type: 'button', className: 'st-mini-btn', text: 'Duplicate', title: 'Duplicate block',
        onClick: (e) => {
          e.preventDefault();
          updateField(() => {
            const copy = structuredClone(node);
            // Ensure cloned custom_ids stay unique.
            const refreshIds = (n) => {
              if (!n || typeof n !== 'object') return;
              if (n.custom_id) n.custom_id = nextId('copy');
              if (Array.isArray(n.components)) n.components.forEach(refreshIds);
              if (n.accessory) refreshIds(n.accessory);
            };
            refreshIds(copy);
            parentList.splice(index + 1, 0, copy);
          }, true);
        },
      }) : null,
      !(linkPreviewOnly && !insideContainer) ? createEl('button', {
        type: 'button', className: 'st-mini-btn is-danger', text: 'Delete', title: 'Delete block',
        onClick: (e) => {
          e.preventDefault();
          updateField(() => { parentList.splice(index, 1); }, true);
        },
      }) : null,
    ]);

    const body = createEl('div', { className: 'st-block-body' });

    if (type === COMPONENT_TYPES.TEXT_DISPLAY) {
      const ta = createEl('textarea', {
        className: 'st-textarea',
        rows: '4',
        placeholder: 'Write Discord Markdown (## headings, **bold**, -# subtext)…',
      });
      ta.value = node.content ?? '';
      ta.addEventListener('input', () => updateField(() => { node.content = ta.value; }, false));
      body.append(makeMarkdownToolbar(ta, (val) => updateField(() => { node.content = val; }, false)), ta);
    } else if (type === COMPONENT_TYPES.SEPARATOR) {
      const row = createEl('div', { className: 'st-grid-2' });
      const divCheck = createEl('input', { type: 'checkbox', checked: node.divider !== false });
      divCheck.addEventListener('change', () => updateField(() => { node.divider = divCheck.checked; }, true));

      const spacingSel = createEl('select', { className: 'st-input' }, [
        createEl('option', { value: '1', text: 'Small (SPACING_SMALL = 1)', selected: Number(node.spacing) !== 2 }),
        createEl('option', { value: '2', text: 'Large (SPACING_LARGE = 2)', selected: Number(node.spacing) === 2 }),
      ]);
      spacingSel.addEventListener('change', () => updateField(() => { node.spacing = Number(spacingSel.value); }, true));

      row.append(
        createEl('label', { className: 'st-check' }, [divCheck, createEl('span', { text: 'Show hairline divider' })]),
        fieldRow('Spacing', spacingSel),
      );
      body.append(row);
    } else if (type === COMPONENT_TYPES.FILE) {
      const bare = stripAttachmentPrefix(node.file?.url ?? '');
      const fileInput = createEl('input', {
        type: 'text', className: 'st-input', value: bare, placeholder: 'report.json',
      });
      fileInput.addEventListener('input', () => updateField(() => {
        node.file = { url: ensureAttachmentUrl(fileInput.value) };
      }, false));
      const spCheck = createEl('input', { type: 'checkbox', checked: node.spoiler === true });
      spCheck.addEventListener('change', () => updateField(() => { node.spoiler = spCheck.checked; }, true));
      body.append(
        fieldRow('Attachment filename (auto-prefixed with attachment://)', fileInput, 'DiscordPHP File::new() prepends attachment:// automatically.'),
        createEl('label', { className: 'st-check' }, [spCheck, createEl('span', { text: 'Mark file as spoiler' })]),
      );
    } else if (type === COMPONENT_TYPES.MEDIA_GALLERY) {
      const items = (node.items ??= []);
      const listEl = createEl('div', { className: 'st-stack' });
      items.forEach((item, idx) => {
        const sub = createEl('div', { className: 'st-subcard' });
        sub.append(createEl('div', { className: 'st-subcard-head' }, [
          createEl('strong', { text: `Media Item ${idx + 1}` }),
          items.length > 1 ? createEl('button', {
            type: 'button', className: 'st-mini-btn is-danger', text: 'Remove',
            onClick: () => updateField(() => { items.splice(idx, 1); }, true),
          }) : null,
        ]));
        const urlIn = createEl('input', {
          type: 'text', className: 'st-input', value: item.media?.url ?? '',
          placeholder: linkPreviewOnly ? 'https://discordphp.org/assets/images/discordphp.png' : 'https://... or attachment://image.png',
        });
        urlIn.addEventListener('input', () => updateField(() => { item.media = { url: urlIn.value }; }, false));
        const altIn = createEl('input', {
          type: 'text', className: 'st-input', value: item.description ?? '', maxlength: '1024', placeholder: 'Alt text description',
        });
        altIn.addEventListener('input', () => updateField(() => { item.description = altIn.value; }, false));
        const spIn = createEl('input', { type: 'checkbox', checked: item.spoiler === true });
        spIn.addEventListener('change', () => updateField(() => { item.spoiler = spIn.checked; }, true));
        sub.append(
          createEl('div', { className: 'st-grid-2' }, [
            fieldRow('Media URL', urlIn),
            fieldRow('Alt description', altIn),
          ]),
          createEl('label', { className: 'st-check' }, [spIn, createEl('span', { text: 'Spoiler overlay' })]),
        );
        listEl.append(sub);
      });
      body.append(listEl);
      if (items.length < 10) {
        body.append(createEl('button', {
          type: 'button', className: 'st-add-inline', text: '+ Add Gallery Item (max 10)',
          onClick: () => updateField(() => {
            items.push({
              media: { url: 'https://discordphp.org/assets/images/discordphp.png' },
              description: 'Image description',
              spoiler: false,
            });
          }, true),
        }));
      }
    } else if (type === COMPONENT_TYPES.SECTION) {
      const texts = (node.components ??= [makeTextDisplay()]);
      const textWrap = createEl('div', { className: 'st-stack' });
      texts.forEach((td, idx) => {
        const sub = createEl('div', { className: 'st-subcard' });
        sub.append(createEl('div', { className: 'st-subcard-head' }, [
          createEl('strong', { text: `Section Text ${idx + 1}` }),
          texts.length > 1 ? createEl('button', {
            type: 'button', className: 'st-mini-btn is-danger', text: 'Remove',
            onClick: () => updateField(() => { texts.splice(idx, 1); }, true),
          }) : null,
        ]));
        const ta = createEl('textarea', { className: 'st-textarea', rows: '3' });
        ta.value = td.content ?? '';
        ta.addEventListener('input', () => updateField(() => { td.content = ta.value; }, false));
        sub.append(makeMarkdownToolbar(ta, (val) => updateField(() => { td.content = val; }, false)), ta);
        textWrap.append(sub);
      });
      if (texts.length < 3) {
        textWrap.append(createEl('button', {
          type: 'button', className: 'st-add-inline', text: '+ Add Text Block (1–3)',
          onClick: () => updateField(() => { texts.push(makeTextDisplay('Additional section line')); }, true),
        }));
      }

      const accKind = Number(node.accessory?.type) === COMPONENT_TYPES.BUTTON ? 'button' : 'thumbnail';
      const accSelect = createEl('select', { className: 'st-input' }, [
        createEl('option', { value: 'thumbnail', text: 'Thumbnail (image)', selected: accKind === 'thumbnail' }),
        createEl('option', { value: 'button', text: linkPreviewOnly ? 'Link Button' : 'Button', selected: accKind === 'button' }),
      ]);
      accSelect.addEventListener('change', () => updateField(() => {
        node.accessory = accSelect.value === 'button'
          ? makeButton(linkPreviewOnly ? 5 : 2, { label: linkPreviewOnly ? 'Open' : 'Action' })
          : makeThumbnail();
      }, true));

      const accBox = createEl('div', { className: 'st-subcard' }, [
        fieldRow('Required Section Accessory', accSelect),
      ]);

      if (accKind === 'thumbnail') {
        const thumb = node.accessory ?? (node.accessory = makeThumbnail());
        const uIn = createEl('input', { type: 'text', className: 'st-input', value: thumb.media?.url ?? '', placeholder: 'https://...' });
        uIn.addEventListener('input', () => updateField(() => { thumb.media = { url: uIn.value }; }, false));
        const dIn = createEl('input', { type: 'text', className: 'st-input', value: thumb.description ?? '', maxlength: '1024', placeholder: 'Alt description' });
        dIn.addEventListener('input', () => updateField(() => { thumb.description = dIn.value; }, false));
        const spIn = createEl('input', { type: 'checkbox', checked: thumb.spoiler === true });
        spIn.addEventListener('change', () => updateField(() => { thumb.spoiler = spIn.checked; }, true));
        accBox.append(
          createEl('div', { className: 'st-grid-2' }, [
            fieldRow('Thumbnail URL', uIn),
            fieldRow('Alt description', dIn),
          ]),
          createEl('label', { className: 'st-check' }, [spIn, createEl('span', { text: 'Spoiler thumbnail' })]),
        );
      } else {
        accBox.append(renderButtonEditor(node.accessory, [node.accessory], 0, { linkOnly: linkPreviewOnly, removable: false }));
      }

      body.append(textWrap, accBox);
    } else if (type === COMPONENT_TYPES.ACTION_ROW) {
      const children = (node.components ??= []);
      const isSelect = !linkPreviewOnly && children.some((c) => SELECT_TYPES.has(Number(c?.type)));

      if (!linkPreviewOnly) {
        const kindBar = createEl('div', { className: 'st-seg' }, [
          createEl('button', {
            type: 'button',
            className: `st-seg-btn${!isSelect ? ' is-active' : ''}`,
            text: 'Buttons (1–5)',
            onClick: () => {
              if (!isSelect) return;
              updateField(() => { node.components = [makeButton(1, { label: 'Primary Action' })]; }, true);
            },
          }),
          createEl('button', {
            type: 'button',
            className: `st-seg-btn${isSelect ? ' is-active' : ''}`,
            text: 'Select Menu (1)',
            onClick: () => {
              if (isSelect) return;
              updateField(() => { node.components = [makeSelect(COMPONENT_TYPES.STRING_SELECT)]; }, true);
            },
          }),
        ]);
        body.append(kindBar);
      }

      if (isSelect) {
        body.append(renderSelectEditor(children[0]));
      } else {
        const btnWrap = createEl('div', { className: 'st-stack' });
        children.forEach((btn, idx) => {
          btnWrap.append(renderButtonEditor(btn, children, idx, { linkOnly: linkPreviewOnly }));
        });
        body.append(btnWrap);
        if (children.length < 5) {
          body.append(createEl('button', {
            type: 'button',
            className: 'st-add-inline',
            text: linkPreviewOnly ? '+ Add Link Button (max 5)' : '+ Add Button (max 5)',
            onClick: () => updateField(() => {
              children.push(makeButton(linkPreviewOnly ? 5 : 2, {
                label: linkPreviewOnly ? 'Open link' : `Button ${children.length + 1}`,
              }));
            }, true),
          }));
        }
      }
    } else if (type === COMPONENT_TYPES.CONTAINER) {
      const metaRow = createEl('div', { className: 'st-stack' });
      metaRow.append(fieldRow('Accent Color', makeColorControl(node.accent_color, (val, structural) => {
        updateField(() => { node.accent_color = val; }, structural);
      })));
      if (!linkPreviewOnly) {
        const spCheck = createEl('input', { type: 'checkbox', checked: node.spoiler === true });
        spCheck.addEventListener('change', () => updateField(() => { node.spoiler = spCheck.checked; }, true));
        metaRow.append(createEl('label', { className: 'st-check' }, [spCheck, createEl('span', { text: 'Spoiler entire container' })]));
      }
      body.append(metaRow);

      const children = (node.components ??= []);
      const childWrap = createEl('div', { className: 'st-nested-list' });
      children.forEach((child, idx) => {
        childWrap.append(renderComponentBlock(child, children, idx, { insideContainer: true, linkPreviewOnly }));
      });
      body.append(childWrap);

      const addButtons = [
        { label: '+ Text', make: () => makeTextDisplay() },
        { label: '+ Section', make: () => makeSection(linkPreviewOnly ? 'thumbnail' : 'thumbnail') },
        { label: '+ Separator', make: () => makeSeparator() },
        { label: '+ MediaGallery', make: () => makeMediaGallery() },
        ...(!linkPreviewOnly ? [{ label: '+ File', make: () => makeFile() }] : []),
        {
          label: linkPreviewOnly ? '+ Link Buttons' : '+ ActionRow',
          make: () => (linkPreviewOnly
            ? { type: COMPONENT_TYPES.ACTION_ROW, components: [makeButton(5, { label: 'Open link', url: 'https://discordphp.org/' })] }
            : makeActionRow('buttons')),
        },
      ];
      body.append(createEl('div', { className: 'st-add-bar' }, addButtons.map((item) => createEl('button', {
        type: 'button',
        className: 'st-add-chip',
        text: item.label,
        onClick: () => updateField(() => { children.push(item.make()); }, true),
      }))));
    }

    const details = createEl('details', { className: `st-block st-type-${type}`, open: true }, [
      createEl('summary', { className: 'st-block-summary' }, [
        createEl('span', { className: 'st-block-title' }, [
          createEl('span', { className: 'st-type-pill', text: typeName }),
          createEl('span', { className: 'st-block-hint', text: summarizeNode(node) }),
        ]),
        controls,
      ]),
      body,
    ]);

    return details;
  };

  // ---- Mode-Specific Editor Body ----
  if (state.mode === 'v2' || state.mode === 'link-preview') {
    const linkPreviewOnly = state.mode === 'link-preview';
    const listWrap = createEl('div', { className: 'st-stack' });
    const list = (state.components ??= []);
    if (linkPreviewOnly && list.length === 0) {
      list.push(makeContainer());
    }
    list.forEach((node, idx) => {
      listWrap.append(renderComponentBlock(node, list, idx, { insideContainer: false, linkPreviewOnly }));
    });
    container.append(listWrap);

    if (!linkPreviewOnly) {
      const topAdd = [
        { label: '+ Container', make: () => makeContainer() },
        { label: '+ TextDisplay', make: () => makeTextDisplay() },
        { label: '+ Section', make: () => makeSection('thumbnail') },
        { label: '+ MediaGallery', make: () => makeMediaGallery() },
        { label: '+ Separator', make: () => makeSeparator() },
        { label: '+ File', make: () => makeFile() },
        { label: '+ ActionRow', make: () => makeActionRow('buttons') },
      ];
      container.append(createEl('div', { className: 'st-add-bar st-add-bar-root' }, [
        createEl('span', { className: 'st-add-label', text: 'Add root block:' }),
        ...topAdd.map((item) => createEl('button', {
          type: 'button',
          className: 'st-add-chip',
          text: item.label,
          onClick: () => updateField((s) => { s.components.push(item.make()); }, true),
        })),
      ]));
    }
    return;
  }

  // ---- Legacy Message Editor ----
  const contentTa = createEl('textarea', {
    className: 'st-textarea',
    rows: '4',
    maxlength: '2000',
    placeholder: 'Optional message content above embeds (<= 2,000 chars)…',
  });
  contentTa.value = state.content ?? '';
  contentTa.addEventListener('input', () => updateField((s) => { s.content = contentTa.value; }, false));

  container.append(createEl('details', { className: 'st-block', open: true }, [
    createEl('summary', { className: 'st-block-summary' }, [
      createEl('span', { className: 'st-block-title', text: 'Message Content' }),
      createEl('span', { className: 'st-badge', text: `${(state.content ?? '').length} / 2000` }),
    ]),
    createEl('div', { className: 'st-block-body' }, [
      makeMarkdownToolbar(contentTa, (val) => updateField((s) => { s.content = val; }, false)),
      contentTa,
    ]),
  ]));

  // Legacy Embeds
  const embeds = (state.embeds ??= []);
  const embedsWrap = createEl('div', { className: 'st-stack' });
  embeds.forEach((embed, idx) => {
    const eBody = createEl('div', { className: 'st-stack' });
    const titleIn = createEl('input', { type: 'text', className: 'st-input', value: embed.title ?? '', maxlength: '256', placeholder: 'Embed title' });
    titleIn.addEventListener('input', () => updateField(() => { embed.title = titleIn.value; }, false));

    const urlIn = createEl('input', { type: 'url', className: 'st-input', value: embed.url ?? '', placeholder: 'https://discordphp.org/' });
    urlIn.addEventListener('input', () => updateField(() => { embed.url = urlIn.value; }, false));

    const descTa = createEl('textarea', { className: 'st-textarea', rows: '4', maxlength: '4096', placeholder: 'Embed description (Discord Markdown supported)…' });
    descTa.value = embed.description ?? '';
    descTa.addEventListener('input', () => updateField(() => { embed.description = descTa.value; }, false));

    eBody.append(
      createEl('div', { className: 'st-grid-2' }, [
        fieldRow('Title', titleIn),
        fieldRow('Title URL', urlIn),
      ]),
      fieldRow('Color', makeColorControl(embed.color, (val, structural) => updateField(() => { embed.color = val; }, structural))),
      makeMarkdownToolbar(descTa, (val) => updateField(() => { embed.description = val; }, false)),
      fieldRow('Description', descTa),
    );

    // Author / Media / Footer
    const authName = createEl('input', { type: 'text', className: 'st-input', value: embed.author?.name ?? '', maxlength: '256', placeholder: 'Author name' });
    authName.addEventListener('input', () => updateField(() => { (embed.author ??= {}).name = authName.value; }, false));
    const authIcon = createEl('input', { type: 'url', className: 'st-input', value: embed.author?.icon_url ?? '', placeholder: 'Author icon URL' });
    authIcon.addEventListener('input', () => updateField(() => { (embed.author ??= {}).icon_url = authIcon.value; }, false));
    const thumbUrl = createEl('input', { type: 'url', className: 'st-input', value: embed.thumbnail?.url ?? '', placeholder: 'Thumbnail URL' });
    thumbUrl.addEventListener('input', () => updateField(() => { (embed.thumbnail ??= {}).url = thumbUrl.value; }, false));
    const imgUrl = createEl('input', { type: 'url', className: 'st-input', value: embed.image?.url ?? '', placeholder: 'Large image URL' });
    imgUrl.addEventListener('input', () => updateField(() => { (embed.image ??= {}).url = imgUrl.value; }, false));
    const footText = createEl('input', { type: 'text', className: 'st-input', value: embed.footer?.text ?? '', maxlength: '2048', placeholder: 'Footer text' });
    footText.addEventListener('input', () => updateField(() => { (embed.footer ??= {}).text = footText.value; }, false));
    const footIcon = createEl('input', { type: 'url', className: 'st-input', value: embed.footer?.icon_url ?? '', placeholder: 'Footer icon URL' });
    footIcon.addEventListener('input', () => updateField(() => { (embed.footer ??= {}).icon_url = footIcon.value; }, false));

    eBody.append(createEl('details', { className: 'st-subdetails' }, [
      createEl('summary', { text: 'Author, Images & Footer' }),
      createEl('div', { className: 'st-grid-2 st-subdetails-body' }, [
        fieldRow('Author Name', authName),
        fieldRow('Author Icon URL', authIcon),
        fieldRow('Thumbnail URL', thumbUrl),
        fieldRow('Hero Image URL', imgUrl),
        fieldRow('Footer Text', footText),
        fieldRow('Footer Icon URL', footIcon),
      ]),
    ]));

    // Fields
    const fields = (embed.fields ??= []);
    const fieldsBox = createEl('div', { className: 'st-stack' });
    fields.forEach((field, fIdx) => {
      const fCard = createEl('div', { className: 'st-subcard' });
      fCard.append(createEl('div', { className: 'st-subcard-head' }, [
        createEl('strong', { text: `Field ${fIdx + 1}` }),
        createEl('button', {
          type: 'button', className: 'st-mini-btn is-danger', text: 'Remove',
          onClick: () => updateField(() => { fields.splice(fIdx, 1); }, true),
        }),
      ]));
      const fn = createEl('input', { type: 'text', className: 'st-input', value: field.name ?? '', maxlength: '256', placeholder: 'Field name' });
      fn.addEventListener('input', () => updateField(() => { field.name = fn.value; }, false));
      const fv = createEl('textarea', { className: 'st-textarea', rows: '2', maxlength: '1024', placeholder: 'Field value' });
      fv.value = field.value ?? '';
      fv.addEventListener('input', () => updateField(() => { field.value = fv.value; }, false));
      const fi = createEl('input', { type: 'checkbox', checked: field.inline === true });
      fi.addEventListener('change', () => updateField(() => { field.inline = fi.checked; }, true));
      fCard.append(
        fieldRow('Name', fn),
        fieldRow('Value', fv),
        createEl('label', { className: 'st-check' }, [fi, createEl('span', { text: 'Inline field' })]),
      );
      fieldsBox.append(fCard);
    });
    if (fields.length < 25) {
      fieldsBox.append(createEl('button', {
        type: 'button', className: 'st-add-inline', text: '+ Add Embed Field (max 25)',
        onClick: () => updateField(() => {
          fields.push({ name: 'Field', value: 'Value', inline: true });
        }, true),
      }));
    }
    eBody.append(fieldsBox);

    embedsWrap.append(createEl('details', { className: 'st-block', open: true }, [
      createEl('summary', { className: 'st-block-summary' }, [
        createEl('span', { className: 'st-block-title' }, [
          createEl('span', { className: 'st-type-pill', text: `Embed ${idx + 1}` }),
          createEl('span', { className: 'st-block-hint', text: embed.title || '(Untitled)' }),
        ]),
        createEl('div', { className: 'st-block-actions' }, [
          createEl('button', {
            type: 'button', className: 'st-mini-btn is-danger', text: 'Delete',
            onClick: (e) => {
              e.preventDefault();
              updateField(() => { embeds.splice(idx, 1); }, true);
            },
          }),
        ]),
      ]),
      createEl('div', { className: 'st-block-body' }, eBody),
    ]));
  });
  container.append(embedsWrap);

  if (embeds.length < 10) {
    container.append(createEl('div', { className: 'st-add-bar' }, [
      createEl('button', {
        type: 'button', className: 'st-add-chip', text: '+ Add Embed (max 10)',
        onClick: () => updateField((s) => { s.embeds.push(makeEmbed()); }, true),
      }),
    ]));
  }

  // Legacy V1 ActionRows
  const rows = (state.components ??= []);
  const rowsWrap = createEl('div', { className: 'st-stack' });
  rows.forEach((row, idx) => {
    rowsWrap.append(renderComponentBlock(row, rows, idx, { insideContainer: false, linkPreviewOnly: false }));
  });
  container.append(rowsWrap);

  if (rows.length < 5) {
    container.append(createEl('div', { className: 'st-add-bar st-add-bar-root' }, [
      createEl('span', { className: 'st-add-label', text: 'V1 Components (max 5 rows):' }),
      createEl('button', {
        type: 'button', className: 'st-add-chip', text: '+ Button Row',
        onClick: () => updateField((s) => { s.components.push(makeActionRow('buttons')); }, true),
      }),
      createEl('button', {
        type: 'button', className: 'st-add-chip', text: '+ Select Row',
        onClick: () => updateField((s) => { s.components.push(makeActionRow('select')); }, true),
      }),
    ]));
  }
}

function summarizeNode(node) {
  if (!node) return '';
  switch (Number(node.type)) {
    case COMPONENT_TYPES.TEXT_DISPLAY: {
      const firstLine = String(node.content ?? '').split('\n')[0].trim();
      return firstLine.length > 42 ? `${firstLine.slice(0, 42)}…` : firstLine;
    }
    case COMPONENT_TYPES.CONTAINER:
      return `${(node.components ?? []).length} child block${(node.components ?? []).length === 1 ? '' : 's'}`;
    case COMPONENT_TYPES.SECTION:
      return `${(node.components ?? []).length} text + ${Number(node.accessory?.type) === COMPONENT_TYPES.BUTTON ? 'Button' : 'Thumbnail'}`;
    case COMPONENT_TYPES.MEDIA_GALLERY:
      return `${(node.items ?? []).length} item${(node.items ?? []).length === 1 ? '' : 's'}`;
    case COMPONENT_TYPES.FILE:
      return stripAttachmentPrefix(node.file?.url ?? '') || 'attachment';
    case COMPONENT_TYPES.SEPARATOR:
      return `${node.divider === false ? 'Spacer' : 'Divider'} · ${Number(node.spacing) === 2 ? 'Large' : 'Small'}`;
    case COMPONENT_TYPES.ACTION_ROW: {
      const children = node.components ?? [];
      if (children[0] && SELECT_TYPES.has(Number(children[0].type))) {
        return TYPE_NAMES[Number(children[0].type)] ?? 'Select';
      }
      return `${children.length} button${children.length === 1 ? '' : 's'}`;
    }
    default:
      return '';
  }
}

// Re-export escapeHtml only if needed externally (kept clean).
void escapeHtml;
