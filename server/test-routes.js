const express = require('express');
const { createApp } = require('./src/app');

const app = createApp();
console.log('Registered routes:');
app._router.stack.forEach(r => {
  if (r.route) {
    Object.keys(r.route.methods || {}).forEach(m => {
      console.log(' ', m.toUpperCase(), r.route.path);
    });
  }
});