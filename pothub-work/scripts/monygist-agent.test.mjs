import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const worker = fs.readFileSync(new URL('./monygist-agent.mjs', import.meta.url), 'utf8');
const workflow = fs.readFileSync(new URL('../.github/workflows/monygist-agent.yml', import.meta.url), 'utf8');
const cloudPanel = fs.readFileSync(new URL('../src/repo/CloudAgentPanel.tsx', import.meta.url), 'utf8');
const codelabWorkflow = fs.readFileSync(new URL('../.github/workflows/monygist-codelab-command.yml', import.meta.url), 'utf8');
const codelabPage = fs.readFileSync(new URL('../src/pages/Codelab.tsx', import.meta.url), 'utf8');
const githubApi = fs.readFileSync(new URL('../src/repo/github.ts', import.meta.url), 'utf8');

test('agent patch safety rejects traversal, secret paths, and managed worker files', () => {
  assert.ok(worker.includes("p.split('/').includes('..')"));
  assert.match(worker, /forbidden\.test\(p\)/);
  assert.match(worker, /managedAgentFiles\.has\(p\)/);
  assert.match(worker, /Path escape detected/);
  assert.match(worker, /ACTIONS_RUNTIME_TOKEN/);
  assert.match(worker, /Symlink output path rejected/);
});

test('agent patch bundle allows bounded file deletion and three repair rounds', () => {
  assert.match(worker, /change\.content===null/);
  assert.match(worker, /iteration<3/);
  assert.match(worker, /Agent changes failed verification after 3 repair cycles/);
});

test('workflow runs on GitHub-hosted runners and uploads repair artifacts', () => {
  assert.match(workflow, /runs-on: ubuntu-latest/);
  assert.match(workflow, /workflow_dispatch/);
  assert.match(workflow, /actions\/upload-artifact@v4/);
  assert.match(workflow, /repair\.patch/);
  assert.match(workflow, /continue-on-error: true/);
  assert.match(workflow, /git push/);
});

test('Codelab remote commands dispatch GitHub jobs and expose status/log controls', () => {
  assert.match(codelabWorkflow, /workflow_dispatch/);
  assert.match(codelabWorkflow, /MONYGIST_COMMAND/);
  assert.match(codelabWorkflow, /contents: read/);
  assert.match(codelabWorkflow, /actions\/upload-artifact@v4/);
  assert.match(codelabPage, /dispatchCodelabCommand/);
  assert.match(githubApi, /workflowRef=repo\.default_branch/);
  assert.match(githubApi, /inputs:\{command:clean\}/);
  assert.match(codelabPage, /latestCodelabCommandRun/);
  assert.match(codelabPage, /cancelRemoteGithub/);
  assert.match(codelabPage, /retryRemoteGithub/);
});

test('Cloud Agent UI configures encrypted keys and monitors/cancels/retries jobs', () => {
  assert.match(cloudPanel, /putGithubRepoSecret/);
  assert.match(cloudPanel, /MONYGIST_API_KEY/);
  assert.match(cloudPanel, /cancelWorkflowRun/);
  assert.match(cloudPanel, /rerunWorkflow/);
  assert.match(cloudPanel, /listCloudAgentRuns/);
});

test('cloud agent includes large tracked source files as bounded labelled segments', () => {
  assert.match(worker, /MAX_FILE_SEGMENT = 48_000/);
  assert.match(worker, /Large tracked source files are read in labelled slices/);
  assert.ok(worker.includes('segment ${Math.floor(offset/MAX_FILE_SEGMENT)+1}'));
  assert.match(worker, /contextNote/);
  assert.match(worker, /remaining segments not included/);
});
