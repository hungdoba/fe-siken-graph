#!/usr/bin/env node

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_INPUT = path.resolve('src/data/fe_siken_full.json');
const DEFAULT_EXPORT = path.resolve('src/data/fe_siken_full.translations.csv');
const DEFAULT_SPLIT_DIR = path.resolve('src/data/fe_siken_full.translations');
const DEFAULT_IMPORT_OUTPUT = path.resolve(
  'src/data/fe_siken_full.translated.json'
);

function parseArgs(argv) {
  const args = {
    command: null,
    input: DEFAULT_INPUT,
    csv: DEFAULT_EXPORT,
    translationsDir: DEFAULT_SPLIT_DIR,
    output: DEFAULT_IMPORT_OUTPUT,
  };

  const positional = [];

  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];

    if (value === '--input' || value === '-i') {
      const nextValue = argv[++index];
      if (!nextValue) {
        throw new Error('Missing value for --input.');
      }
      args.input = path.resolve(nextValue);
      continue;
    }

    if (value === '--csv') {
      const nextValue = argv[++index];
      if (!nextValue) {
        throw new Error('Missing value for --csv.');
      }
      args.csv = path.resolve(nextValue);
      continue;
    }

    if (value === '--translations-dir') {
      const nextValue = argv[++index];
      if (!nextValue) {
        throw new Error('Missing value for --translations-dir.');
      }
      args.translationsDir = path.resolve(nextValue);
      continue;
    }

    if (value === '--output' || value === '-o') {
      const nextValue = argv[++index];
      if (!nextValue) {
        throw new Error('Missing value for --output.');
      }
      args.output = path.resolve(nextValue);
      continue;
    }

    if (value === '--help' || value === '-h') {
      args.command = 'help';
      continue;
    }

    positional.push(value);
  }

  if (!args.command) {
    args.command = positional[0] ?? 'help';
  }

  return args;
}

