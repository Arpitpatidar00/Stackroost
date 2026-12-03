#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const uiSlice = fs.readFileSync(path.join(root, 'src/shared/state/uiSlice.ts'), 'utf8');
const tabsMatch = uiSlice.match(/TABS\s*=\s*\[([\s\S]*?)\]\s*as const/);
if (!tabsMatch) {
  console.error('Could not parse TABS from src/shared/state/uiSlice.ts');
  process.exit(1);
}
const tabs = [...tabsMatch[1].matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]);

const specsRoot = path.join(root, 'e2e/specs');
const smokeDir = path.join(specsRoot, 'smoke');

let missing = 0;
console.log('| Tab | Smoke Spec | Feature Specs |');
console.log('| --- | --- | --- |');
for (const tab of tabs) {
  const hasSmoke = fs.existsSync(path.join(smokeDir, `${tab}.spec.ts`));
  const featureDir = path.join(specsRoot, tab);
  const featureSpecs = fs.existsSync(featureDir)
    ? fs.readdirSync(featureDir).filter((f) => f.endsWith('.spec.ts'))
    : [];
  if (!hasSmoke || featureSpecs.length === 0) missing += 1;
  console.log(
    `| ${tab} | ${hasSmoke ? 'yes' : 'NO'} | ${featureSpecs.length} (${featureSpecs.join(', ')}) |`,
  );
}

console.log(`\nTotal tabs: ${tabs.length}, missing coverage: ${missing}`);
if (missing > 0) process.exit(1);
