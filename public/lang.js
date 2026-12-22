// The game's words in every language of the kit (public/lang/<code>.js), over the kit's own (kit/lang/).
// Imported first by client.js: it puts the words into the page before it is shown. The game has almost no words: the
// name, the install description and the labels screen readers read out for the buttons.
import { initI18n, t } from './kit/i18n.js';
import { nameCanvas } from './paper.js';
import en from './lang/en.js';
import de from './lang/de.js';
import es from './lang/es.js';
import fr from './lang/fr.js';
import it from './lang/it.js';
import ja from './lang/ja.js';
import ko from './lang/ko.js';
import nl from './lang/nl.js';
import pl from './lang/pl.js';
import pt from './lang/pt.js';
import ru from './lang/ru.js';
import tr from './lang/tr.js';
import zh from './lang/zh.js';

export const GAME_LANGS = { en, de, es, fr, it, ja, ko, nl, pl, pt, ru, tr, zh };
// the choice is kept in `roll.lang`, as before game-kit; inside the hub (all the games on one address, each under its
// path) the language is the hub's (`hub.lang`), one for every game
const IN_HUB = typeof location !== 'undefined' && new URL('..', location.href).pathname !== new URL('.', location.href).pathname;
initI18n({ app: IN_HUB ? 'hub' : 'roll', langs: GAME_LANGS });

// the title on the home screen: letters cut from coloured paper on one light sheet, as large as the name allows
const h1 = typeof document !== 'undefined' && document.querySelector('h1[data-t-name]');
if (h1) {
  const name = t('app.name'), cv = document.createElement('canvas'), u = Math.min(3, devicePixelRatio || 1);
  const draw = (size) => nameCanvas(cv, name, size, 'system-ui, sans-serif', u, ['#e4574b', '#ef9b34', '#2f8f8a', '#8a5bb5', '#3f83c6']);
  let of = '';
  const fit = () => {
    if (of === (of = innerWidth + 'x' + innerHeight)) return;
    const most = Math.min(innerWidth, 640), size = Math.min(130, most * 0.27, innerWidth > innerHeight ? innerHeight * 0.16 : 1e9);
    draw(size);
    if (cv.width / u > most * 0.9) draw(size * most * 0.9 / (cv.width / u));
  };
  fit(); addEventListener('resize', fit);
  cv.setAttribute('aria-hidden', 'true');
  h1.setAttribute('aria-label', name); h1.replaceChildren(cv);
}
