import { mountApplication, connectApplication } from '../ui/app-shell.js';
import { installUiLocales } from '../ui/locales.js';
import config from '../../js/config.js?raw';
import common from '../../js/common.js?raw';
import i18n from '../../js/i18n.js?raw';
import messages from '../../js/messages.js?raw';
import { runLegacyStack } from '../legacy/run-legacy.js';

mountApplication();

runLegacyStack([
  ['js/config.js', config],
  ['js/common.js', common],
  ['js/i18n.js', i18n],
  ['js/messages.js', messages]
]);

installUiLocales();
connectApplication();
