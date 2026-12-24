// src/features/settings/RarityAlertsSection.test.tsx
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ getAlertGroups: vi.fn(), setAlertGroups: vi.fn() }));
vi.mock('@/lib/alertGroupsApi', () => api);
import { RarityAlertsSection } from './RarityAlertsSection';

const show = (p: Partial<Parameters<typeof RarityAlertsSection>[0]> = {}) =>
  render(<RarityAlertsSection locked={false} deviceOn unsupported={false} {...p} />);
const on = (name: string) => screen.getByRole('switch', { name }).getAttribute('aria-checked') === 'true';

describe('Harulduste teated (P210b)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getAlertGroups.mockResolvedValue({ groups: ['mega'], error: null });
    api.setAlertGroups.mockImplementation(async (groups: string[]) => ({ groups, error: null }));
  });

  it('shows the saved groups and saves a change', async () => {
    show();
    await waitFor(() => expect(on('Megaharuldused')).toBe(true));
    expect(screen.getAllByRole('switch')).toHaveLength(4);
    fireEvent.click(screen.getByRole('switch', { name: 'Superharuldused' }));
    await waitFor(() => expect(on('Superharuldused')).toBe(true));
    expect(api.setAlertGroups).toHaveBeenCalledWith(['mega', 'super']);
  });
  it('goes back when saving fails', async () => {
    api.setAlertGroups.mockResolvedValue({ groups: null, error: 'x' });
    show();
    await waitFor(() => expect(on('Megaharuldused')).toBe(true));
    fireEvent.click(screen.getByRole('switch', { name: 'Megaharuldused' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Proovi uuesti'));
    expect(on('Megaharuldused')).toBe(true);
  });
  it('is off and disabled while this device has no notifications', () => {
    show({ deviceOn: false });
    for (const s of screen.getAllByRole('switch')) expect(s.hasAttribute('disabled') && s.getAttribute('aria-checked') === 'false').toBe(true);
  });
  it('shows locks and no switches to Tase 1, and reads nothing', () => {
    show({ locked: true, deviceOn: false });
    expect(screen.queryAllByRole('switch')).toHaveLength(0);
    expect(api.getAlertGroups).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Megaharuldused: ainult Premium' }));
    expect(screen.getByRole('dialog').textContent).toContain('Tellimine tuleb peagi');
  });
});
