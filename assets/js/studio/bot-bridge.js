// DiscordPHP Message Studio — Seamless D.PHP bot handoff & share-link bridge.
// Strictly matches the locked D.PHP slash command & context menu contract:
//   - /studio new [mode: v2|legacy] [template: blank|announcement|status-card|gallery|embed-card]
//   - /studio import [url] [payload] [file]
//   - /studio preview [url] [payload] [file]
//   - /studio export message:<id_or_link> [channel]
//   - /studio send [channel] [draft_id] [url] [payload] [file]
//   - /studio edit message:<id_or_link> [draft_id] [url] [payload] [file]
//   - Message Context Menu: Export to Studio

import { CANONICAL_STUDIO_URL, buildShareUrl, encodeStateToken } from './codec.js';
import { buildDiscordPayload } from './schema.js';

export const DPHP_INSTALL_URL = 'https://discord.com/oauth2/authorize?client_id=157746770539970560&permissions=0&scope=bot%20applications.commands';
export const DISCORD_LINK_BUTTON_MAX = 512;

/**
 * Builds canonical share URL, compact JSON, and exact D.PHP slash command snippets.
 */
export async function buildBotHandoff(state) {
  const payload = buildDiscordPayload(state);
  const compactJson = JSON.stringify(payload);
  const token = await encodeStateToken(payload);
  const canonicalUrl = buildShareUrl(token, CANONICAL_STUDIO_URL);
  const localUrl = typeof window !== 'undefined'
    ? buildShareUrl(token, `${window.location.origin}${window.location.pathname}`)
    : canonicalUrl;

  const fitsLinkButton = canonicalUrl.length <= DISCORD_LINK_BUTTON_MAX;
  const isLinkPreview = state.mode === 'link-preview';

  const commands = isLinkPreview
    ? []
    : [
        {
          id: 'import',
          label: 'Import into interactive D.PHP workbench',
          command: `/studio import url:${canonicalUrl}`,
        },
        {
          id: 'preview',
          label: 'One-shot ephemeral Discord preview',
          command: `/studio preview url:${canonicalUrl}`,
        },
        {
          id: 'send',
          label: 'Send directly to a channel',
          command: `/studio send channel:#general url:${canonicalUrl}`,
        },
        {
          id: 'edit',
          label: 'Edit an existing bot message',
          command: `/studio edit message:<message_id_or_link> url:${canonicalUrl}`,
        },
      ];

  return {
    token,
    canonicalUrl,
    localUrl,
    compactJson,
    fitsLinkButton,
    isLinkPreview,
    commands,
  };
}
