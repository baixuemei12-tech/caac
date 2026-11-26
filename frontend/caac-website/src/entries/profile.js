import { mountApplication, connectApplication } from '../ui/app-shell.js';
import { installUiLocales } from '../ui/locales.js';
import qrCode from '../../js/vendor/qrcode.min.js?raw';
import qrFallback from '../../js/vendor/qrcode-fallback.js?raw';
import config from '../../js/config.js?raw';
import common from '../../js/common.js?raw';
import i18n from '../../js/i18n.js?raw';
import profile from '../../js/profile.js?raw';
import { runLegacyStack } from '../legacy/run-legacy.js';

mountApplication();

runLegacyStack([
  ['js/vendor/qrcode.min.js', qrCode],
  ['js/vendor/qrcode-fallback.js', qrFallback],
  ['js/config.js', config],
  ['js/common.js', common],
  ['js/i18n.js', i18n],
  ['js/profile.js', profile],
]);

installUiLocales();
connectApplication();
