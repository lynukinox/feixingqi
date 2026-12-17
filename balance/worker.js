import {simulate} from './simulation.js';
import {setImmediate} from 'node:timers/promises';

process.once('message', async config => {
  for (let index = 0; index < config.games; index++) {
    const seed = (config.seed + index) >>> 0;
    try {
      const result = simulate(config, seed);
      process.send(result);
      await setImmediate();
    } catch (error) {
      process.send({seed, issue:error.message});
      break;
    }
  }
  process.disconnect();
});
process.on('disconnect', () => process.exit());