function escapeJsonPointerSegment(segment) {
  return String(segment).replace(/~/g, '~0').replace(/\//g, '~1');
}

function unescapeJsonPointerSegment(segment) {
  return segment.replace(/~1/g, '/').replace(/~0/g, '~');
}

function buildPointer(segments) {
  return `/${segments.map(escapeJsonPointerSegment).join('/')}`;
}

function parsePointer(pointer) {
  if (pointer === '') return [];
  if (!pointer.startsWith('/')) {
    throw new Error(`Invalid JSON pointer: ${pointer}`);
  }

  return pointer
    .slice(1)
    .split('/')
    .map(unescapeJsonPointerSegment)
    .map((segment) => (segment.match(/^\d+$/) ? Number(segment) : segment));
}

function getAtPointer(root, pointer) {
  const segments = parsePointer(pointer);
  let current = root;

  for (const segment of segments) {
    if (current === null || current === undefined) return undefined;
    current = current[segment];
  }

  return current;
}

function setAtPointer(root, pointer, value) {
  const segments = parsePointer(pointer);
  if (segments.length === 0) {
    return value;
  }

  let current = root;
  for (let index = 0; index < segments.length - 1; index += 1) {
    current = current[segments[index]];
    if (current === null || current === undefined) {
      throw new Error(`Cannot resolve pointer: ${pointer}`);
    }
  }

  current[segments[segments.length - 1]] = value;
  return root;
}

function csvEscape(value) {
  const text = String(value ?? '');
  const needsQuotes = /[",\r\n]/.test(text) || /^\s|\s$/.test(text);
  const escaped = text.replace(/"/g, '""');
  return needsQuotes ? `"${escaped}"` : escaped;
}

function csvStringify(rows) {
  const headers = ['json_pointer', 'field', 'original_text', 'translated_text'];

  const lines = [headers.map(csvEscape).join(',')];
  for (const row of rows) {
    lines.push(
      [row.jsonPointer, row.field, row.originalText, row.translatedText]
        .map(csvEscape)
        .join(',')
    );
  }

  return `${lines.join('\r\n')}\r\n`;
}

function csvParse(text) {
  const normalizedText = text.startsWith('\ufeff') ? text.slice(1) : text;
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let index = 0; index < normalizedText.length; index += 1) {
    const char = normalizedText[index];
    const next = normalizedText[index + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        cell += '"';
        index += 1;
        continue;
      }

      if (char === '"') {
        inQuotes = false;
        continue;
      }

      cell += char;
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      continue;
    }

    if (char === ',') {
      row.push(cell);
      cell = '';
      continue;
    }

    if (char === '\r') {
      if (next === '\n') {
        index += 1;
      }
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      continue;
    }

    if (char === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      continue;
    }

    cell += char;
  }

  if (inQuotes) {
    throw new Error('Invalid CSV: unterminated quoted field.');
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
}

function normalizeRows(parsedRows) {
  if (parsedRows.length === 0) return [];

  const header = parsedRows[0].map((cell, index) =>
    index === 0 ? cell.replace(/^\ufeff/, '') : cell
  );
  const indices = {
    jsonPointer: header.indexOf('json_pointer'),
    field: header.indexOf('field'),
    originalText: header.indexOf('original_text'),
    translatedText: header.indexOf('translated_text'),
  };

  for (const [name, index] of Object.entries(indices)) {
    if (index === -1) {
      throw new Error(`CSV is missing required column: ${name}`);
    }
  }

  return parsedRows
    .slice(1)
    .filter((row) => row.some((cell) => cell !== ''))
    .map((row) => ({
      jsonPointer: row[indices.jsonPointer] ?? '',
      field: row[indices.field] ?? '',
      originalText: row[indices.originalText] ?? '',
      translatedText: row[indices.translatedText] ?? '',
    }));
}

function isObject(value) {
  return typeof value === 'object' && value !== null;
}

function pushRow(rows, segments, field, originalText) {
  rows.push({
    jsonPointer: buildPointer([...segments, field]),
    field,
    originalText,
    translatedText: '',
  });
}

function padNumber(value, width = 2) {
  return String(value).padStart(width, '0');
}

function collectRows(input) {
  const rows = [];

  input.forEach((domain, domainIndex) => {
    if (!isObject(domain)) return;

    if (typeof domain.domain === 'string' && domain.domain.length > 0) {
      pushRow(rows, [domainIndex], 'domain', domain.domain);
    }

    (domain.categories ?? []).forEach((category, categoryIndex) => {
      if (!isObject(category)) return;

      if (
        typeof category.category === 'string' &&
        category.category.length > 0
      ) {
        pushRow(
          rows,
          [domainIndex, 'categories', categoryIndex],
          'category',
          category.category
        );
      }

      (category.subcategories ?? []).forEach(
        (subcategory, subcategoryIndex) => {
          if (!isObject(subcategory)) return;

          if (
            typeof subcategory.subcategory === 'string' &&
            subcategory.subcategory.length > 0
          ) {
            pushRow(
              rows,
              [
                domainIndex,
                'categories',
                categoryIndex,
                'subcategories',
                subcategoryIndex,
              ],
              'subcategory',
              subcategory.subcategory
            );
          }

          (subcategory.question_types ?? []).forEach(
            (questionType, typeIndex) => {
              if (!isObject(questionType)) return;

              if (
                typeof questionType.type_name === 'string' &&
                questionType.type_name.length > 0
              ) {
                pushRow(
                  rows,
                  [
                    domainIndex,
                    'categories',
                    categoryIndex,
                    'subcategories',
                    subcategoryIndex,
                    'question_types',
                    typeIndex,
                  ],
                  'type_name',
                  questionType.type_name
                );
              }

              (questionType.questions ?? []).forEach(
                (question, questionIndex) => {
                  if (!isObject(question)) return;

                  const questionBase = [
                    domainIndex,
                    'categories',
                    categoryIndex,
                    'subcategories',
                    subcategoryIndex,
                    'question_types',
                    typeIndex,
                    'questions',
                    questionIndex,
                  ];

                  if (
                    typeof question.title === 'string' &&
                    question.title.length > 0
                  ) {
                    pushRow(rows, questionBase, 'title', question.title);
                  }

                  if (
                    typeof question.source === 'string' &&
                    question.source.length > 0
                  ) {
                    pushRow(rows, questionBase, 'source', question.source);
                  }

                  if (
                    typeof question.question_text === 'string' &&
                    question.question_text.length > 0
                  ) {
                    pushRow(
                      rows,
                      questionBase,
                      'question_text',
                      question.question_text
                    );
                  }

                  (question.choices ?? []).forEach((choice, choiceIndex) => {
                    if (!isObject(choice)) return;

                    if (
                      typeof choice.text === 'string' &&
                      choice.text.length > 0
                    ) {
                      pushRow(
                        rows,
                        [...questionBase, 'choices', choiceIndex],
                        'text',
                        choice.text
                      );
                    }
                  });

                  if (
                    typeof question.explanation === 'string' &&
                    question.explanation.length > 0
                  ) {
                    pushRow(
                      rows,
                      questionBase,
                      'explanation',
                      question.explanation
                    );
                  }
                }
              );
            }
          );
        }
      );
    });
  });

  return rows;
}

function collectSplitGroups(input) {
  const groups = [];

  input.forEach((domain, domainIndex) => {
    if (!isObject(domain)) return;

    (domain.categories ?? []).forEach((category, categoryIndex) => {
      if (!isObject(category)) return;

      const groupRows = [];

      if (typeof domain.domain === 'string' && domain.domain.length > 0) {
        pushRow(groupRows, [domainIndex], 'domain', domain.domain);
      }

      if (
        typeof category.category === 'string' &&
        category.category.length > 0
      ) {
        pushRow(
          groupRows,
          [domainIndex, 'categories', categoryIndex],
          'category',
          category.category
        );
      }

      (category.subcategories ?? []).forEach(
        (subcategory, subcategoryIndex) => {
          if (!isObject(subcategory)) return;

          if (
            typeof subcategory.subcategory === 'string' &&
            subcategory.subcategory.length > 0
          ) {
            pushRow(
              groupRows,
              [
                domainIndex,
                'categories',
                categoryIndex,
                'subcategories',
                subcategoryIndex,
              ],
              'subcategory',
              subcategory.subcategory
            );
          }

          (subcategory.question_types ?? []).forEach(
            (questionType, typeIndex) => {
              if (!isObject(questionType)) return;

              if (
                typeof questionType.type_name === 'string' &&
                questionType.type_name.length > 0
              ) {
                pushRow(
                  groupRows,
                  [
                    domainIndex,
                    'categories',
                    categoryIndex,
                    'subcategories',
                    subcategoryIndex,
                    'question_types',
                    typeIndex,
                  ],
                  'type_name',
                  questionType.type_name
                );
              }

              (questionType.questions ?? []).forEach(
                (question, questionIndex) => {
                  if (!isObject(question)) return;

                  const questionBase = [
                    domainIndex,
                    'categories',
                    categoryIndex,
                    'subcategories',
                    subcategoryIndex,
                    'question_types',
                    typeIndex,
                    'questions',
                    questionIndex,
                  ];

                  if (
                    typeof question.title === 'string' &&
                    question.title.length > 0
                  ) {
                    pushRow(groupRows, questionBase, 'title', question.title);
                  }

                  if (
                    typeof question.source === 'string' &&
                    question.source.length > 0
                  ) {
                    pushRow(groupRows, questionBase, 'source', question.source);
                  }

                  if (
                    typeof question.question_text === 'string' &&
                    question.question_text.length > 0
                  ) {
                    pushRow(
                      groupRows,
                      questionBase,
                      'question_text',
                      question.question_text
                    );
                  }

                  (question.choices ?? []).forEach((choice, choiceIndex) => {
                    if (!isObject(choice)) return;

                    if (
                      typeof choice.text === 'string' &&
                      choice.text.length > 0
                    ) {
                      pushRow(
                        groupRows,
                        [...questionBase, 'choices', choiceIndex],
                        'text',
                        choice.text
                      );
                    }
                  });

                  if (
                    typeof question.explanation === 'string' &&
                    question.explanation.length > 0
                  ) {
                    pushRow(
                      groupRows,
                      questionBase,
                      'explanation',
                      question.explanation
                    );
                  }
                }
              );
            }
          );
        }
      );

      groups.push({
        domainIndex,
        categoryIndex,
        domainName: typeof domain.domain === 'string' ? domain.domain : '',
        categoryName:
          typeof category.category === 'string' ? category.category : '',
        fileName: `${padNumber(domainIndex + 1)}-${padNumber(
          categoryIndex + 1
        )}.csv`,
        rows: groupRows,
      });
    });
  });

  return groups;
}

function resolveTargetField(source, row) {
  const pointerSegments = parsePointer(row.jsonPointer);
  const fieldName = String(pointerSegments[pointerSegments.length - 1] ?? '');

  if (fieldName !== row.field) {
    throw new Error(
      `Field mismatch at ${row.jsonPointer}. CSV field is ${JSON.stringify(
        row.field
      )}, but pointer resolves to ${JSON.stringify(fieldName)}.`
    );
  }

  const current = getAtPointer(source, row.jsonPointer);

  if (typeof current !== 'string') {
    throw new Error(
      `Expected a string at ${row.jsonPointer}, but found ${typeof current}.`
    );
  }

  const matchesOriginal =
    current === row.originalText ||
    matchesSpreadsheetFormattedText(current, row.originalText);
  const hasTranslatedText = row.translatedText.trim().length > 0;
  const matchesTranslated =
    hasTranslatedText &&
    (current === row.translatedText ||
      matchesSpreadsheetFormattedText(current, row.translatedText));

  if (!matchesOriginal && !matchesTranslated) {
    throw new Error(
      [
        `Source text mismatch at ${row.jsonPointer}.`,
        `Expected: ${JSON.stringify(row.originalText)}`,
        `Actual:   ${JSON.stringify(current)}`,
        'Re-export the CSV from the current JSON before importing translations.',
      ].join('\n')
    );
  }

  return current;
}

function matchesSpreadsheetFormattedText(sourceText, sheetText) {
  if (sourceText === sheetText) return true;

  if (sourceText.normalize('NFKC') === sheetText.normalize('NFKC')) return true;

  const sourceNumber = canonicalSpreadsheetNumber(sourceText);
  const sheetNumber = canonicalSpreadsheetNumber(sheetText);
  if (
    sourceNumber !== null &&
    sheetNumber !== null &&
    sourceNumber === sheetNumber
  ) {
    return true;
  }

  if (/^\d+$/.test(sourceText) && /^\d+$/.test(sheetText)) {
    return sourceText.replace(/^0+/, '') === sheetText.replace(/^0+/, '');
  }

  return false;
}

function canonicalSpreadsheetNumber(text) {
  const normalized = String(text).normalize('NFKC').replace(/,/g, '');
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(normalized)) {
    return null;
  }

  const numericValue = Number(normalized);
  if (!Number.isFinite(numericValue)) {
    return null;
  }

  return String(numericValue);
}

async function readSourceJson(inputPath) {
  const source = JSON.parse(await readFile(inputPath, 'utf8'));
  if (!Array.isArray(source)) {
    throw new Error('Expected the source JSON to be a top-level array.');
  }
  return source;
}

function applyTranslatedRows(source, parsedRows) {
  let applied = 0;

  for (const row of parsedRows) {
    if (!row.jsonPointer) continue;

    const translatedText = row.translatedText.trim();
    if (!translatedText) continue;

    resolveTargetField(source, row);
    setAtPointer(source, row.jsonPointer, row.translatedText);
    applied += 1;
  }

  return applied;
}

async function exportCsv(inputPath, outputPath) {
  const source = await readSourceJson(inputPath);
  const rows = collectRows(source);
  await writeFile(outputPath, csvStringify(rows), 'utf8');

  console.log(`Exported ${rows.length} translatable strings to ${outputPath}`);
}

async function importCsv(inputPath, csvPath, outputPath) {
  const source = await readSourceJson(inputPath);
  const parsedRows = normalizeRows(csvParse(await readFile(csvPath, 'utf8')));

  const applied = applyTranslatedRows(source, parsedRows);

  await writeFile(outputPath, `${JSON.stringify(source, null, 2)}\n`, 'utf8');
  console.log(`Imported ${applied} translated strings into ${outputPath}`);
}

async function exportSplitCsv(inputPath, outputDir) {
  const source = await readSourceJson(inputPath);
  const groups = collectSplitGroups(source);

  await mkdir(outputDir, { recursive: true });

  const manifest = {
    source: path.basename(inputPath),
    files: groups.map((group) => ({
      fileName: group.fileName,
      domainIndex: group.domainIndex,
      categoryIndex: group.categoryIndex,
      domainName: group.domainName,
      categoryName: group.categoryName,
      rowCount: group.rows.length,
    })),
  };

  await Promise.all(
    groups.map(async (group) => {
      const filePath = path.join(outputDir, group.fileName);
      await writeFile(filePath, csvStringify(group.rows), 'utf8');
    })
  );

  await writeFile(
    path.join(outputDir, 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
    'utf8'
  );

  console.log(`Exported ${groups.length} CSV files to ${outputDir}`);
}

async function importSplitCsv(inputPath, outputDir, outputPath) {
  const source = await readSourceJson(inputPath);
  const manifestPath = path.join(outputDir, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));

  if (!manifest || !Array.isArray(manifest.files)) {
    throw new Error(`Invalid manifest: ${manifestPath}`);
  }

  let applied = 0;

  for (const entry of manifest.files) {
    const csvPath = path.join(outputDir, entry.fileName);
    const parsedRows = normalizeRows(csvParse(await readFile(csvPath, 'utf8')));
    applied += applyTranslatedRows(source, parsedRows);
  }

  await writeFile(outputPath, `${JSON.stringify(source, null, 2)}\n`, 'utf8');
  console.log(`Imported ${applied} translated strings into ${outputPath}`);
}

function printHelp() {
  console.log(
    [
      'Usage:',
      '  node scripts/fe-siken-translate.mjs export [--input path] [--output path]',
      '  node scripts/fe-siken-translate.mjs export-split [--input path] [--translations-dir path]',
      '  node scripts/fe-siken-translate.mjs import [--input path] [--csv path] [--output path]',
      '  node scripts/fe-siken-translate.mjs import-split [--input path] [--translations-dir path] [--output path]',
      '',
      'The export file is safe to upload to Google Sheets.',
      'Do not change json_pointer or original_text columns.',
      'Split export creates one CSV per category plus a manifest.json file.',
    ].join('\n')
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.command === 'help' || args.command === '--help') {
    printHelp();
    return;
  }

  if (args.command === 'export') {
    await exportCsv(args.input, args.output);
    return;
  }

  if (args.command === 'export-split') {
    await exportSplitCsv(args.input, args.translationsDir);
    return;
  }

  if (args.command === 'import') {
    await importCsv(args.input, args.csv, args.output);
    return;
  }

  if (args.command === 'import-split') {
    await importSplitCsv(args.input, args.translationsDir, args.output);
    return;
  }

  printHelp();
  process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
