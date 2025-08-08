const fs = require('fs');
const path = require('path');

function validateSyntax(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    
    // Try to require the file to check for syntax errors
    try {
      // Clear the require cache first
      delete require.cache[require.resolve(filePath)];
      require(filePath);
      console.log(`✅ Syntax validation passed for ${filePath}`);
      return true;
    } catch (compileError) {
      console.log(`❌ Compilation error: ${compileError.message}`);
      
      // Extract line and column information from stack trace
      const stackTrace = compileError.stack;
      console.log('Full stack trace:', stackTrace);
      
      // Try multiple patterns to extract line number
      const linePatterns = [
        /:([0-9]+):([0-9]+)/,
        /at line ([0-9]+)/,
        /line ([0-9]+)/,
        /([0-9]+):([0-9]+)/
      ];
      
      let lineNumber = null;
      let columnNumber = null;
      
      for (const pattern of linePatterns) {
        const match = stackTrace.match(pattern);
        if (match) {
          lineNumber = parseInt(match[1]);
          columnNumber = match[2] ? parseInt(match[2]) : null;
          break;
        }
      }
      
      // Also check if the file path contains index.js
      const indexJsMatch = stackTrace.match(/index\.js:([0-9]+):([0-9]+)/);
      if (indexJsMatch) {
        lineNumber = parseInt(indexJsMatch[1]);
        columnNumber = parseInt(indexJsMatch[2]);
      }
      
      if (lineNumber) {
        console.log(`Error at line ${lineNumber}${columnNumber ? `, column ${columnNumber}` : ''}`);
        
        // Show context around the error
        const lines = content.split('\n');
        const startLine = Math.max(0, lineNumber - 5);
        const endLine = Math.min(lines.length - 1, lineNumber + 5);
        
        console.log('\nContext around the error:');
        for (let i = startLine; i <= endLine; i++) {
          const marker = i === lineNumber - 1 ? '>>> ' : '    ';
          console.log(`${marker}${i + 1}: ${lines[i]}`);
        }
      }
      
      return false;
    }
  } catch (error) {
    console.log(`❌ Failed to read file: ${error.message}`);
    return false;
  }
}

// Validate the main index.js file
const indexPath = path.join(__dirname, 'index.js');
console.log(`Validating syntax for: ${indexPath}`);
validateSyntax(indexPath);