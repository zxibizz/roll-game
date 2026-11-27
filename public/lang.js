// The game's words in every language of the kit (public/lang/<code>.js), over the kit's own (kit/lang/).
// Imported first by client.js: it puts the words into the page before it is shown. The game has almost no words: the
// name, the install description and the labels screen readers read out for the buttons.
import { initI18n, t } from './kit/i18n.js';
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

// the title on the home screen letter by letter: each one bobs on its own beat, and the size follows the length of the name
const h1 = typeof document !== 'undefined' && document.querySelector('h1[data-t-name]');
if (h1) {
  const name = t('app.name'), letters = [...name];
  h1.setAttribute('aria-label', name);
  h1.style.setProperty('--n', String(Math.max(4, letters.length)));
  h1.replaceChildren(...letters.map((ch, i) => {
    const s = document.createElement('span'); s.textContent = ch; s.setAttribute('aria-hidden', 'true');
    s.style.animationDelay = `${(i * 0.15).toFixed(2)}s`;
    return s;
  }));
}
