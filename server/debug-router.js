const { documentsRouter } = require('./src/documents');
const r = documentsRouter();
console.log('Total router layers:', r.stack.length);
console.log('\\nAll routes:');
r.stack.forEach((rr, i) => {
  console.log('Layer', i, ':');
  if (rr.route) {
    console.log('  HAS ROUTE methods:', Object.keys(rr.route.methods || {}));
    console.log('  ROUTE path:', rr.route.path);
  } else {
    console.log('  no route, handle:', rr.handle ? typeof rr.handle : 'none');
  }
});
