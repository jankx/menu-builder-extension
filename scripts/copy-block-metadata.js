/* Copy nested block metadata files into build/ after wp-scripts build. */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const names = [
  'menu-wrapper',
  'menu-item',
  'mega-menu-grid',
  'dropdown-menu',
];

for (const name of names) {
  const file = `${name}.block.json`;
  fs.copyFileSync(path.join(root, 'src', file), path.join(root, 'build', file));
}

console.log(`Copied ${names.length} nested block metadata files.`);
