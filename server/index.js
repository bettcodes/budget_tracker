// Runs the app on a computer or an ordinary server.
import { networkInterfaces } from 'node:os';
import { app } from './app.js';
import { config } from './config.js';
import { warmUp } from './db.js';
import { checkMail } from './mail.js';

app.listen(config.port, config.host, (error) => {
  if (error) {
    console.error(`Could not start the app: ${error.message}`);
    process.exit(1);
  }
  console.log(`App running at http://localhost:${config.port}`);
  warmUp();
  checkMail();
  if (config.host === '0.0.0.0' && !config.isProduction) {
    const addresses = Object.values(networkInterfaces()).flat()
      .filter(({ family, internal }) => family === 'IPv4' && !internal);
    for (const { address } of addresses) {
      console.log(`On your phone, same Wi-Fi: http://${address}:${config.port}`);
    }
  }
});
