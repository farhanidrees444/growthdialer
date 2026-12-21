import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDelimited, guessColumns, buildLeadCsv, detectDelimiter } from '../lib/v2/csv.ts';

test('parses quotes, commas inside quotes and line breaks inside quotes', () => {
  const rows = parseDelimited('Name,Company,Notes\n"Malik, Sarah","Northwind ""NW"" Logistics","line one\nline two"\n\nTom,Granite,\n');
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[1], ['Malik, Sarah', 'Northwind "NW" Logistics', 'line one\nline two']);
  assert.deepEqual(rows[2], ['Tom', 'Granite', '']);
});

test('detects semicolon and tab files and strips the byte order mark', () => {
  assert.equal(detectDelimiter('a;b;c\n1;2;3'), ';');
  assert.equal(detectDelimiter('a\tb\n1\t2'), '\t');
  assert.deepEqual(parseDelimited('\uFEFFa;b\n1;2')[0], ['a', 'b']);
});

test('guesses columns from common header names', () => {
  const g = guessColumns(['First Name', 'Last_Name', 'Company Name', 'Mobile Phone', 'Job Title', 'E-mail', 'City']);
  assert.equal(g.first_name, 0);
  assert.equal(g.last_name, 1);
  assert.equal(g.company, 2);
  assert.equal(g.phone, 3);
  assert.equal(g.title, 4);
  assert.equal(g.email, 5);
  assert.equal(g.name, -1);
  assert.equal(guessColumns(['Contact', 'Number']).name, 0);
  assert.equal(guessColumns(['Contact', 'Number']).phone, 1);
});

test('builds a clean file, skips rows with no phone, and flattens line breaks', () => {
  const rows = [['Sarah Malik', '+1 541 364 4605', 'Northwind, Inc', 'a\nb'], ['No Phone', '', 'X', ''], ['Tom', '5035550100', '', '']];
  const mapping = { name: 0, phone: 1, company: 2, notes: 3, first_name: -1, last_name: -1, title: -1, email: -1 };
  const out = buildLeadCsv(rows, mapping);
  assert.equal(out.kept, 2);
  assert.equal(out.noPhone, 1);
  assert.deepEqual(out.csv.split('\n'), ['phone,name,company,notes', '+1 541 364 4605,Sarah Malik,"Northwind, Inc",a b', '5035550100,Tom,,']);
});
