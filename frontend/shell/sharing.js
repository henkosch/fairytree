/* Sharing what plays: with whatever the phone has for that, else as a link to copy. */
import { byId } from '../ui/dom.js';
import { t } from '../ui/i18n.js';
import { nameOf } from './show.js';

export function openSharing({ current, screenOwner, links }) {
  async function offer(url, title) {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        return await navigator.share({ title, text: t('ui.share_text', { title }), url });
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    byId('sharedLink').value = url;
    byId('shared').hidden = false;
    let isCopied = true;
    try {
      await navigator.clipboard.writeText(url);
    } catch (e) {
      isCopied = false;
    }
    byId('sharedText').textContent = t(isCopied ? 'ui.copied' : 'ui.copy_this');
    byId('sharedLink').select();
  }
  async function share() {
    const { guest } = screenOwner;
    if (!guest) return offer(links.of(current.show), nameOf(current.show));
    const url = await guest.link();
    if (url) offer(url, guest.name());
  }
  byId('share').onclick = share;
  byId('sharedClose').onclick = () => {
    byId('shared').hidden = true;
  };
  return {
    /** Shares an address. */
    offer,
    /** A link to what does not play any more is put away. */
    draw() {
      if (!screenOwner.guest && byId('sharedLink').value !== links.of(current.show)) byId('shared').hidden = true;
    },
  };
}
