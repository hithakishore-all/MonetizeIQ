'use strict';
/**
 * macOS only: give the app an ad-hoc signature. Without any signature, Apple silicon Macs report
 * an unsigned download as "damaged". Ad-hoc signing is free; it is not notarization, so people
 * still confirm the first launch (see the README). Replace with a Developer ID to remove that step.
 */
const { execFileSync } = require('child_process');
const path = require('path');

exports.default = async function afterPack(ctx) {
  if (ctx.electronPlatformName !== 'darwin') return;
  const app = path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.app`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
};
