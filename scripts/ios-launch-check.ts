// npm run ios:launch-check — запускается ли Release на чистых симуляторах iPad и iPhone (подробно — launch-check.ts).

import { iosLaunchCheck } from './launch-check';

const errors = await iosLaunchCheck();
if (errors.length) {
  console.error(`\n✗ Запуск не проверен:\n${errors.map((e) => `  - ${e}`).join('\n')}`);
  process.exit(1);
}
console.log('\nRelease запускается на чистых симуляторах iPad и iPhone ✓');
