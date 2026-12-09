import assert from 'node:assert/strict';
import test from 'node:test';
import { extractStudentNumber } from '../../resources/js/student-id-scanner.js';

test('extracts labeled student numbers from OCR text', () => {
    assert.equal(extractStudentNumber('STUDENT NUMBER: STU-250731'), 'STU-250731');
    assert.equal(extractStudentNumber('Student No. 250731'), '250731');
});

test('extracts a single unambiguous numeric candidate', () => {
    assert.equal(extractStudentNumber('NAVOTAS POLYTECHNIC COLLEGE\n250731'), '250731');
});

test('rejects ambiguous or unrelated card text', () => {
    assert.equal(extractStudentNumber('250731 251234'), '');
    assert.equal(extractStudentNumber('NAVOTAS POLYTECHNIC COLLEGE'), '');
});
