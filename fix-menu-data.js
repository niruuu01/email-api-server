const fs = require('fs');

// Read the file
let content = fs.readFileSync('src/data/completeMenuData.ts', 'utf8');

// Remove all broken image references
content = content.replace(/, [A-Za-z0-9_]+\.(jpg|jpeg|avif)\", rating:/g, ', rating:');

// Write the fixed content back
fs.writeFileSync('src/data/completeMenuData.ts', content);

console.log('Fixed all image references in completeMenuData.ts');
