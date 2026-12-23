import * as React from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const api = vi.hoisted(() => ({
  GetConfFiles: vi.fn(), GetConfigFile: vi.fn(), SaveConfigFile: vi.fn(), ValidateConfig: vi.fn(),
}));
vi.mock('@/lib/backend/server', () => ({ smartdnsServer: api }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (value: string) => value }) }));
vi.mock('@/components/common/config-editor', () => ({
  ConfigEditor: ({ content, onChange, readOnly }: {content: string; onChange: (value: string) => void; readOnly: boolean}) =>
    <textarea aria-label="configuration" value={content} readOnly={readOnly} onChange={(e) => onChange(e.target.value)} />,
}));
import { MainConfigPanel } from '@/components/dashboard/settings/main-config-panel';

beforeEach(() => {
  vi.resetAllMocks();
  api.GetConfFiles.mockResolvedValue({ data: [
    {name: 'a.conf', path: '/conf/a.conf', type: 'main'},
    {name: 'empty.conf', path: '/conf/empty.conf', type: 'sub'},
  ] });
  api.GetConfigFile.mockImplementation(async (path: string) => ({ data: {path, content: path.endsWith('empty.conf') ? '' : 'server 127.0.0.1'} }));
  api.SaveConfigFile.mockResolvedValue({});
});
afterEach(cleanup);

async function openEditor(): Promise<HTMLTextAreaElement> {
  render(<React.StrictMode><MainConfigPanel /></React.StrictMode>);
  return await screen.findByRole('textbox', {name: 'configuration'});
}

test('a first load of an empty config still displays an editable editor', async () => {
  api.GetConfigFile.mockImplementation(async (path: string) => ({ data: {path, content: ''} }));
  const editor = await openEditor();
  expect(editor.value).toBe('');
  fireEvent.change(editor, {target: {value: '# new'}});
  fireEvent.click(screen.getByRole('button', {name: 'Save'}));
  await waitFor(() => expect(api.SaveConfigFile).toHaveBeenCalledWith('/conf/a.conf', '# new'));
});

test('switching to an empty file clears the previous file content', async () => {
  await openEditor();
  fireEvent.click(screen.getByRole('button', {name: 'empty.conf'}));
  await waitFor(() => expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe(''));
  expect((screen.getByRole('button', {name: 'Save'}) as HTMLButtonElement).disabled).toBe(true);
});

test('clearing all content keeps the editor mounted and saves an empty string', async () => {
  const editor = await openEditor();
  fireEvent.change(editor, {target: {value: ''}});
  expect(screen.getByRole('textbox')).toBe(editor);
  fireEvent.click(screen.getByRole('button', {name: 'Save'}));
  await waitFor(() => expect(api.SaveConfigFile).toHaveBeenCalledWith('/conf/a.conf', ''));
  await screen.findByText('Configuration saved successfully.');
  expect(api.ValidateConfig).not.toHaveBeenCalled();
});

test('a rejected candidate stays dirty and shows no save success message', async () => {
  api.SaveConfigFile.mockResolvedValue({error: 'geosite-db selector missing: unknown category: missing'});
  const editor = await openEditor();
  fireEvent.change(editor, {target: {value: 'domain-rules /geosite-db:google,missing/ -a #'}});
  fireEvent.click(screen.getByRole('button', {name: 'Save'}));
  await screen.findByText('geosite-db selector missing: unknown category: missing');
  expect(screen.queryByText('Configuration saved successfully.')).toBeNull();
  expect(editor.value).toBe('domain-rules /geosite-db:google,missing/ -a #');
  expect((screen.getByRole('button', {name: 'Save'}) as HTMLButtonElement).disabled).toBe(false);
});

test('a pending validated save prevents editing and switching files', async () => {
  let finish: (value: object) => void = () => {};
  api.SaveConfigFile.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  const editor = await openEditor();
  fireEvent.change(editor, {target: {value: '# changed'}});
  fireEvent.click(screen.getByRole('button', {name: 'Save'}));
  expect(editor.readOnly).toBe(true);
  expect((screen.getByRole('button', {name: 'empty.conf'}) as HTMLButtonElement).getAttribute('aria-disabled')).toBe('true');
  finish({});
  await screen.findByText('Configuration saved successfully.');
});


test('a read error while switching files is visible and cannot display stale contents', async () => {
  await openEditor();
  api.GetConfigFile.mockResolvedValue({error: 'Configuration path denied'});
  fireEvent.click(screen.getByRole('button', {name: 'empty.conf'}));
  await screen.findByText('Configuration path denied');
  expect(screen.queryByRole('textbox')).toBeNull();
});
