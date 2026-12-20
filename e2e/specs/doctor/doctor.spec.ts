import { test, expect } from '../../fixtures/test';
import { DoctorPage } from '../../pages/DoctorPage';
import { CMD } from '@/shared/tauri/commands';

test.describe('Doctor › feature suite', () => {
  test('runs a scan and renders findings', async ({ page, mock, app }) => {
    await mock.reset('default');
    const doctor = new DoctorPage(page);
    await app.goto('doctor');
    await doctor.expectLoaded();

    await doctor.scan();
    await expect(page.getByText(/Disk Space Healthy/i).first()).toBeVisible();
    expect(await mock.calls(CMD.DOCTOR_SCAN)).toHaveLength(1);
  });

  test('receives streaming doctor://finding events', async ({ page, mock, app }) => {
    await mock.reset('default');
    const doctor = new DoctorPage(page);
    await app.goto('doctor');
    await doctor.expectLoaded();

    await doctor.scan();
    await expect(page.getByText(/Disk Space Healthy/i).first()).toBeVisible();

    await mock.emit('doctor://finding', [
      {
        probeId: 'streamed_probe',
        scope: 'system',
        severity: 'yellow',
        tag: 'info',
        summary: 'Streamed Finding Title',
        explain: 'Emitted via mock.emit',
        guide: null,
        fix: null,
      },
    ]);

    await expect(page.getByText('Streamed Finding Title').first()).toBeVisible();
  });

  test('surfaces inline error when doctor_scan fails', async ({ page, mock, app }) => {
    await mock.reset('default');
    const doctor = new DoctorPage(page);
    await app.goto('doctor');
    await doctor.expectLoaded();
    await mock.failNext(CMD.DOCTOR_SCAN, { kind: 'io', message: 'scan failed' });

    await doctor.scan();
    await expect(page.getByText(/scan failed/i).first()).toBeVisible();
  });
});
