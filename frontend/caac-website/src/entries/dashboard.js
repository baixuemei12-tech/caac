import { mountApplication, connectApplication } from '../ui/app-shell.js';
import { installUiLocales } from '../ui/locales.js';
import '../styles/file-icons.css';
import config from '../../js/config.js?raw';
import common from '../../js/common.js?raw';
import i18n from '../../js/i18n.js?raw';
import context from '../../js/context.js?raw';
import dashboard from '../../js/dashboard.js?raw';
import { runLegacyStack } from '../legacy/run-legacy.js';

mountApplication();

runLegacyStack([
  ['js/config.js', config],
  ['js/common.js', common],
  ['js/i18n.js', i18n],
  ['js/context.js', context],
  ['js/dashboard.js', dashboard]
]);

installUiLocales();
connectApplication();
