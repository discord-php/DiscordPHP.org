// DiscordPHP Message Studio — main application coordinator.

import { DPHP_INSTALL_URL, buildBotHandoff } from './bot-bridge.js';
import {
  decodeStateToken,
  extractTokenFromInput,
  normalizeLocationHash,
  readLocationStateToken,
} from './codec.js';
import { renderVisualEditor } from './editor.js';
import { escapeHtml } from './markdown.js';
import { generateDiscordPhpCode } from './php-gen.js';
import { renderDiscordPreview } from './preview.js';
import {
  COMPONENT_TYPES,
  FLAG_IS_COMPONENTS_V2,
  PRESETS,
  buildDiscordPayload,
  collectAttachments,
  makeContainer,
  makeDefaultState,
  makeTextDisplay,
  parseDiscordPayload,
  validateState,
} from './schema.js';
import { sendViaWebhook } from './webhook.js';

const MAX_HISTORY = 40;

class StudioApp {
  constructor(root) {
    this.root = root;
    this.state = makeDefaultState('v2-dashboard');
    this.history = [];
    this.future = [];
    this.previewTheme = 'dark';
    this.phpTarget = 'builder';
    this.activeTab = 'php';
    this.mobilePane = 'editor';
    this.webhookFiles = new Map();
    this.lastHandoff = null;
    this.handoffTimer = null;
    this.isEditingJson = false;

    this.els = {
      modeBtns: [...root.querySelectorAll('[data-mode]')],
      presetSelect: root.querySelector('[data-preset-select]'),
      undoBtn: root.querySelector('[data-undo]'),
      redoBtn: root.querySelector('[data-redo]'),
      resetBtn: root.querySelector('[data-reset]'),
      importBtn: root.querySelector('[data-open-import]'),
      importDialog: root.querySelector('[data-import-dialog]'),
      importInput: root.querySelector('[data-import-input]'),
      importFile: root.querySelector('[data-import-file]'),
      importError: root.querySelector('[data-import-error]'),
      importApply: root.querySelector('[data-import-apply]'),
      importCancel: root.querySelector('[data-import-cancel]'),
      meters: root.querySelector('[data-meters]'),
      diagnostics: root.querySelector('[data-diagnostics]'),
      editorHost: root.querySelector('[data-visual-editor]'),
      previewHost: root.querySelector('[data-discord-preview]'),
      previewThemeBtns: [...root.querySelectorAll('[data-preview-theme]')],
      tabBtns: [...root.querySelectorAll('[data-output-tab]')],
      tabPanels: [...root.querySelectorAll('[data-output-panel]')],
      mobileTabs: [...root.querySelectorAll('[data-mobile-pane]')],
      workbench: root.querySelector('[data-workbench]'),
      // JSON tab
      jsonTextarea: root.querySelector('[data-json-editor]'),
      jsonStatus: root.querySelector('[data-json-status]'),
      jsonFormatBtn: root.querySelector('[data-json-format]'),
      jsonCopyBtn: root.querySelector('[data-json-copy]'),
      jsonDownloadBtn: root.querySelector('[data-json-download]'),
      // PHP tab
      phpTargetBtns: [...root.querySelectorAll('[data-php-target]')],
      phpCode: root.querySelector('[data-php-code]'),
      phpCopyBtn: root.querySelector('[data-php-copy]'),
      htmlPreviewWrap: root.querySelector('[data-html-preview-wrap]'),
      htmlPreviewCode: root.querySelector('[data-html-preview-code]'),
      htmlPreviewCopyBtn: root.querySelector('[data-html-preview-copy]'),
      // Bridge tab
      shareUrlInput: root.querySelector('[data-share-url]'),
      shareLenBadge: root.querySelector('[data-share-len]'),
      shareCopyBtn: root.querySelector('[data-share-copy]'),
      shareUpdateHashBtn: root.querySelector('[data-share-update-hash]'),
      botCommandsHost: root.querySelector('[data-bot-commands]'),
      dphpInstallLink: root.querySelector('[data-dphp-install]'),
      // Webhook tab
      webhookForm: root.querySelector('[data-webhook-form]'),
      webhookUrlInput: root.querySelector('[data-webhook-url]'),
      webhookToggleVis: root.querySelector('[data-webhook-toggle-vis]'),
      webhookMsgIdInput: root.querySelector('[data-webhook-msg-id]'),
      webhookThreadIdInput: root.querySelector('[data-webhook-thread-id]'),
      webhookFilesWrap: root.querySelector('[data-webhook-files-wrap]'),
      webhookFilesList: root.querySelector('[data-webhook-files-list]'),
      webhookPlaceholderCheck: root.querySelector('[data-webhook-placeholders]'),
      webhookSubmitBtn: root.querySelector('[data-webhook-submit]'),
      webhookResult: root.querySelector('[data-webhook-result]'),
      toast: root.querySelector('[data-studio-toast]'),
    };

    if (this.els.dphpInstallLink) {
      this.els.dphpInstallLink.href = DPHP_INSTALL_URL;
    }

    this.populatePresets();
    this.bindEvents();
  }

