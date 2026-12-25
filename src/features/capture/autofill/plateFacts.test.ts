import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { plateFacts } from './plateFacts';

describe('plateFacts', () => {
  it('reads a full plate', () => {
    assert.deepEqual(
      plateFacts('Brand: Breville\nModel No.: BES870\nSerial No.: A12345678\n220-240V~ 50/60Hz 1,850W\nCapacity: 2 L\nMFG 03/2024'),
      { brand: 'Breville', modelNumber: 'BES870', serialNumber: 'A12345678', power: '1850', voltage: '220-240 V', capacity: '2 L', manufactureDate: '03/2024' }
    );
  });

  it('reads values printed under their headings', () => {
    assert.deepEqual(plateFacts('MODEL\nBES870\nSERIAL NO.\nA12345678'), { modelNumber: 'BES870', serialNumber: 'A12345678' });
  });

  it('leaves unlabelled codes and shared headings blank', () => {
    assert.deepEqual(plateFacts('BES870\nA12345678'), {});
    assert.deepEqual(plateFacts('Model No. Serial No.\nBES870 A12345678'), {});
  });

  it('leaves a value blank when two are printed', () => {
    assert.equal(plateFacts('Model: BES870\nModel: BES880').modelNumber, undefined);
    assert.equal(plateFacts('Serial: A1234567\nSerial: B1234567').serialNumber, undefined);
    assert.equal(plateFacts('Rated power 1800W\nMax power 2200W').power, undefined);
  });

  it('skips a power range and a charger output, and converts kilowatts', () => {
    assert.equal(plateFacts('220-240V~ 50Hz 1850-2200W').power, undefined);
    assert.equal(plateFacts('220V-240V~ 50Hz').voltage, '220-240 V');
    assert.equal(plateFacts('Rated power 1.8 kW').power, '1800');
    const charger = plateFacts('Input: 100-240V~ 50/60Hz 1.5A\nOutput: 20V 65W');
    assert.equal(charger.voltage, '100-240 V');
    assert.equal(charger.power, undefined);
    assert.equal(plateFacts('Output:\nRated 20V 65W').power, undefined);
  });

  it('does not take an IMEI for a serial number', () => {
    assert.equal(plateFacts('IMEI 490154203237518').serialNumber, undefined);
  });
});