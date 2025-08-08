const fs = require('fs');
const path = require('path');

function findSyntaxErrorPrecise(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split('\n');
    
    console.log(`Analyzing file: ${filePath}`);
    console.log(`Total lines: ${lines.length}`);
    
    // Try to compile and catch the exact error
    try {
      require(filePath);
      console.log('✅ File compiled successfully');
      return true;
    } catch (error) {
      console.log('❌ Compilation error:', error.message);
      console.log('Full error stack:');
      console.log(error.stack);
      
      // Extract line number from error stack - try multiple patterns
      const stackLines = error.stack.split('\n');
      let errorLine = null;
      let errorCol = null;
      
      for (const stackLine of stackLines) {
        // Try different patterns for line:column
        const patterns = [
          /:([0-9]+):([0-9]+)/,
          /at line ([0-9]+)/,
          /line ([0-9]+)/i
        ];
        
        for (const pattern of patterns) {
          const match = stackLine.match(pattern);
          if (match && (stackLine.includes(filePath) || stackLine.includes('index.js'))) {
            errorLine = parseInt(match[1]);
            if (match[2]) errorCol = parseInt(match[2]);
            console.log(`Error at line ${errorLine}${errorCol ? `, column ${errorCol}` : ''}`);
            break;
          }
        }
        if (errorLine) break;
      }
      
      if (errorLine) {
        console.log('\nContext around error:');
        const start = Math.max(1, errorLine - 5);
        const end = Math.min(lines.length, errorLine + 5);
        
        for (let i = start; i <= end; i++) {
          const marker = i === errorLine ? '>>> ' : '    ';
          const lineContent = lines[i - 1] || '';
          console.log(`${marker}${i}: ${lineContent}`);
        }
        
        // Check for common syntax issues around this line
        console.log('\nAnalyzing potential issues:');
        
        const errorLineContent = lines[errorLine - 1] || '';
        const prevLineContent = lines[errorLine - 2] || '';
        const nextLineContent = lines[errorLine] || '';
        
        console.log(`Previous line: "${prevLineContent.trim()}"`);
        console.log(`Error line: "${errorLineContent.trim()}"`);
        console.log(`Next line: "${nextLineContent.trim()}"`);
        
        // Check for try without catch/finally
        if (errorLineContent.includes('try') && !errorLineContent.includes('catch') && !errorLineContent.includes('finally')) {
          console.log('⚠️  Found try statement without immediate catch/finally');
          
          // Look ahead for catch/finally
          let foundCatch = false;
          let foundFinally = false;
          let braceCount = 0;
          let inTryBlock = false;
          
          for (let i = errorLine; i < Math.min(lines.length, errorLine + 50); i++) {
            const line = lines[i - 1];
            
            if (line.includes('try {')) {
              inTryBlock = true;
              braceCount = 1;
              continue;
            }
            
            if (inTryBlock) {
              // Count braces
              for (const char of line) {
                if (char === '{') braceCount++;
                if (char === '}') braceCount--;
              }
              
              // Check if we found catch or finally
              if (line.includes('} catch') || line.includes('}catch')) {
                foundCatch = true;
                console.log(`✓ Found catch at line ${i}`);
                break;
              }
              
              if (line.includes('} finally') || line.includes('}finally')) {
                foundFinally = true;
                console.log(`✓ Found finally at line ${i}`);
                break;
              }
              
              // If braces are balanced and no catch/finally found
              if (braceCount === 0 && !foundCatch && !foundFinally) {
                console.log(`❌ Try block ends at line ${i} without catch or finally`);
                break;
              }
            }
          }
          
          if (!foundCatch && !foundFinally) {
            console.log('❌ No matching catch or finally found for try block');
          }
        }
        
        // Check for unmatched braces
        let braceCount = 0;
        for (let i = Math.max(1, errorLine - 10); i <= Math.min(lines.length, errorLine + 10); i++) {
          const line = lines[i - 1] || '';
          for (const char of line) {
            if (char === '{') braceCount++;
            if (char === '}') braceCount--;
          }
        }
        
        if (braceCount !== 0) {
          console.log(`⚠️  Unmatched braces in context: ${braceCount > 0 ? 'missing closing' : 'extra closing'} braces`);
        }
      }
      
      return false;
    }
    
  } catch (error) {
    console.error('Error reading file:', error.message);
    return false;
  }
}

// Test the specific file
const filePath = path.join(__dirname, 'modules', 'instagram-downloader', 'index.js');
findSyntaxErrorPrecise(filePath);