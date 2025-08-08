const fs = require('fs');

try {
  const content = fs.readFileSync('renderer.js', 'utf8');
  const lines = content.split('\n');

  // Check for common syntax issues
  let openParens = 0;
  let openBraces = 0;
  let openBrackets = 0;
  let inString = false;
  let stringChar = null;
  let inComment = false;
  let inMultiComment = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    for (let j = 0; j < line.length; j++) {
      const char = line[j];
      const nextChar = line[j + 1];
      const prevChar = line[j - 1];

      // Handle comments
      if (!inString && char === '/' && nextChar === '/') {
        inComment = true;
        continue;
      }
      if (!inString && char === '/' && nextChar === '*') {
        inMultiComment = true;
        j++; // skip next char
        continue;
      }
      if (inMultiComment && char === '*' && nextChar === '/') {
        inMultiComment = false;
        j++; // skip next char
        continue;
      }

      if (inComment || inMultiComment) continue;

      // Handle strings
      if (!inString && (char === '"' || char === "'" || char === '`')) {
        inString = true;
        stringChar = char;
        continue;
      }
      if (inString && char === stringChar && prevChar !== '\\') {
        inString = false;
        stringChar = null;
        continue;
      }

      if (inString) continue;

      // Count brackets
      if (char === '(') openParens++;
      if (char === ')') {
        openParens--;
        if (openParens < 0) {
          console.log(`Error: Extra closing parenthesis at line ${i + 1}, column ${j + 1}`);
          console.log(`Line: ${line}`);
          console.log(`      ${' '.repeat(j)}^`);
        }
      }
      if (char === '{') openBraces++;
      if (char === '}') {
        openBraces--;
        if (openBraces < 0) {
          console.log(`Error: Extra closing brace at line ${i + 1}, column ${j + 1}`);
          console.log(`Line: ${line}`);
          console.log(`      ${' '.repeat(j)}^`);
        }
      }
      if (char === '[') openBrackets++;
      if (char === ']') {
        openBrackets--;
        if (openBrackets < 0) {
          console.log(`Error: Extra closing bracket at line ${i + 1}, column ${j + 1}`);
          console.log(`Line: ${line}`);
          console.log(`      ${' '.repeat(j)}^`);
        }
      }
    }

    // Reset comment flag at end of line
    inComment = false;
  }

  console.log(`Final counts:`);
  console.log(`Open parentheses: ${openParens}`);
  console.log(`Open braces: ${openBraces}`);
  console.log(`Open brackets: ${openBrackets}`);

  if (openParens !== 0 || openBraces !== 0 || openBrackets !== 0) {
    console.log('\nSyntax issues detected!');
  } else {
    console.log('\nNo obvious bracket mismatches found.');
  }
} catch (error) {
  console.error('Error reading file:', error.message);
}
