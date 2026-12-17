const http = require('http');

function makeRequest(options, body) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ statusCode: res.statusCode, body: data }));
    });
    req.on('error', reject);
    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function test() {
  // Test 1: Health endpoint
  console.log('Test 1: Health endpoint');
  let res = await makeRequest({
    hostname: 'localhost', port: 5001, path: '/health', method: 'GET'
  });
  console.log('  Status:', res.statusCode, 'Body:', res.body);

  // Test 2: GET /api/documents (no auth)
  console.log('\nTest 2: GET /api/documents (no auth)');
  try {
    res = await makeRequest({
      hostname: 'localhost', port: 5001, path: '/api/documents', method: 'GET'
    });
    console.log('  Status:', res.statusCode, 'Body:', res.body);
  } catch (e) {
    console.log('  Error:', e.message);
  }

  // Test 3: GET /api (no auth)
  console.log('\nTest 3: GET /api (no auth)');
  try {
    res = await makeRequest({
      hostname: 'localhost', port: 5001, path: '/api', method: 'GET'
    });
    console.log('  Status:', res.statusCode, 'Body:', res.body);
  } catch (e) {
    console.log('  Error:', e.message);
  }

  // Test 4: POST /api/documents (no auth)
  console.log('\nTest 4: POST /api/documents (no auth)');
  try {
    res = await makeRequest({
      hostname: 'localhost', port: 5001, path: '/api/documents', method: 'POST', body: { title: 'Test' }
    });
    console.log('  Status:', res.statusCode, 'Body:', res.body);
  } catch (e) {
    console.log('  Error:', e.message);
  }
}

test().catch(console.error);
