const fs = require('fs');

try {
  const content = fs.readFileSync('renderer.js', 'utf8');
  new Function(content);
  console.log('Syntax is valid');
} catch (e) {
  console.log('Syntax error:', e.message);
  if (e.stack) {
    const lines = e.stack.split('\n');
    const errorLine = lines.find((line) => line.includes('<anonymous>'));
    if (errorLine) {
      const match = errorLine.match(/:([0-9]+):[0-9]+/);
      if (match) {
        console.log('Error at line:', match[1]);
      }
    }
  }
}
