// List all routes in the Express app
const express = require('express');
const { createApp } = require('./src/app');

const app = createApp();

// Express app has a 'router' property or 'stack' property
// Let's check different ways to access routes

console.log('=== App Methods ===');
console.log('Has _router:', !!app._router);
console.log('Has stack:', !!app.stack);
console.log('Has _routerStack:', !!app._routerStack);

// Try to find routes by iterating stack
console.log('\n=== Stack analysis ===');
if (app.stack) {
  app.stack.forEach((r, i) => {
    console.log('Layer ' + i + ':', r.route ? 'HAS ROUTE' : 'no route');
    if (r.handle) {
      console.log('  handle type:', typeof r.handle);
    }
  });
}

// Try to get routes from the documents router directly
try {
  const { documentsRouter } = require('./src/documents');
  const docRouter = documentsRouter();
  console.log('\n=== Documents Router routes ===');
  if (docRouter.stack) {
    docRouter.stack.forEach(r => {
      if (r.route) {
        Object.keys(r.route.methods || {}).forEach(m => {
          console.log('  ' + m.toUpperCase() + ' ' + r.route.path);
        });
      }
    });
  }
} catch (e) {
  console.error('Error loading documents router:', e.message);
}
