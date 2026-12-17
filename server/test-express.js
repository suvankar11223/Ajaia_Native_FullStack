const express = require('express');
const app = express();
const router = express.Router();
router.get('/documents', (req, res) => res.json({ docs: [] }));
app.use('/api', router);

const server = app.listen(0, () => {
  const port = server.address().port;
  const http = require('http');
  http.get('http://localhost:' + port + '/api/documents', (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
      console.log('SUCCESS: Status', res.statusCode, 'Body:', data);
      server.close();
      process.exit(0);
    });
  });
  req.setTimeout(5000, () => {
    console.log('TIMEOUT');
    server.close();
    process.exit(1);
  });
});