  async init() {
    const hydrated = await this.hydrateFromLocation();
    if (!hydrated) {
      this.renderAll({ rebuildEditor: true, syncJson: true });
    }
    window.addEventListener('hashchange', () => {
      this.hydrateFromLocation();
    });
  }

  populatePresets() {
    if (!this.els.presetSelect) return;
    this.els.presetSelect.innerHTML = Object.entries(PRESETS)
      .map(([key, item]) => `<option value="${escapeHtml(key)}">${escapeHtml(item.label)}</option>`)
      .join('');
  }

  showToast(message) {
    if (!this.els.toast) return;
    this.els.toast.textContent = message;
    this.els.toast.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.els.toast.hidden = true;
    }, 2600);
  }

  async copyText(text, label = 'Copied') {
    try {
      await navigator.clipboard.writeText(text);
      this.showToast(`${label} copied to clipboard.`);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.append(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      this.showToast(`${label} copied to clipboard.`);
    }
  }

  pushHistory() {
    this.history.push(structuredClone(this.state));
    if (this.history.length > MAX_HISTORY) this.history.shift();
    this.future = [];
    this.updateUndoRedoButtons();
  }

  updateUndoRedoButtons() {
    if (this.els.undoBtn) this.els.undoBtn.disabled = this.history.length === 0;
    if (this.els.redoBtn) this.els.redoBtn.disabled = this.future.length === 0;
  }

  mutate(fn, structural = false) {
    if (structural) {
      this.pushHistory();
    }
    fn(this.state);
    this.renderAll({ rebuildEditor: structural, syncJson: !this.isEditingJson });
  }

  switchMode(nextMode) {
    if (this.state.mode === nextMode) return;
    this.pushHistory();
    const prev = this.state;
    prev.mode = nextMode;

    if (nextMode === 'v2') {
      prev.flags = (Number(prev.flags || 0) | FLAG_IS_COMPONENTS_V2);
      const hasV2 = (prev.components ?? []).some((c) => c.type === COMPONENT_TYPES.CONTAINER || c.type === COMPONENT_TYPES.TEXT_DISPLAY || c.type === COMPONENT_TYPES.SECTION);
      if (!hasV2) {
        const converted = [];
        if (prev.content?.trim()) {
          converted.push(makeTextDisplay(prev.content));
        }
        for (const embed of prev.embeds ?? []) {
          const lines = [];
          if (embed.title) lines.push(`## ${embed.title}`);
          if (embed.description) lines.push(embed.description);
          for (const f of embed.fields ?? []) {
            lines.push(`**${f.name}**\n${f.value}`);
          }
          if (embed.footer?.text) lines.push(`-# ${embed.footer.text}`);
          converted.push(makeContainer(
            [makeTextDisplay(lines.join('\n\n') || 'Converted from legacy embed.')],
            embed.color ?? 0x5b4fd6,
          ));
        }
        const rows = (prev.components ?? []).filter((c) => c.type === COMPONENT_TYPES.ACTION_ROW);
        prev.components = converted.length > 0 ? [...converted, ...rows] : [makeContainer()];
      }
    } else if (nextMode === 'legacy') {
      prev.flags = Number(prev.flags || 0) & ~FLAG_IS_COMPONENTS_V2;
      const onlyRows = (prev.components ?? []).filter((c) => c.type === COMPONENT_TYPES.ACTION_ROW).slice(0, 5);
      if (!prev.content && (prev.embeds ?? []).length === 0) {
        const extracted = [];
        const walkText = (node) => {
          if (!node || typeof node !== 'object') return;
          if (node.type === COMPONENT_TYPES.TEXT_DISPLAY && node.content) extracted.push(node.content);
          if (Array.isArray(node.components)) node.components.forEach(walkText);
        };
        (prev.components ?? []).forEach(walkText);
        prev.content = extracted.join('\n\n').slice(0, 2000) || 'Hello from **DiscordPHP**!';
      }
      prev.components = onlyRows;
    } else if (nextMode === 'link-preview') {
      const existingContainer = (prev.components ?? []).find((c) => c.type === COMPONENT_TYPES.CONTAINER);
      const container = existingContainer
        ? structuredClone(existingContainer)
        : structuredClone(PRESETS['website-preview'].state.components[0]);
      // Sanitize children to display-only Link Preview subset.
      container.components = (container.components ?? []).filter((c) => [1, 9, 10, 12, 14].includes(Number(c.type)));
      for (const child of container.components) {
        if (child.type === COMPONENT_TYPES.ACTION_ROW) {
          child.components = (child.components ?? [])
            .filter((b) => b.type === COMPONENT_TYPES.BUTTON)
            .map((b) => ({
              type: 2,
              style: 5,
              label: b.label || 'Open link',
              url: /^https?:\/\//i.test(b.url ?? '') ? b.url : 'https://discordphp.org/',
              emoji: b.emoji || '',
              disabled: b.disabled === true,
            }));
        }
        if (child.type === COMPONENT_TYPES.SECTION && child.accessory?.type === COMPONENT_TYPES.BUTTON) {
          child.accessory = {
            type: 2,
            style: 5,
            label: child.accessory.label || 'Open link',
            url: /^https?:\/\//i.test(child.accessory.url ?? '') ? child.accessory.url : 'https://discordphp.org/',
            emoji: child.accessory.emoji || '',
            disabled: child.accessory.disabled === true,
          };
        }
      }
      if (container.components.length === 0) {
        container.components.push(makeTextDisplay('# DiscordPHP\nStatic component link preview.'));
      }
      prev.components = [container];
    }

    this.renderAll({ rebuildEditor: true, syncJson: true });
  }

  async hydrateFromLocation() {
    const { token, fromQuery } = readLocationStateToken(window.location);
    if (!token) return false;
    try {
      const decoded = await decodeStateToken(token);
      this.state = parseDiscordPayload(decoded, this.state.profile);
      if (fromQuery) {
        normalizeLocationHash(token);
      }
      this.renderAll({ rebuildEditor: true, syncJson: true });
      this.showToast('Loaded shared message from link.');
      return true;
    } catch (err) {
      this.showToast(`Could not load shared link: ${err.message}`);
      return false;
    }
  }

  async importFromText(rawText) {
    const trimmed = String(rawText ?? '').trim();
    if (!trimmed) {
      throw new Error('Paste a Studio share URL, state token, or Discord JSON payload.');
    }
    const token = extractTokenFromInput(trimmed);
    let parsed;
    if (token) {
      parsed = await decodeStateToken(token);
    } else {
      parsed = JSON.parse(trimmed);
    }
    this.pushHistory();
    this.state = parseDiscordPayload(parsed, this.state.profile);
    this.renderAll({ rebuildEditor: true, syncJson: true });
    this.showToast('Imported message payload.');
  }

  bindEvents() {
    this.els.modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => this.switchMode(btn.dataset.mode));
    });

    this.els.presetSelect?.addEventListener('change', () => {
      const key = this.els.presetSelect.value;
      if (!PRESETS[key]) return;
      this.pushHistory();
      this.state = makeDefaultState(key);
      this.renderAll({ rebuildEditor: true, syncJson: true });
      this.showToast(`Loaded preset: ${PRESETS[key].label}`);
    });

    this.els.undoBtn?.addEventListener('click', () => {
      if (this.history.length === 0) return;
      this.future.push(structuredClone(this.state));
      this.state = this.history.pop();
      this.renderAll({ rebuildEditor: true, syncJson: true });
    });

    this.els.redoBtn?.addEventListener('click', () => {
      if (this.future.length === 0) return;
      this.history.push(structuredClone(this.state));
      this.state = this.future.pop();
      this.renderAll({ rebuildEditor: true, syncJson: true });
    });

    this.els.resetBtn?.addEventListener('click', () => {
      this.pushHistory();
      const targetKey = this.state.mode === 'legacy'
        ? 'legacy-embed'
        : (this.state.mode === 'link-preview' ? 'website-preview' : 'v2-dashboard');
      this.state = makeDefaultState(targetKey);
      this.renderAll({ rebuildEditor: true, syncJson: true });
      this.showToast('Reset to default template.');
    });

    // Import dialog
    this.els.importBtn?.addEventListener('click', () => {
      if (this.els.importError) this.els.importError.hidden = true;
      if (this.els.importInput) this.els.importInput.value = '';
      this.els.importDialog?.showModal();
    });
    this.els.importCancel?.addEventListener('click', () => this.els.importDialog?.close());
    this.els.importFile?.addEventListener('change', async () => {
      const file = this.els.importFile.files?.[0];
      if (!file) return;
      if (this.els.importInput) {
        this.els.importInput.value = await file.text();
      }
    });
    this.els.importApply?.addEventListener('click', async () => {
      try {
        await this.importFromText(this.els.importInput?.value ?? '');
        this.els.importDialog?.close();
      } catch (err) {
        if (this.els.importError) {
          this.els.importError.textContent = err.message;
          this.els.importError.hidden = false;
        }
      }
    });

    // Preview Discord theme toggle
    this.els.previewThemeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.previewTheme = btn.dataset.previewTheme === 'light' ? 'light' : 'dark';
        this.els.previewThemeBtns.forEach((b) => {
          const active = b.dataset.previewTheme === this.previewTheme;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        renderDiscordPreview(this.els.previewHost, this.state, this.previewTheme);
      });
    });

    // Output tabs (PHP / JSON / D.PHP Bot / Webhook)
    this.els.tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.outputTab;
        this.els.tabBtns.forEach((b) => {
          const active = b.dataset.outputTab === this.activeTab;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', String(active));
        });
        this.els.tabPanels.forEach((panel) => {
          panel.hidden = panel.dataset.outputPanel !== this.activeTab;
        });
      });
    });

    // Mobile pane switcher
    this.els.mobileTabs.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.mobilePane = btn.dataset.mobilePane;
        if (this.els.workbench) this.els.workbench.dataset.mobilePane = this.mobilePane;
        this.els.mobileTabs.forEach((b) => {
          const active = b.dataset.mobilePane === this.mobilePane;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
      });
    });

    // Bidirectional JSON editor
    this.els.jsonTextarea?.addEventListener('focus', () => { this.isEditingJson = true; });
    this.els.jsonTextarea?.addEventListener('blur', () => { this.isEditingJson = false; });
    this.els.jsonTextarea?.addEventListener('input', () => {
      const text = this.els.jsonTextarea.value;
      try {
        const parsed = JSON.parse(text);
        this.state = parseDiscordPayload(parsed, this.state.profile);
        if (this.els.jsonStatus) {
          this.els.jsonStatus.textContent = 'Valid JSON — synced live';
          this.els.jsonStatus.className = 'st-json-status is-ok';
        }
        this.renderAll({ rebuildEditor: true, syncJson: false });
      } catch (err) {
        if (this.els.jsonStatus) {
          this.els.jsonStatus.textContent = `JSON parse error: ${err.message}`;
          this.els.jsonStatus.className = 'st-json-status is-err';
        }
      }
    });

    this.els.jsonFormatBtn?.addEventListener('click', () => {
      const payload = buildDiscordPayload(this.state);
      if (this.els.jsonTextarea) {
        this.els.jsonTextarea.value = JSON.stringify(payload, null, 2);
      }
      if (this.els.jsonStatus) {
        this.els.jsonStatus.textContent = 'Formatted canonical payload';
        this.els.jsonStatus.className = 'st-json-status is-ok';
      }
    });

    this.els.jsonCopyBtn?.addEventListener('click', () => {
      const payload = buildDiscordPayload(this.state);
      this.copyText(JSON.stringify(payload, null, 2), 'Discord JSON');
    });

    this.els.jsonDownloadBtn?.addEventListener('click', () => {
      const payload = buildDiscordPayload(this.state);
      const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'studio-payload.json';
      a.click();
      URL.revokeObjectURL(url);
      this.showToast('Downloaded studio-payload.json');
    });

    // PHP Code Generator controls
    this.els.phpTargetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.phpTarget = btn.dataset.phpTarget;
        this.els.phpTargetBtns.forEach((b) => {
          const active = b.dataset.phpTarget === this.phpTarget;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        this.renderPhpCode();
      });
    });

    this.els.phpCopyBtn?.addEventListener('click', () => {
      this.copyText(this.els.phpCode?.textContent ?? '', 'DiscordPHP code');
    });
    this.els.htmlPreviewCopyBtn?.addEventListener('click', () => {
      this.copyText(this.els.htmlPreviewCode?.textContent ?? '', 'Link Preview HTML');
    });

    // Share link & D.PHP bridge controls
    this.els.shareCopyBtn?.addEventListener('click', () => {
      if (this.lastHandoff?.canonicalUrl) {
        this.copyText(this.lastHandoff.canonicalUrl, 'Share URL');
      }
    });
    this.els.shareUpdateHashBtn?.addEventListener('click', () => {
      if (this.lastHandoff?.token) {
        normalizeLocationHash(this.lastHandoff.token);
        this.showToast('Updated browser URL hash.');
      }
    });

    // Webhook sender
    this.els.webhookToggleVis?.addEventListener('click', () => {
      if (!this.els.webhookUrlInput) return;
      const hidden = this.els.webhookUrlInput.type === 'password';
      this.els.webhookUrlInput.type = hidden ? 'text' : 'password';
      this.els.webhookToggleVis.textContent = hidden ? 'Hide' : 'Show';
    });

    this.els.webhookForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!this.els.webhookSubmitBtn || !this.els.webhookResult) return;
      this.els.webhookSubmitBtn.disabled = true;
      this.els.webhookResult.hidden = false;
      this.els.webhookResult.className = 'st-webhook-result';
      this.els.webhookResult.textContent = 'Sending request directly to Discord…';

      try {
        const res = await sendViaWebhook({
          webhookUrl: this.els.webhookUrlInput?.value ?? '',
          state: this.state,
          messageId: this.els.webhookMsgIdInput?.value ?? '',
          threadId: this.els.webhookThreadIdInput?.value ?? '',
          filesMap: this.webhookFiles,
          autoPlaceholderFiles: Boolean(this.els.webhookPlaceholderCheck?.checked),
        });
        this.els.webhookResult.className = 'st-webhook-result is-ok';
        this.els.webhookResult.innerHTML = `
          <div><strong>Sent (HTTP ${escapeHtml(res.status)})</strong> — Message ID: <code>${escapeHtml(res.id || 'n/a')}</code></div>
          <div class="st-webhook-endpoint">Endpoint: <code>${escapeHtml(res.endpoint)}</code></div>
          ${res.id ? '<button type="button" class="st-mini-btn" data-use-msg-id>Use ID as Edit Target</button>' : ''}`;
        this.els.webhookResult.querySelector('[data-use-msg-id]')?.addEventListener('click', () => {
          if (this.els.webhookMsgIdInput) {
            this.els.webhookMsgIdInput.value = res.id;
            this.showToast('Message ID filled for PATCH edit.');
          }
        });
      } catch (err) {
        this.els.webhookResult.className = 'st-webhook-result is-err';
        this.els.webhookResult.textContent = err.message;
      } finally {
        this.els.webhookSubmitBtn.disabled = false;
      }
    });
  }

  renderMetersAndDiagnostics() {
    const result = validateState(this.state);
    const m = result.metrics;
    const pills = [];

    const pill = (label, value, max) => {
      const ratio = max > 0 ? value / max : 0;
      const cls = value > max ? 'is-err' : (ratio >= 0.85 ? 'is-warn' : 'is-ok');
      return `<span class="st-meter ${cls}"><strong>${label}</strong> ${value} / ${max}</span>`;
    };

    if (m.mode === 'v2') {
      pills.push(pill('Components', m.componentCount, m.maxComponents));
      pills.push(pill('TextDisplay', m.textDisplayChars, m.maxTextDisplayChars));
      if (m.attachments > 0) {
        pills.push(`<span class="st-meter"><strong>Attachments</strong> ${m.attachments}</span>`);
      }
    } else if (m.mode === 'link-preview') {
      pills.push(pill('UTF-8 Bytes', m.bytes, m.maxBytes));
      pills.push(pill('Components', m.componentCount, m.maxComponents));
      pills.push(pill('Gallery Items', m.galleryItemsTotal, m.maxGalleryItems));
    } else {
      pills.push(pill('Content', m.contentLen, m.maxContentLen));
      pills.push(pill('Embeds', m.embedCount, m.maxEmbeds));
      pills.push(pill('Embed Chars', m.totalEmbedChars, m.maxEmbedChars));
      pills.push(pill('V1 Rows', m.rowCount, m.maxRows));
    }

    if (result.errors.length === 0) {
      pills.push('<span class="st-meter is-ok"><strong>Schema</strong> Valid</span>');
    } else {
      pills.push(`<span class="st-meter is-err"><strong>Errors</strong> ${result.errors.length}</span>`);
    }

    if (this.els.meters) {
      this.els.meters.innerHTML = pills.join('');
    }

    if (this.els.diagnostics) {
      if (result.errors.length === 0 && result.warnings.length === 0) {
        this.els.diagnostics.hidden = true;
        this.els.diagnostics.innerHTML = '';
      } else {
        this.els.diagnostics.hidden = false;
        const items = [
          ...result.errors.map((e) => `<li class="st-diag-err">${escapeHtml(e)}</li>`),
          ...result.warnings.map((w) => `<li class="st-diag-warn">${escapeHtml(w)}</li>`),
        ];
        this.els.diagnostics.innerHTML = `<ul>${items.join('')}</ul>`;
      }
    }
  }

  renderPhpCode() {
    const { php, htmlSnippet } = generateDiscordPhpCode(this.state, this.phpTarget);
    if (this.els.phpCode) {
      this.els.phpCode.textContent = php;
    }
    if (this.els.htmlPreviewWrap && this.els.htmlPreviewCode) {
      if (htmlSnippet) {
        this.els.htmlPreviewWrap.hidden = false;
        this.els.htmlPreviewCode.textContent = htmlSnippet;
      } else {
        this.els.htmlPreviewWrap.hidden = true;
      }
    }
  }

  renderWebhookAttachments() {
    if (!this.els.webhookFilesWrap || !this.els.webhookFilesList) return;
    const needed = collectAttachments(this.state);
    if (needed.length === 0) {
      this.els.webhookFilesWrap.hidden = true;
      this.els.webhookFilesList.replaceChildren();
      return;
    }
    this.els.webhookFilesWrap.hidden = false;
    this.els.webhookFilesList.replaceChildren();
    for (const filename of needed) {
      const row = document.createElement('div');
      row.className = 'st-webhook-file-row';
      const label = document.createElement('span');
      label.innerHTML = `<code>attachment://${escapeHtml(filename)}</code>`;
      const input = document.createElement('input');
      input.type = 'file';
      input.addEventListener('change', () => {
        if (input.files?.[0]) {
          this.webhookFiles.set(filename, input.files[0]);
        } else {
          this.webhookFiles.delete(filename);
        }
      });
      row.append(label, input);
      this.els.webhookFilesList.append(row);
    }
  }

  scheduleBotHandoff() {
    clearTimeout(this.handoffTimer);
    this.handoffTimer = setTimeout(async () => {
      try {
        const handoff = await buildBotHandoff(this.state);
        this.lastHandoff = handoff;
        if (this.els.shareUrlInput) {
          this.els.shareUrlInput.value = handoff.canonicalUrl;
        }
        if (this.els.shareLenBadge) {
          this.els.shareLenBadge.textContent = handoff.fitsLinkButton
            ? `${handoff.canonicalUrl.length} chars (fits Discord Link button <=512)`
            : `${handoff.canonicalUrl.length} chars (>512: D.PHP attaches studio-payload.json)`;
          this.els.shareLenBadge.className = `st-badge ${handoff.fitsLinkButton ? 'is-ok' : 'is-warn'}`;
        }
        if (this.els.botCommandsHost) {
          if (handoff.isLinkPreview) {
            this.els.botCommandsHost.innerHTML = '<p class="st-muted">Website Link Previews live in your page <code>&lt;head&gt;</code> rather than a bot message. Switch to Components V2 or Legacy to generate D.PHP slash commands.</p>';
          } else {
            this.els.botCommandsHost.innerHTML = handoff.commands.map((cmd) => `
              <div class="st-cmd-card">
                <div class="st-cmd-head">
                  <span>${escapeHtml(cmd.label)}</span>
                  <button type="button" class="st-mini-btn" data-copy-cmd="${escapeHtml(cmd.id)}">Copy</button>
                </div>
                <pre class="st-cmd-pre"><code>${escapeHtml(cmd.command)}</code></pre>
              </div>`).join('');
            this.els.botCommandsHost.querySelectorAll('[data-copy-cmd]').forEach((btn) => {
              const found = handoff.commands.find((c) => c.id === btn.dataset.copyCmd);
              if (found) {
                btn.addEventListener('click', () => this.copyText(found.command, 'D.PHP command'));
              }
            });
          }
        }
      } catch (err) {
        console.error('Failed to compute share handoff', err);
      }
    }, 120);
  }

  renderAll({ rebuildEditor = false, syncJson = true } = {}) {
    this.els.modeBtns.forEach((btn) => {
      const active = btn.dataset.mode === this.state.mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    this.updateUndoRedoButtons();
    this.renderMetersAndDiagnostics();

    if (rebuildEditor && this.els.editorHost) {
      renderVisualEditor(this.els.editorHost, this.state, {
        mutate: (fn, structural) => this.mutate(fn, structural),
      });
    }

    if (this.els.previewHost) {
      renderDiscordPreview(this.els.previewHost, this.state, this.previewTheme);
    }

    if (syncJson && this.els.jsonTextarea) {
      const payload = buildDiscordPayload(this.state);
      this.els.jsonTextarea.value = JSON.stringify(payload, null, 2);
      if (this.els.jsonStatus) {
        this.els.jsonStatus.textContent = 'Synced with visual editor';
        this.els.jsonStatus.className = 'st-json-status is-ok';
      }
    }

    this.renderPhpCode();
    this.renderWebhookAttachments();
    this.scheduleBotHandoff();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const root = document.querySelector('[data-studio-app]');
  if (!root) return;
  const app = new StudioApp(root);
  app.init();
});
