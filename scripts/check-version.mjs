import { fileURLToPath } from 'node:url';
import { checkReleaseVersion } from './lib/release-version.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const tag =
  process.env.GITHUB_REF_TYPE === 'tag'
    ? process.env.GITHUB_REF_NAME
    : undefined;
console.log(`Release version verified: ${checkReleaseVersion(root, tag)}`);
