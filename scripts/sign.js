// Signature locale (gratuite) : évite le message « l'application est endommagée » sur Mac Apple Silicon.
const { execFileSync } = require('child_process');
const path = require('path');
exports.default = async (c) => {
  if (c.electronPlatformName !== 'darwin') return;
  const appPath = path.join(c.appOutDir, `${c.packager.appInfo.productFilename}.app`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], { stdio: 'inherit' });
};
