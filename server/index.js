require('dotenv').config({ quiet: true });

const { createApp } = require('./src/app');
const { readConfig } = require('./src/config');

try {
  const config = readConfig(process.env);
  // Create the Express app with full configuration
  const app = createApp({ ...config });
  app.listen(config.port, '0.0.0.0', () => {
    console.log(JSON.stringify({ event: 'server_listening', port: config.port }));
  }).on('error', (e) => {
    console.error(JSON.stringify({ event: 'listen_failed', port: config.port, error: e.message }));
    process.exitCode = 1;
  });
} catch (error) {
  console.error(JSON.stringify({ event: 'startup_failed', message: error.message }));
  process.exitCode = 1;
}